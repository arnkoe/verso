//! Synchronisation des recueils entre superutilisateurs via un dépôt Git de
//! données (https://github.com/arnkoe/verso-songbooks). Ce dépôt est aussi la
//! source des seeds du build (submodule `src-tauri/resources/songbooks`).
//!
//! Modèle « superutilisateur » : un poste participe à la sync uniquement s'il
//! possède un fichier `sync.json` dans son dossier de données. Les autres postes
//! éditent librement en local sans jamais publier.
//!
//! Stratégie de conflit : « dernier qui écrit gagne », recueil par recueil, sans
//! fusion ligne à ligne. Un `pull` remplace les recueils locaux par ceux du dépôt ;
//! un `push` publie ceux que ce poste a modifiés, et eux seuls : `sync-state.json`
//! retient l'empreinte de chaque recueil à sa dernière synchronisation. Un poste en
//! retard n'annule donc pas les modifications des autres.
//!
//! Rien n'est perdu : un recueil jamais publié est gardé, et un texte local non
//! publié que le dépôt remplace est mis de côté en `.bak`.
//!
//! Accès Git : on appelle le binaire `git` du système (pas de lib embarquée).
//! L'URL est en HTTPS et les identifiants sont gérés par le credential helper du
//! système (Git Credential Manager sous Windows, trousseau sous macOS) : l'app
//! ne stocke jamais de secret. `git` doit être présent dans le PATH.

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::{Mutex, MutexGuard, PoisonError};

use serde::{Deserialize, Serialize};
use tauri::AppHandle;

use crate::library::{blob_sha, is_official};
use crate::storage::{self, AppState};

/// Les pulls et pushes utilisent le même clone Git. Leur travail s'exécute sur
/// des threads dédiés, mais leurs accès au dépôt doivent rester sérialisés.
fn lock_sync() -> MutexGuard<'static, ()> {
    static LOCK: Mutex<()> = Mutex::new(());
    LOCK.lock().unwrap_or_else(PoisonError::into_inner)
}

// ─── Configuration et état ──────────────────────────────────────────────────

/// Configuration de sync, lue depuis `sync.json` dans le dossier de données.
#[derive(Debug, Deserialize)]
struct SyncConfig {
    /// URL HTTPS du dépôt de données (ex. `https://github.com/arnkoe/verso-songbooks.git`).
    repo_url: String,
    /// Branche à synchroniser ; `main` par défaut.
    #[serde(default)]
    branch: Option<String>,
}

impl SyncConfig {
    fn url(&self) -> &str {
        self.repo_url.trim()
    }

    fn branch(&self) -> &str {
        self.branch.as_deref().map(str::trim).filter(|b| !b.is_empty()).unwrap_or("main")
    }
}

fn config_path(data_dir: &Path) -> PathBuf {
    data_dir.join("sync.json")
}

/// Vrai si ce poste est configuré pour la synchronisation (présence de `sync.json`).
pub fn is_configured(app: &AppHandle) -> bool {
    config_path(&storage::data_dir(app)).exists()
}

fn read_config(data_dir: &Path) -> Result<SyncConfig, String> {
    let bytes = fs::read(config_path(data_dir)).map_err(|e| format!("Lecture de sync.json : {e}"))?;
    let cfg: SyncConfig = storage::from_user_json(&bytes).map_err(|e| format!("sync.json invalide : {e}"))?;
    if cfg.url().is_empty() {
        return Err("sync.json : repo_url est vide".into());
    }
    Ok(cfg)
}

/// Contenu de `sync-state.json` : empreinte de chaque recueil la dernière fois
/// qu'il était identique ici et dans le dépôt. Une empreinte différente révèle une
/// modification faite sur ce poste ; une absence, un recueil jamais synchronisé.
#[derive(Debug, Default, Serialize, Deserialize)]
#[serde(default)]
struct SyncState {
    repo_url: String,
    branch: String,
    synced: BTreeMap<String, String>,
}

fn clone_dir(data_dir: &Path) -> PathBuf {
    data_dir.join("sync-repo")
}

fn state_path(data_dir: &Path) -> PathBuf {
    data_dir.join("sync-state.json")
}

/// État de ce dépôt et de cette branche ; vide si `sync.json` en désignait d'autres.
fn read_state(data_dir: &Path, cfg: &SyncConfig) -> SyncState {
    fs::read(state_path(data_dir))
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .filter(|state: &SyncState| state.repo_url == cfg.url() && state.branch == cfg.branch())
        .unwrap_or_else(|| SyncState {
            repo_url: cfg.url().to_string(),
            branch: cfg.branch().to_string(),
            synced: BTreeMap::new(),
        })
}

/// Poste synchronisé par une version de Verso sans `sync-state.json` : le clone
/// connaît la dernière version du dépôt que ce poste a reçue ou publiée. À appeler
/// avant de le mettre à jour.
fn init_state(data_dir: &Path, cfg: &SyncConfig) -> Result<(), String> {
    let dir = clone_dir(data_dir);
    if state_path(data_dir).exists() || !dir.join(".git").exists() {
        return Ok(());
    }
    let same_repo = git(&dir, &["remote", "get-url", "origin"]).is_ok_and(|url| url.trim() == cfg.url());
    let Some(tree) = same_repo
        .then(|| git(&dir, &["ls-tree", &format!("refs/remotes/origin/{}", cfg.branch())]).ok())
        .flatten()
    else {
        return Ok(());
    };
    // Une ligne par fichier : « 100644 blob <empreinte>\t<nom> ».
    let mut state = read_state(data_dir, cfg);
    state.synced = tree
        .lines()
        .filter_map(|line| line.split_once('\t'))
        .filter(|(_, name)| name.starts_with("songbook-") && name.ends_with(".json"))
        .filter_map(|(blob, name)| Some((name.to_string(), blob.rsplit(' ').next()?.to_string())))
        .collect();
    write_state(data_dir, &state)
}

fn write_state(data_dir: &Path, state: &SyncState) -> Result<(), String> {
    let json = serde_json::to_vec_pretty(state).map_err(|e| e.to_string())?;
    storage::write_atomic(&state_path(data_dir), &json)
}

// ─── Git ────────────────────────────────────────────────────────────────────

/// Crée une `Command` qui n'ouvre pas de fenêtre console sur Windows. Sans le
/// flag `CREATE_NO_WINDOW`, chaque appel à `git`/`hostname` fait clignoter une
/// fenêtre `cmd` au démarrage en mode superutilisateur.
fn command(program: &str) -> Command {
    #[allow(unused_mut)]
    let mut cmd = Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}

/// Environnement de `git` pendant un test : jamais la configuration du poste.
#[cfg(test)]
mod test_env {
    use std::cell::RefCell;

    type Vars = Vec<(String, String)>;
    thread_local!(static ENV: RefCell<Vars> = const { RefCell::new(Vec::new()) });

    pub fn set(vars: Vars) {
        ENV.set(vars);
    }

    pub fn get() -> Vars {
        ENV.with_borrow(Clone::clone)
    }
}

/// Exécute une commande `git` dans `cwd` et renvoie sa sortie standard en cas de
/// succès, ou un message d'erreur incluant stderr en cas d'échec. Un message
/// dédié est renvoyé si `git` est introuvable dans le PATH.
fn git(cwd: &Path, args: &[&str]) -> Result<String, String> {
    let mut cmd = command("git");
    // Personne n'est là pour répondre à une question de Git, et un serveur muet ne
    // doit pas bloquer les synchronisations suivantes. Les fichiers gardent leurs
    // octets, sans conversion de fins de ligne sous Windows.
    cmd.args(["-c", "core.autocrlf=false", "-c", "commit.gpgSign=false"])
        .args(args)
        .current_dir(cwd)
        .env("GIT_TERMINAL_PROMPT", "0")
        .env("GIT_HTTP_LOW_SPEED_LIMIT", "1000")
        .env("GIT_HTTP_LOW_SPEED_TIME", "30")
        .env("LC_ALL", "C");
    #[cfg(test)]
    cmd.envs(test_env::get());
    // Un clone abîmé n'est pas un dépôt : sans cette variable, Git remonterait à un
    // dépôt parent (dossier personnel versionné) et le modifierait.
    let git_dir = cwd.join(".git");
    if git_dir.exists() {
        cmd.env("GIT_DIR", git_dir);
    }
    let output = cmd.output().map_err(|e| {
        if e.kind() == std::io::ErrorKind::NotFound {
            "git est introuvable. Installez Git et vérifiez qu'il est dans le PATH.".to_string()
        } else {
            format!("Échec du lancement de git : {e}")
        }
    })?;
    if output.status.success() {
        Ok(String::from_utf8_lossy(&output.stdout).into_owned())
    } else {
        let stderr = String::from_utf8_lossy(&output.stderr);
        Err(format!("git {} a échoué : {}", args.join(" "), stderr.trim()))
    }
}

/// Clone local du dépôt de données, géré par l'app (distinct du dossier
/// `songbooks/`), aligné sur la dernière version distante. Il est refait s'il est
/// absent ou inutilisable : clone interrompu, verrou laissé par un arrêt brutal,
/// fichiers abîmés. L'ancien n'est retiré qu'une fois le nouveau complet.
fn updated_clone(data_dir: &Path, cfg: &SyncConfig) -> Result<PathBuf, String> {
    let dir = clone_dir(data_dir);
    let failure = if dir.join(".git").exists() {
        match update_clone(&dir, cfg) {
            Ok(()) => return Ok(dir),
            Err(e) => Some(e),
        }
    } else {
        None
    };
    let fresh = data_dir.join("sync-repo.new");
    let remove = |dir: &Path| match fs::remove_dir_all(dir) {
        Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(format!("Nettoyage du clone : {e}")),
        _ => Ok(()),
    };
    remove(&fresh)?;
    if let Err(e) = git(data_dir, &["clone", "--branch", cfg.branch(), "--", cfg.url(), "sync-repo.new"]) {
        let _ = remove(&fresh);
        return Err(failure.unwrap_or(e));
    }
    remove(&dir)?;
    fs::rename(&fresh, &dir).map_err(|e| format!("Mise en place du clone : {e}"))?;
    Ok(dir)
}

fn update_clone(dir: &Path, cfg: &SyncConfig) -> Result<(), String> {
    git(dir, &["remote", "set-url", "origin", cfg.url()])?;
    git(dir, &["fetch", "origin", cfg.branch()])?;
    git(dir, &["reset", "--hard", "FETCH_HEAD"])?;
    // Reste d'une publication interrompue.
    git(dir, &["clean", "-ffdxq"]).map(|_| ())
}

/// Enregistre le contenu du clone dans un commit. Un poste où Git n'a pas
/// d'identité publie sous celle de Verso.
fn commit(dir: &Path) -> Result<(), String> {
    let message = format!("songbooks: update from {}", hostname());
    let mut args = vec!["commit", "-m", &message];
    if git(dir, &["var", "GIT_COMMITTER_IDENT"]).is_err() {
        args.splice(0..0, ["-c", "user.name=Verso", "-c", "user.email=verso@localhost"]);
    }
    git(dir, &args).map(|_| ())
}

// ─── Recueils ───────────────────────────────────────────────────────────────

type Books = BTreeMap<String, Vec<u8>>;

fn songbooks_dir(data_dir: &Path) -> PathBuf {
    data_dir.join("songbooks")
}

/// Recueils d'un dossier, par nom de fichier (même critère que `storage`). Un
/// dossier ou un fichier illisible est une erreur : il ne doit pas passer pour une
/// suppression.
fn read_books(dir: &Path) -> Result<Books, String> {
    let failed = |path: &Path, e| format!("Lecture de {} : {e}", path.display());
    fs::read_dir(dir).map_err(|e| failed(dir, e))?;
    storage::songbook_files(dir)
        .into_iter()
        .filter_map(|path| Some((path.file_name()?.to_str()?.to_string(), path)))
        .map(|(name, path)| fs::read(&path).map(|bytes| (name, bytes)).map_err(|e| failed(&path, e)))
        .collect()
}

/// Un recueil abîmé ne se transmet pas d'un poste à l'autre. L'ancien format, un
/// tableau de chants, reste accepté.
fn is_readable(bytes: &[u8]) -> bool {
    serde_json::from_slice::<storage::Songbook>(bytes).is_ok()
        || serde_json::from_slice::<Vec<storage::Song>>(bytes).is_ok()
}

/// Garde une copie `.bak` d'un recueil local avant son remplacement ou son retrait,
/// comme une suppression dans les Réglages.
fn keep_aside(path: &Path, name: &str, bytes: &[u8]) -> Result<(), String> {
    storage::write_atomic(&path.with_file_name(format!("{name}.bak")), bytes)
}

// ─── Récupération et publication ────────────────────────────────────────────

/// Résultat d'un `pull` ou d'un `push`. `changed` distingue le cas courant
/// « rien de neuf » d'un vrai transfert. Au pull, l'interface ne doit
/// reconstruire ses listes que dans le second cas, sinon elle détruit
/// inutilement la sélection en cours ; au push, elle n'annonce que ce qui a
/// réellement été publié.
#[derive(Debug, Clone, Serialize)]
pub struct SyncOutcome {
    pub changed: bool,
}

/// Récupère la dernière version distante et l'applique au dossier de chants : « le
/// distant gagne », même sur un recueil modifié ici, dont le texte est mis de côté.
/// Deux exceptions, publiées au prochain `push` : un recueil que le dépôt n'a jamais
/// eu, et un recueil enregistré pendant la récupération, donc plus récent qu'elle.
pub fn pull(app: &AppHandle, state: &AppState) -> Result<SyncOutcome, String> {
    let result = pull_in(&storage::data_dir(app));
    // Une récupération interrompue a pu remplacer une partie des recueils.
    if !matches!(result, Ok(SyncOutcome { changed: false })) {
        storage::invalidate_songs_cache(state);
    }
    result
}

fn pull_in(data_dir: &Path) -> Result<SyncOutcome, String> {
    let _sync = lock_sync();
    let cfg = read_config(data_dir)?;
    init_state(data_dir, &cfg)?;
    let songbooks = songbooks_dir(data_dir);
    let before = read_books(&songbooks)?;
    let remote = read_books(&updated_clone(data_dir, &cfg)?)?;

    // Aucun chant ne s'enregistre pendant la comparaison et la copie.
    let _content = storage::lock_content();
    let local = read_books(&songbooks)?;
    let mut state = read_state(data_dir, &cfg);
    let mut changed = false;
    let names: BTreeSet<&String> = local.keys().chain(remote.keys()).collect();
    for name in names {
        let path = songbooks.join(name);
        let (mine, theirs) = (local.get(name), remote.get(name));
        if let (Some(mine), true) = (mine, mine == theirs) {
            state.synced.insert(name.clone(), blob_sha(mine));
            continue;
        }
        if mine != before.get(name) {
            continue;
        }
        let published = mine.is_some_and(|mine| state.synced.get(name) == Some(&blob_sha(mine)));
        match theirs {
            Some(theirs) if !is_readable(theirs) => {
                eprintln!("Synchronisation : {name} est illisible dans le dépôt, version locale gardée");
                continue;
            }
            Some(theirs) => {
                if let Some(mine) = mine.filter(|_| !published) {
                    keep_aside(&path, name, mine)?;
                }
                storage::write_atomic(&path, theirs)?;
                state.synced.insert(name.clone(), blob_sha(theirs));
            }
            // Retiré du dépôt, sauf s'il n'y a jamais été.
            None if state.synced.contains_key(name) => {
                if let Some(mine) = mine {
                    keep_aside(&path, name, mine)?;
                }
                fs::remove_file(&path).map_err(|e| format!("Suppression de {name} : {e}"))?;
                state.synced.remove(name);
            }
            None => continue,
        }
        changed = true;
    }
    state.synced.retain(|name, _| local.contains_key(name) || remote.contains_key(name));
    write_state(data_dir, &state)?;
    Ok(SyncOutcome { changed })
}

/// Publie les recueils modifiés, ajoutés ou supprimés sur ce poste depuis leur
/// dernière synchronisation. « Dernier qui écrit gagne » : leur contenu local
/// remplace celui du dépôt. Les autres recueils du dépôt ne sont pas touchés.
pub fn push(app: &AppHandle) -> Result<SyncOutcome, String> {
    push_in(&storage::data_dir(app))
}

fn push_in(data_dir: &Path) -> Result<SyncOutcome, String> {
    const ATTEMPTS: usize = 3;
    let _sync = lock_sync();
    let cfg = read_config(data_dir)?;
    init_state(data_dir, &cfg)?;
    let mut result = Err(String::new());
    for _ in 0..ATTEMPTS {
        result = push_once(data_dir, &cfg);
        // Un autre poste a publié entre-temps : on repart de sa version.
        if !matches!(&result, Err(e) if e.contains("[rejected]")) {
            break;
        }
    }
    result
}

fn push_once(data_dir: &Path, cfg: &SyncConfig) -> Result<SyncOutcome, String> {
    let dir = updated_clone(data_dir, cfg)?;
    let remote = read_books(&dir)?;
    let local = {
        let _content = storage::lock_content();
        read_books(&songbooks_dir(data_dir))?
    };
    let mut state = read_state(data_dir, cfg);
    if local.is_empty() && !state.synced.is_empty() {
        return Err("Dossier des recueils vide : rien n'est publié".into());
    }
    let mut damaged = Vec::new();
    for (name, bytes) in &local {
        let sha = blob_sha(bytes);
        // Inchangé ici : la version du dépôt, peut-être plus récente, reste.
        if state.synced.get(name) == Some(&sha) {
            continue;
        }
        if remote.get(name) != Some(bytes) {
            if !is_readable(bytes) {
                damaged.push(name.as_str());
                continue;
            }
            fs::write(dir.join(name), bytes).map_err(|e| format!("Copie de {name} : {e}"))?;
        }
        state.synced.insert(name.clone(), sha);
    }
    // Un contenu fourni avec Verso ne se supprime pas : son absence est un accident.
    let missing: Vec<String> =
        state.synced.keys().filter(|name| !local.contains_key(*name) && !is_official(name)).cloned().collect();
    for name in missing {
        let sha = state.synced.remove(&name);
        // Modifié ailleurs depuis : la modification l'emporte sur la suppression.
        if remote.get(&name).map(|bytes| blob_sha(bytes)) == sha {
            fs::remove_file(dir.join(&name)).map_err(|e| format!("Suppression de {name} : {e}"))?;
        }
    }

    git(&dir, &["add", "-A"])?;
    let changed = !git(&dir, &["status", "--porcelain"])?.trim().is_empty();
    if changed {
        commit(&dir)?;
        git(&dir, &["push", "origin", &format!("HEAD:refs/heads/{}", cfg.branch())])?;
    }
    write_state(data_dir, &state)?;
    if damaged.is_empty() {
        Ok(SyncOutcome { changed })
    } else {
        Err(format!("Recueils illisibles, non publiés : {}", damaged.join(", ")))
    }
}

/// Nom de la machine pour tracer l'origine d'un commit de publication. Best
/// effort multi-OS : variables d'environnement (Windows : `COMPUTERNAME`),
/// sinon la commande `hostname` (macOS/Linux ne renseignent pas `HOSTNAME` dans
/// l'environnement d'une app GUI), sinon `inconnu`.
fn hostname() -> String {
    if let Ok(name) = std::env::var("COMPUTERNAME").or_else(|_| std::env::var("HOSTNAME")) {
        if !name.trim().is_empty() {
            return name.trim().to_string();
        }
    }
    if let Ok(out) = command("hostname").output() {
        let name = String::from_utf8_lossy(&out.stdout).trim().to_string();
        if !name.is_empty() {
            return name;
        }
    }
    "inconnu".to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    const HEC: &str = "songbook-hec.json";
    const REF: &str = "songbook-ref.json";
    const ABC: &str = "songbook-abc.json";

    /// Recueil d'un chant, dont le texte est `text`.
    fn book(text: &str) -> String {
        format!(r#"{{"songbook_code":"X","songs":[{{"title":"A","verses":[{{"text":"{text}"}}]}}]}}"#)
    }

    /// Dépôt distant local et postes synchronisés avec lui, dans un dossier
    /// temporaire. Aucun accès au réseau ni à la configuration Git du poste.
    struct Site(PathBuf);

    impl Site {
        fn new(label: &str) -> Site {
            let stamp = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos();
            let root = std::env::temp_dir().join(format!("verso-sync-{label}-{stamp}"));
            fs::create_dir_all(root.join("remote")).unwrap();
            let site = Site(root);
            fs::write(site.0.join("gitconfig"), "[user]\nname = Test\nemail = test@localhost\n").unwrap();
            site.env(&[]);
            let bare = site.0.join("remote");
            git(&bare, &["init", "--bare", "--initial-branch=main", "."]).unwrap();
            git(&site.0, &["clone", "remote", "seed"]).unwrap();
            git(&site.0.join("seed"), &["checkout", "-B", "main"]).unwrap();
            site.remote_commit(&[(HEC, Some("v1")), (REF, Some("v1"))]);
            site
        }

        /// Variables ajoutées à `git`, en plus de l'isolement.
        fn env(&self, extra: &[(&str, &str)]) {
            let config = self.0.join("gitconfig").display().to_string();
            let base = [("GIT_CONFIG_GLOBAL", config.as_str()), ("GIT_CONFIG_NOSYSTEM", "1")];
            test_env::set(base.iter().chain(extra).map(|(k, v)| (k.to_string(), v.to_string())).collect());
        }

        /// Publie des recueils (`None` : retiré) comme le ferait un autre poste.
        fn remote_commit(&self, files: &[(&str, Option<&str>)]) {
            let seed = self.0.join("seed");
            let _ = git(&seed, &["pull", "--ff-only", "origin", "main"]);
            for (name, text) in files {
                match text {
                    Some(text) => fs::write(seed.join(name), book(text)).unwrap(),
                    None => fs::remove_file(seed.join(name)).unwrap(),
                }
            }
            git(&seed, &["add", "-A"]).unwrap();
            git(&seed, &["commit", "-m", "autre poste"]).unwrap();
            git(&seed, &["push", "origin", "HEAD:main"]).unwrap();
        }

        fn remote(&self, name: &str) -> Option<String> {
            git(&self.0.join("remote"), &["show", &format!("main:{name}")]).ok()
        }

        /// Poste configuré, sans aucun recueil.
        fn station(&self, name: &str) -> PathBuf {
            let data = self.0.join(name);
            fs::create_dir_all(data.join("songbooks")).unwrap();
            let config = serde_json::json!({ "repo_url": self.0.join("remote") });
            fs::write(data.join("sync.json"), config.to_string()).unwrap();
            data
        }
    }

    impl Drop for Site {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn save(data: &Path, name: &str, text: &str) {
        fs::write(data.join("songbooks").join(name), book(text)).unwrap();
    }

    fn local(data: &Path, name: &str) -> Option<String> {
        fs::read_to_string(data.join("songbooks").join(name)).ok()
    }

    fn pulled(data: &Path) -> bool {
        pull_in(data).unwrap().changed
    }

    fn pushed(data: &Path) -> bool {
        push_in(data).unwrap().changed
    }

    #[test]
    fn songbooks_travel_between_two_workstations() {
        let site = Site::new("travel");
        let (a, b) = (site.station("a"), site.station("b"));
        assert!(pulled(&a) && pulled(&b));
        assert_eq!(local(&a, HEC), Some(book("v1")));
        assert!(!pulled(&a), "rien de neuf");
        assert!(!pushed(&a), "rien à publier");

        save(&a, HEC, "v2");
        assert!(pushed(&a));
        assert_eq!(site.remote(HEC), Some(book("v2")));
        assert!(!pushed(&a));
        assert!(pulled(&b));
        assert_eq!(local(&b, HEC), Some(book("v2")));
        assert!(!pulled(&a));
    }

    /// Un recueil modifié des deux côtés : le dernier qui écrit gagne.
    #[test]
    fn last_writer_wins() {
        let site = Site::new("conflict");
        let a = site.station("a");
        pulled(&a);
        site.remote_commit(&[(HEC, Some("autre"))]);
        save(&a, HEC, "ici");
        assert!(pushed(&a));
        assert_eq!(site.remote(HEC), Some(book("ici")));

        site.remote_commit(&[(HEC, Some("autre 2"))]);
        save(&a, HEC, "ici 2");
        assert!(pulled(&a));
        assert_eq!(local(&a, HEC), Some(book("autre 2")));
        // Le texte remplacé, jamais publié, est gardé à côté.
        assert_eq!(local(&a, "songbook-hec.json.bak"), Some(book("ici 2")));
    }

    #[test]
    fn a_removed_songbook_disappears_everywhere() {
        let site = Site::new("removed");
        let (a, b) = (site.station("a"), site.station("b"));
        site.remote_commit(&[(ABC, Some("v1"))]);
        assert!(pulled(&a) && pulled(&b));
        fs::rename(a.join("songbooks").join(ABC), a.join("songbooks/songbook-abc.json.bak")).unwrap();
        assert!(pushed(&a));
        assert_eq!(site.remote(ABC), None);
        assert!(pulled(&b));
        assert_eq!(local(&b, ABC), None);
        assert_eq!(local(&b, "songbook-abc.json.bak"), Some(book("v1")));
        assert!(!pushed(&b));

        // Supprimé ici, modifié ailleurs entre-temps : la modification l'emporte.
        site.remote_commit(&[(ABC, Some("v2"))]);
        pulled(&a);
        fs::remove_file(a.join("songbooks").join(ABC)).unwrap();
        site.remote_commit(&[(ABC, Some("v3"))]);
        assert!(!pushed(&a));
        assert_eq!(site.remote(ABC), Some(book("v3")));
        assert!(pulled(&a));
        assert_eq!(local(&a, ABC), Some(book("v3")));
    }

    /// Recueil ajouté sur ce poste et jamais publié : une récupération le garde.
    #[test]
    fn a_new_local_songbook_survives_a_pull() {
        let site = Site::new("new");
        let a = site.station("a");
        save(&a, ABC, "avant la première récupération");
        assert!(pulled(&a));
        assert!(local(&a, ABC).is_some());
        fs::remove_file(a.join("songbooks").join(ABC)).unwrap();
        save(&a, "songbook-def.json", "nouveau");
        site.remote_commit(&[(HEC, Some("v2"))]);
        assert!(pulled(&a));
        assert_eq!(local(&a, "songbook-def.json"), Some(book("nouveau")));
        assert!(pushed(&a));
        assert_eq!(site.remote("songbook-def.json"), Some(book("nouveau")));
        assert_eq!(site.remote(ABC), None);
    }

    /// Un poste en retard ne publie que ce qu'il a modifié : il n'annule ni la
    /// correction ni l'ajout d'un autre poste.
    #[test]
    fn an_outdated_workstation_does_not_undo_the_others() {
        let site = Site::new("outdated");
        let a = site.station("a");
        pulled(&a);
        site.remote_commit(&[(REF, Some("corrigé ailleurs")), (ABC, Some("ajouté ailleurs"))]);
        save(&a, HEC, "corrigé ici");
        assert!(pushed(&a));
        assert_eq!(site.remote(HEC), Some(book("corrigé ici")));
        assert_eq!(site.remote(REF), Some(book("corrigé ailleurs")));
        assert_eq!(site.remote(ABC), Some(book("ajouté ailleurs")));
        assert!(!pushed(&a));
        assert!(pulled(&a));
        assert_eq!(local(&a, REF), Some(book("corrigé ailleurs")));
        assert_eq!(local(&a, ABC), Some(book("ajouté ailleurs")));
    }

    /// Premier lancement après une version sans `sync-state.json`.
    #[test]
    fn the_first_push_after_an_update_does_not_undo_the_others() {
        let site = Site::new("upgrade");
        let a = site.station("a");
        pulled(&a);
        fs::remove_file(a.join("sync-state.json")).unwrap();
        site.remote_commit(&[(REF, Some("corrigé ailleurs")), (ABC, Some("ajouté ailleurs"))]);
        save(&a, HEC, "corrigé ici");
        assert!(pushed(&a));
        assert_eq!(site.remote(HEC), Some(book("corrigé ici")));
        assert_eq!(site.remote(REF), Some(book("corrigé ailleurs")));
        assert!(site.remote(ABC).is_some());

        // État effacé et recueil retiré ailleurs : il disparaît aussi ici.
        pulled(&a);
        fs::remove_file(a.join("sync-state.json")).unwrap();
        site.remote_commit(&[(ABC, None)]);
        assert!(pulled(&a));
        assert_eq!(local(&a, ABC), None);
    }

    /// Dossier des recueils vidé ou illisible : rien n'est retiré du dépôt.
    #[test]
    fn a_missing_folder_is_not_published() {
        let site = Site::new("wiped");
        let a = site.station("a");
        site.remote_commit(&[(ABC, Some("v1"))]);
        pulled(&a);
        fs::remove_dir_all(a.join("songbooks")).unwrap();
        assert!(push_in(&a).is_err());
        fs::create_dir(a.join("songbooks")).unwrap();
        assert!(push_in(&a).is_err());
        for name in [HEC, REF, ABC] {
            assert!(site.remote(name).is_some(), "{name}");
        }
        assert!(pulled(&a));
        assert_eq!(local(&a, HEC), Some(book("v1")));
    }

    #[test]
    fn a_damaged_songbook_does_not_spread() {
        let site = Site::new("damaged");
        let a = site.station("a");
        pulled(&a);
        fs::write(a.join("songbooks").join(HEC), "{ \"songs\": [").unwrap();
        save(&a, REF, "v2");
        assert!(push_in(&a).is_err());
        assert_eq!(site.remote(HEC), Some(book("v1")));
        assert_eq!(site.remote(REF), Some(book("v2")), "le reste est publié");
        assert!(pulled(&a));
        assert_eq!(local(&a, HEC), Some(book("v1")));

        let seed = site.0.join("seed");
        site.remote_commit(&[(REF, Some("v3"))]);
        fs::write(seed.join(HEC), "<<<<<<< HEAD").unwrap();
        git(&seed, &["commit", "-am", "abîmé"]).unwrap();
        git(&seed, &["push", "origin", "HEAD:main"]).unwrap();
        assert!(pulled(&a));
        assert_eq!(local(&a, HEC), Some(book("v1")));
        assert_eq!(local(&a, REF), Some(book("v3")));
    }

    /// Clone abîmé, interrompu ou verrouillé par un arrêt brutal : il est refait.
    #[test]
    fn a_broken_clone_is_repaired() {
        let site = Site::new("broken");
        let a = site.station("a");
        pulled(&a);
        let git_dir = a.join("sync-repo/.git");
        let breakages: [(&str, &dyn Fn()); 5] = [
            ("verrou", &|| fs::write(git_dir.join("index.lock"), "").unwrap()),
            ("HEAD", &|| fs::write(git_dir.join("HEAD"), "").unwrap()),
            ("index", &|| fs::write(git_dir.join("index"), "abîmé").unwrap()),
            ("objets", &|| fs::remove_dir_all(git_dir.join("objects")).unwrap()),
            ("clone interrompu", &|| fs::remove_dir_all(&git_dir).unwrap()),
        ];
        for (i, (label, damage)) in breakages.iter().enumerate() {
            let text = format!("version {i}");
            site.remote_commit(&[(HEC, Some(&text))]);
            damage();
            assert!(pull_in(&a).unwrap_or_else(|e| panic!("{label} : {e}")).changed, "{label}");
            assert_eq!(local(&a, HEC), Some(book(&text)), "{label}");
            damage();
            save(&a, REF, &text);
            assert!(push_in(&a).unwrap_or_else(|e| panic!("{label} : {e}")).changed, "{label}");
            assert_eq!(site.remote(REF), Some(book(&text)), "{label}");
        }
        assert_eq!(fs::read_dir(&a).unwrap().flatten().filter(|e| e.path().is_dir()).count(), 2);
    }

    /// Reste d'une publication interrompue dans le clone : jamais récupéré.
    #[test]
    fn leftovers_in_the_clone_are_ignored() {
        let site = Site::new("leftovers");
        let a = site.station("a");
        pulled(&a);
        fs::write(a.join("sync-repo").join(ABC), book("reste")).unwrap();
        assert!(!pulled(&a));
        assert_eq!(local(&a, ABC), None);
    }

    #[test]
    fn unreachable_remote_changes_nothing() {
        let site = Site::new("offline");
        let a = site.station("a");
        pulled(&a);
        save(&a, HEC, "hors ligne");
        fs::rename(site.0.join("remote"), site.0.join("loin")).unwrap();
        assert!(pull_in(&a).is_err());
        assert!(push_in(&a).is_err());
        assert_eq!(local(&a, HEC), Some(book("hors ligne")));
        assert!(a.join("sync-repo/.git").exists());
        fs::rename(site.0.join("loin"), site.0.join("remote")).unwrap();
        assert!(pushed(&a));
        assert_eq!(site.remote(HEC), Some(book("hors ligne")));

        // Première récupération hors connexion : aucun reste gênant.
        let b = site.station("b");
        save(&b, HEC, "ancien");
        fs::rename(site.0.join("remote"), site.0.join("loin")).unwrap();
        assert!(pull_in(&b).is_err());
        fs::rename(site.0.join("loin"), site.0.join("remote")).unwrap();
        assert!(pulled(&b));
        assert_eq!(local(&b, HEC), Some(book("hors ligne")));
    }

    /// Sous Windows, `Command` cherche aussi dans le PATH de Verso lui-même.
    #[cfg(unix)]
    #[test]
    fn missing_git_is_explained() {
        let site = Site::new("nogit");
        let a = site.station("a");
        site.env(&[("PATH", "")]);
        assert!(pull_in(&a).unwrap_err().contains("PATH"));
        assert!(push_in(&a).unwrap_err().contains("PATH"));
    }

    /// Poste où Git n'a jamais été configuré, ou demande une phrase de passe.
    #[test]
    fn publishing_works_without_a_git_identity() {
        let site = Site::new("identity");
        let a = site.station("a");
        pulled(&a);
        save(&a, HEC, "v2");
        fs::write(site.0.join("gitconfig"), "[user]\nuseConfigOnly = true\n[commit]\ngpgsign = true\n[gpg]\nprogram = absent\n").unwrap();
        assert!(pushed(&a));
        assert_eq!(site.remote(HEC), Some(book("v2")));
    }

    #[test]
    fn configuration_is_checked() {
        let site = Site::new("config");
        let a = site.station("a");
        let config = a.join("sync.json");
        let write = |text: &str| fs::write(&config, text).unwrap();
        for text in ["", "{", "{}", "[]", r#"{"repo_url":""}"#, r#"{"repo_url":"  "}"#, r#"{"repo_url":3}"#] {
            write(text);
            assert!(pull_in(&a).unwrap_err().contains("sync.json"), "{text}");
            assert!(push_in(&a).unwrap_err().contains("sync.json"), "{text}");
        }
        fs::remove_file(&config).unwrap();
        assert!(pull_in(&a).unwrap_err().contains("sync.json"));
        assert!(!a.join("sync-repo").exists());

        // Bloc-notes de Windows, espaces autour de l'adresse, branche vide.
        let url = serde_json::to_string(&format!(" {} ", site.0.join("remote").display())).unwrap();
        write(&format!("\u{feff}{{\"repo_url\":{url},\"branch\":\"\"}}"));
        assert!(pulled(&a));
        write(&format!("{{\"repo_url\":{url},\"branch\":\"absente\"}}"));
        assert!(pull_in(&a).is_err());
        assert_eq!(local(&a, HEC), Some(book("v1")));
    }

    /// `sync.json` désigne un autre dépôt, ou une autre branche.
    #[test]
    fn another_repository_or_branch_can_be_chosen() {
        let (site, other) = (Site::new("first"), Site::new("second"));
        other.remote_commit(&[(HEC, Some("autre dépôt"))]);
        let seed = site.0.join("seed");
        git(&seed, &["checkout", "-b", "essai"]).unwrap();
        fs::write(seed.join(HEC), book("essai")).unwrap();
        git(&seed, &["commit", "-am", "essai"]).unwrap();
        git(&seed, &["push", "origin", "essai"]).unwrap();

        let a = site.station("a");
        pulled(&a);
        let choose = |repo: &Path, branch: &str| {
            fs::write(a.join("sync.json"), serde_json::json!({ "repo_url": repo, "branch": branch }).to_string()).unwrap();
        };
        choose(&site.0.join("remote"), "essai");
        assert!(pulled(&a));
        assert_eq!(local(&a, HEC), Some(book("essai")));
        save(&a, HEC, "essai 2");
        assert!(pushed(&a));
        assert_eq!(site.remote(HEC), Some(book("v1")), "main intacte");
        choose(&other.0.join("remote"), "main");
        assert!(pulled(&a));
        assert_eq!(local(&a, HEC), Some(book("autre dépôt")));
    }

    /// Exécute `during` pendant l'accès au dépôt : un faux `git` attend que le test
    /// ait fini, à la commande `step`.
    #[cfg(unix)]
    fn while_git_runs<T>(site: &Site, step: &str, run: impl FnOnce() -> T + Send, during: impl FnOnce()) -> T
    where
        T: Send,
    {
        use std::os::unix::fs::PermissionsExt;
        let bin = site.0.join("bin");
        fs::create_dir_all(&bin).unwrap();
        let (reached, resume) = (site.0.join("reached"), site.0.join("resume"));
        let _ = fs::remove_file(&reached);
        let _ = fs::remove_file(&resume);
        let path = std::env::var("PATH").unwrap();
        let script = format!(
            "#!/bin/sh\nPATH='{path}'\ncase \" $* \" in *\" {step} \"*) if [ ! -e '{r}' ]; then touch '{r}'; while [ ! -e '{g}' ]; do sleep 0.02; done; fi;; esac\nexec git \"$@\"\n",
            r = reached.display(),
            g = resume.display(),
        );
        fs::write(bin.join("git"), script).unwrap();
        fs::set_permissions(bin.join("git"), fs::Permissions::from_mode(0o755)).unwrap();
        let bin = bin.display().to_string();
        std::thread::scope(|scope| {
            let worker = scope.spawn(|| {
                site.env(&[("PATH", &format!("{bin}:{path}"))]);
                run()
            });
            while !reached.exists() {
                assert!(!worker.is_finished(), "étape {step} jamais atteinte");
                std::thread::sleep(std::time::Duration::from_millis(5));
            }
            during();
            fs::write(&resume, "").unwrap();
            worker.join().unwrap()
        })
    }

    #[cfg(unix)]
    #[test]
    fn a_song_saved_during_a_pull_is_kept_then_published() {
        let site = Site::new("during");
        let a = site.station("a");
        pulled(&a);
        site.remote_commit(&[(HEC, Some("distant")), (REF, Some("distant"))]);
        let outcome = while_git_runs(&site, "fetch", || pull_in(&a), || save(&a, HEC, "tout juste enregistré"));
        assert!(outcome.unwrap().changed);
        assert_eq!(local(&a, HEC), Some(book("tout juste enregistré")));
        assert_eq!(local(&a, REF), Some(book("distant")));
        assert!(pushed(&a));
        assert_eq!(site.remote(HEC), Some(book("tout juste enregistré")));
    }

    /// Un autre poste publie entre la récupération et l'envoi : nouvel essai, sans
    /// perdre aucune des deux publications.
    #[cfg(unix)]
    #[test]
    fn a_rejected_push_is_tried_again() {
        let site = Site::new("rejected");
        let a = site.station("a");
        pulled(&a);
        save(&a, HEC, "ici");
        let outcome = while_git_runs(&site, "push", || push_in(&a), || site.remote_commit(&[(REF, Some("ailleurs"))]));
        assert!(outcome.unwrap().changed);
        assert_eq!(site.remote(HEC), Some(book("ici")));
        assert_eq!(site.remote(REF), Some(book("ailleurs")));
    }

    /// Serveur qui accepte la connexion et ne répond jamais.
    #[test]
    fn a_silent_server_does_not_block() {
        let site = Site::new("silent");
        let a = site.station("a");
        let server = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}/depot.git", server.local_addr().unwrap());
        fs::write(a.join("sync.json"), serde_json::json!({ "repo_url": url }).to_string()).unwrap();
        site.env(&[("GIT_HTTP_LOW_SPEED_TIME", "1"), ("no_proxy", "*")]);
        let start = std::time::Instant::now();
        assert!(pull_in(&a).is_err());
        assert!(start.elapsed().as_secs() < 20);
    }

    /// Dossier de données placé dans un dépôt Git : un clone abîmé ne doit pas faire
    /// agir Git sur ce dépôt.
    #[test]
    fn a_parent_repository_is_never_touched() {
        let site = Site::new("parent");
        let a = site.station("a");
        pulled(&a);
        git(&a, &["init", "."]).unwrap();
        fs::write(a.join("personnel.txt"), "à garder").unwrap();
        fs::remove_file(a.join("sync-repo/.git/HEAD")).unwrap();
        site.remote_commit(&[(HEC, Some("v2"))]);
        assert!(pulled(&a));
        assert_eq!(fs::read_to_string(a.join("personnel.txt")).unwrap(), "à garder");
        assert!(git(&a, &["remote"]).unwrap().is_empty());
        assert!(git(&a, &["rev-parse", "HEAD"]).is_err(), "aucun commit dans le dépôt parent");
    }
}
