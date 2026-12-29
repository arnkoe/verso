//! Contenus fournis avec Verso : les recueils et les Bibles livrés avec l'app
//! (`SONGBOOK_SEED_FILES`, `BIBLE_SEED_FILES`). Ils sont en lecture seule pour
//! l'utilisateur, qui peut seulement les masquer, et tenus à jour par l'éditeur.
//!
//! Deux sources, dans cet ordre :
//!   1. les fichiers du build, installés au démarrage s'ils manquent ou si une
//!      nouvelle version de l'app en livre une autre version ;
//!   2. les dépôts GitHub publics de l'éditeur, consultés après le lancement :
//!      seuls les fichiers dont l'empreinte diffère sont téléchargés. Hors
//!      ligne, l'app garde les fichiers installés.
//!
//! Les versions déjà installées de Verso lisent ces dépôts à ces chemins : ne
//! pas déplacer ni renommer les fichiers officiels sans garder les anciens.
//!
//! Exception : sur un poste synchronisé (`sync.json`), les recueils officiels
//! restent modifiables et c'est `sync` qui les met à jour ; c'est là que
//! l'éditeur les corrige.

use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::Path;
use std::sync::Mutex;
use std::time::{Duration, SystemTime};

use serde::{Deserialize, Serialize};
use sha1::{Digest, Sha1};
use tauri::{AppHandle, Manager};

use crate::lang::msg;
use crate::licensed;
use crate::storage::{self, AppState, BIBLE_SEED_FILES, SONGBOOK_SEED_FILES};
use crate::sync;

type SeedFile = (&'static str, &'static str);

/// Sources en ligne : type de contenu, fichiers officiels, dépôt, dossier. Ces
/// dépôts sont publics : une Bible sous licence n'y figure que chiffrée
/// (`.vblic`), jamais en JSON.
const SOURCES: &[(&str, &[SeedFile], &str, &str)] = &[
    ("songbooks", SONGBOOK_SEED_FILES, "arnkoe/verso-songbooks", ""),
    ("bibles", BIBLE_SEED_FILES, "arnkoe/verso", "src-tauri/resources/bibles"),
];

/// Taille maximale acceptée pour un fichier téléchargé.
const MAX_DOWNLOAD_BYTES: u64 = 32 * 1024 * 1024;

fn read_only_error() -> String {
    msg!("Ce contenu est fourni avec Verso.", "This content is included with Verso.")
}

// ─── État local ─────────────────────────────────────────────────────────────

/// Contenu de `library.json`, dans le dossier de données.
#[derive(Debug, Default, Serialize, Deserialize)]
#[serde(default)]
struct LibraryState {
    /// Version de l'app qui a installé ses fichiers en dernier.
    app_version: String,
    /// Empreinte de la dernière version installée depuis le build, par fichier.
    bundled: BTreeMap<String, String>,
    /// Date d'installation sur ce poste de la version actuelle (RFC 3339), par
    /// fichier.
    installed: BTreeMap<String, String>,
    /// Fichiers officiels masqués par l'utilisateur.
    hidden: BTreeSet<String>,
}

/// Sérialise les lectures-écritures de `library.json`.
static STATE_LOCK: Mutex<()> = Mutex::new(());

fn read_state(data_dir: &Path) -> LibraryState {
    fs::read(data_dir.join("library.json"))
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or_default()
}

fn write_state(data_dir: &Path, state: &LibraryState) -> Result<(), String> {
    let json = serde_json::to_vec_pretty(state).map_err(|e| msg!("Sérialisation : {e}", "Serialization error: {e}"))?;
    storage::write_atomic(&data_dir.join("library.json"), &json)
}

fn seed_name(file: &SeedFile) -> &'static str {
    file.1.rsplit('/').next().unwrap_or(file.1)
}

/// Vrai si ce nom de fichier est celui d'un contenu officiel, Bibles sous
/// licence comprises. La casse est ignorée, comme sur les systèmes de fichiers
/// de macOS et de Windows.
pub fn is_official(filename: &str) -> bool {
    official_name(filename).is_some()
}

fn official_name(filename: &str) -> Option<String> {
    if licensed::is_licensed_file(filename) {
        return Some(filename.to_ascii_lowercase());
    }
    SONGBOOK_SEED_FILES
        .iter()
        .chain(BIBLE_SEED_FILES)
        .map(seed_name)
        .find(|name| name.eq_ignore_ascii_case(filename))
        .map(str::to_string)
}

/// Vrai si l'utilisateur ne peut pas modifier ce fichier sur ce poste.
pub fn is_read_only(app: &AppHandle, filename: &str) -> bool {
    let editor = filename.to_ascii_lowercase().starts_with("songbook-") && sync::is_configured(app);
    is_official(filename) && !editor
}

/// Refuse la modification ou le remplacement d'un contenu en lecture seule.
pub fn check_writable(app: &AppHandle, filename: &str) -> Result<(), String> {
    if is_read_only(app, filename) {
        return Err(read_only_error());
    }
    Ok(())
}

/// Ce qu'on peut vouloir faire du fichier d'un recueil ou d'une Bible.
#[derive(Clone, Copy)]
pub enum Action {
    Export,
    /// Renommer, remplacer ou supprimer.
    Change,
}

/// Droits sur un fichier. Un contenu de l'utilisateur permet tout, un contenu
/// fourni avec Verso ne se change pas, une Bible sous licence ne s'exporte pas non
/// plus. Vaut aussi sur un poste synchronisé : la publication suivante retirerait
/// le contenu à tout le monde (`check_writable` y permet de corriger un chant).
pub fn check_allowed(filename: &str, action: Action) -> Result<(), String> {
    match action {
        Action::Export if licensed::is_licensed_file(filename) => {
            Err(msg!("Cette Bible est sous licence : son texte ne peut pas être exporté.", "This Bible is licensed: its text cannot be exported."))
        }
        Action::Change if is_official(filename) => Err(read_only_error()),
        _ => Ok(()),
    }
}

/// Noms des fichiers officiels masqués par l'utilisateur.
pub fn hidden_files(app: &AppHandle) -> BTreeSet<String> {
    read_state(&storage::data_dir(app)).hidden
}

/// Date à laquelle la version actuelle d'un contenu officiel a été installée sur
/// ce poste. Celle du fichier sert pour les recueils d'un poste synchronisé,
/// écrits par `sync` ou par l'éditeur, et si aucune date n'a été enregistrée.
pub fn installed_at(app: &AppHandle, path: &Path) -> Option<String> {
    let name = official_name(path.file_name()?.to_str()?)?;
    let by_sync = name.starts_with("songbook-") && sync::is_configured(app);
    installed_at_in(&storage::data_dir(app), path, &name, by_sync)
}

fn installed_at_in(data_dir: &Path, path: &Path, name: &str, by_sync: bool) -> Option<String> {
    let recorded = if by_sync { None } else { read_state(data_dir).installed.remove(name) };
    recorded.or_else(|| fs::metadata(path).and_then(|m| m.modified()).ok().map(storage::utc_stamp))
}

/// Enregistre qu'une nouvelle version d'un contenu vient d'être installée.
fn record_install(data_dir: &Path, name: &str) -> Result<(), String> {
    let _guard = STATE_LOCK.lock().unwrap();
    let mut state = read_state(data_dir);
    state.installed.insert(name.to_string(), storage::utc_stamp(SystemTime::now()));
    write_state(data_dir, &state)
}

/// Affiche ou masque un contenu officiel. Le fichier n'est jamais supprimé.
pub fn set_visible(app: &AppHandle, filename: &str, visible: bool) -> Result<(), String> {
    set_visible_in(&storage::data_dir(app), filename, visible)
}

fn set_visible_in(data_dir: &Path, filename: &str, visible: bool) -> Result<(), String> {
    let name = official_name(filename)
        .ok_or_else(|| msg!("Ce contenu n'est pas fourni avec Verso.", "This content is not included with Verso."))?;
    let _guard = STATE_LOCK.lock().unwrap();
    let mut state = read_state(data_dir);
    if visible {
        state.hidden.remove(&name);
    } else {
        state.hidden.insert(name);
    }
    write_state(data_dir, &state)
}

// ─── Fichiers du build ──────────────────────────────────────────────────────

/// Empreinte Git d'un fichier (`git hash-object`), telle que GitHub la publie.
fn blob_sha(bytes: &[u8]) -> String {
    let mut hasher = Sha1::new();
    hasher.update(format!("blob {}\0", bytes.len()));
    hasher.update(bytes);
    hasher.finalize().iter().map(|b| format!("{b:02x}")).collect()
}

/// Installe les contenus officiels du build (voir `install_bundled_in`).
pub fn install_bundled(app: &AppHandle) {
    let Ok(resource_dir) = app.path().resource_dir() else {
        eprintln!("Dossier des ressources Verso indisponible");
        return;
    };
    let version = app.package_info().version.to_string();
    let result = install_bundled_in(
        &resource_dir,
        &storage::data_dir(app),
        &version,
        sync::is_configured(app),
    );
    if let Err(error) = result {
        eprintln!("Contenus fournis avec Verso : {error}");
    }
}

/// Copie dans `data_dir` les fichiers officiels absents, et ceux dont la version
/// livrée a changé depuis le dernier passage. La version de l'app évite de
/// relire les Bibles du build à chaque démarrage. Un fichier déjà là lors du
/// premier passage est remplacé, même modifié. Sur un poste synchronisé
/// (`synced`), les recueils présents sont laissés à `sync`.
fn install_bundled_in(
    resource_dir: &Path,
    data_dir: &Path,
    app_version: &str,
    synced: bool,
) -> Result<(), String> {
    let _guard = STATE_LOCK.lock().unwrap();
    let mut state = read_state(data_dir);
    let same_app = state.app_version == app_version;
    let mut errors = Vec::new();
    for (kind, files, ..) in SOURCES {
        for file in *files {
            let name = seed_name(file);
            let dest = data_dir.join(file.1);
            let exists = dest.exists();
            if exists && (same_app || (synced && *kind == "songbooks")) {
                continue;
            }
            let src = resource_dir.join(file.0);
            let bytes = match fs::read(&src) {
                Ok(bytes) => bytes,
                Err(e) => {
                    errors.push(format!("{} : {e}", src.display()));
                    continue;
                }
            };
            let sha = blob_sha(&bytes);
            if exists && state.bundled.get(name) == Some(&sha) {
                continue;
            }
            // Version déjà reçue en ligne : sa date d'installation reste juste.
            if exists
                && state.installed.contains_key(name)
                && fs::read(&dest).is_ok_and(|b| blob_sha(&b) == sha)
            {
                state.bundled.insert(name.to_string(), sha);
                continue;
            }
            // Supprimé par l'utilisateur quand c'était possible (la suppression
            // laisse un `.bak`) : le contenu revient, mais masqué.
            if !exists
                && !state.bundled.contains_key(name)
                && dest.with_file_name(format!("{name}.bak")).exists()
            {
                state.hidden.insert(name.to_string());
            }
            match storage::write_atomic(&dest, &bytes) {
                Ok(()) => {
                    state.bundled.insert(name.to_string(), sha);
                    state.installed.insert(name.to_string(), storage::utc_stamp(SystemTime::now()));
                }
                Err(e) => errors.push(format!("{} : {e}", dest.display())),
            }
        }
    }
    // En cas d'échec, l'ancienne version est gardée : nouvel essai au prochain
    // démarrage.
    if errors.is_empty() {
        state.app_version = app_version.to_string();
    }
    write_state(data_dir, &state)?;
    if errors.is_empty() { Ok(()) } else { Err(errors.join(" ; ")) }
}

// ─── Mise à jour en ligne ───────────────────────────────────────────────────

/// Fichier d'un dossier de dépôt, tel que listé par l'API GitHub.
#[derive(Debug, Deserialize)]
struct RemoteFile {
    name: String,
    sha: String,
    size: u64,
}

/// Télécharge les contenus officiels dont la version en ligne diffère de celle
/// installée. Renvoie les types de contenu modifiés (`songbooks`, `bibles`).
/// Un fichier n'est remplacé que complet, conforme à son empreinte et lisible.
pub async fn update_online(app: &AppHandle) -> Result<Vec<String>, String> {
    // Même fournisseur TLS que l'updater ; sans effet s'il est déjà installé.
    let _ = rustls::crypto::ring::default_provider().install_default();
    let client = reqwest::Client::builder()
        .user_agent(concat!("Verso/", env!("CARGO_PKG_VERSION")))
        .connect_timeout(Duration::from_secs(10))
        .timeout(Duration::from_secs(120))
        .build()
        .map_err(|e| format!("Client HTTP : {e}"))?;

    let data_dir = storage::data_dir(app);
    let mut changed = Vec::new();
    let mut errors = Vec::new();
    for (kind, files, repo, dir) in SOURCES {
        if *kind == "songbooks" && sync::is_configured(app) {
            continue;
        }
        match update_kind(&client, &data_dir, files, repo, dir).await {
            Ok((updated, mut failed)) => {
                if updated {
                    storage::invalidate_caches(&app.state::<AppState>(), kind);
                    changed.push(kind.to_string());
                }
                errors.append(&mut failed);
            }
            Err(e) => errors.push(e),
        }
    }
    if changed.is_empty() && !errors.is_empty() {
        return Err(errors.join(" ; "));
    }
    for error in errors {
        eprintln!("Contenus fournis avec Verso : {error}");
    }
    Ok(changed)
}

/// Met à jour les fichiers d'une source. Renvoie vrai si l'un d'eux a changé,
/// et les échecs, qui n'empêchent pas la mise à jour des autres fichiers.
async fn update_kind(
    client: &reqwest::Client,
    data_dir: &Path,
    files: &[SeedFile],
    repo: &str,
    dir: &str,
) -> Result<(bool, Vec<String>), String> {
    let listing = get(
        client,
        &format!("https://api.github.com/repos/{repo}/contents/{dir}"),
        "application/vnd.github+json",
    )
    .await?;
    let remote: Vec<RemoteFile> =
        serde_json::from_slice(&listing).map_err(|e| format!("Liste de {repo} : {e}"))?;

    let mut updated = false;
    let mut errors = Vec::new();
    for file in files {
        let name = seed_name(file);
        let dest = data_dir.join(file.1);
        let Some(entry) = remote.iter().find(|r| r.name == name) else {
            continue;
        };
        if fs::read(&dest).is_ok_and(|b| blob_sha(&b) == entry.sha) {
            continue;
        }
        if entry.size > MAX_DOWNLOAD_BYTES {
            errors.push(format!("{name} : fichier trop gros"));
            continue;
        }
        let url = format!("https://api.github.com/repos/{repo}/git/blobs/{}", entry.sha);
        let result = match get(client, &url, "application/vnd.github.raw+json").await {
            Ok(bytes) => check_download(name, &entry.sha, &bytes)
                .and_then(|()| storage::write_atomic(&dest, &bytes)),
            Err(e) => Err(e),
        };
        match result {
            Ok(()) => {
                updated = true;
                if let Err(e) = record_install(data_dir, name) {
                    errors.push(format!("{name} : {e}"));
                }
            }
            Err(e) => errors.push(format!("{name} : {e}")),
        }
    }
    Ok((updated, errors))
}

async fn get(client: &reqwest::Client, url: &str, accept: &str) -> Result<Vec<u8>, String> {
    let response = client
        .get(url)
        .header("Accept", accept)
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(|e| format!("Téléchargement : {e}"))?;
    let bytes = response.bytes().await.map_err(|e| format!("Téléchargement : {e}"))?;
    Ok(bytes.to_vec())
}

/// Vérifie un fichier téléchargé : empreinte annoncée, puis contenu lisible par
/// cette version de Verso et portant le code attendu.
fn check_download(name: &str, sha: &str, bytes: &[u8]) -> Result<(), String> {
    if blob_sha(bytes) != sha {
        return Err("empreinte inattendue".into());
    }
    storage::check_official_file(name, bytes)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;
    use std::time::{SystemTime, UNIX_EPOCH};

    const HEC: &str = "songbooks/songbook-hec.json";
    const LSG: &str = "bibles/bible-lsg.json";

    /// Dossiers `ressources` et `données` temporaires, avec les cinq fichiers
    /// officiels remplacés par un contenu court.
    fn setup(label: &str) -> (PathBuf, PathBuf) {
        let stamp = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos();
        let root = std::env::temp_dir().join(format!("verso-library-{label}-{stamp}"));
        let (res, data) = (root.join("res"), root.join("data"));
        for (_, files, ..) in SOURCES {
            for (src, dest) in *files {
                fs::create_dir_all(res.join(src).parent().unwrap()).unwrap();
                fs::create_dir_all(data.join(dest).parent().unwrap()).unwrap();
                fs::write(res.join(src), b"v1").unwrap();
            }
        }
        (res, data)
    }

    fn ship(res: &Path, dest: &str, bytes: &[u8]) {
        fs::write(res.join("resources").join(dest), bytes).unwrap();
    }

    #[test]
    fn blob_sha_matches_git() {
        // git hash-object d'un fichier vide.
        assert_eq!(blob_sha(b""), "e69de29bb2d1d6434b8b29ae775ad8c2e48c5391");
    }

    #[test]
    fn official_files_are_recognised_and_cannot_be_deleted() {
        for name in ["songbook-hec.json", "songbook-ref.json", "bible-lsg.json", "BIBLE-DRB.JSON"] {
            assert!(is_official(name), "{name}");
            assert!(check_allowed(name, Action::Change).is_err(), "{name}");
        }
        assert!(!is_official("songbook-abc.json"));
        assert!(check_allowed("songbook-abc.json", Action::Change).is_ok());
    }

    #[test]
    fn first_install_replaces_existing_files() {
        let (res, data) = setup("first");
        fs::write(data.join(HEC), b"modifie").unwrap();
        fs::write(data.join("songbooks/songbook-abc.json"), b"perso").unwrap();
        install_bundled_in(&res, &data, "1.0.0", false).unwrap();
        assert_eq!(fs::read(data.join(HEC)).unwrap(), b"v1");
        assert_eq!(fs::read(data.join(LSG)).unwrap(), b"v1");
        assert_eq!(fs::read(data.join("songbooks/songbook-abc.json")).unwrap(), b"perso");
        assert!(read_state(&data).hidden.is_empty());
    }

    #[test]
    fn app_update_only_replaces_files_whose_shipped_version_changed() {
        let (res, data) = setup("update");
        install_bundled_in(&res, &data, "1.0.0", false).unwrap();
        // Correction reçue en ligne : gardée tant que l'app ne livre rien de neuf.
        fs::write(data.join(HEC), b"en ligne").unwrap();
        fs::write(data.join(LSG), b"en ligne").unwrap();
        install_bundled_in(&res, &data, "1.0.0", false).unwrap();
        assert_eq!(fs::read(data.join(HEC)).unwrap(), b"en ligne");
        ship(&res, HEC, b"v2");
        install_bundled_in(&res, &data, "1.1.0", false).unwrap();
        assert_eq!(fs::read(data.join(HEC)).unwrap(), b"v2");
        assert_eq!(fs::read(data.join(LSG)).unwrap(), b"en ligne");
    }

    #[test]
    fn install_date_follows_the_installed_version() {
        const OLD: &str = "2026-01-02T03:04:05Z";
        let (res, data) = setup("date");
        let date = |by_sync| installed_at_in(&data, &data.join(HEC), "songbook-hec.json", by_sync).unwrap();
        let backdate = || {
            let mut state = read_state(&data);
            state.installed.insert("songbook-hec.json".into(), OLD.into());
            write_state(&data, &state).unwrap();
        };
        // Poste déjà installé, sans date enregistrée : celle du passage à cette
        // version, qui réécrit le fichier.
        fs::write(data.join(HEC), b"v1").unwrap();
        install_bundled_in(&res, &data, "1.0.0", false).unwrap();
        assert!(read_state(&data).installed.contains_key("songbook-hec.json"));

        // Nouvelle version de l'app, même fichier : la date ne bouge pas.
        backdate();
        install_bundled_in(&res, &data, "1.1.0", false).unwrap();
        assert_eq!(date(false), OLD);

        // Fichier livré déjà reçu en ligne : la date ne bouge pas non plus.
        fs::write(data.join(HEC), b"v2").unwrap();
        ship(&res, HEC, b"v2");
        install_bundled_in(&res, &data, "1.2.0", false).unwrap();
        assert_eq!(date(false), OLD);

        // Autre fichier livré, puis mise à jour en ligne : nouvelle date.
        ship(&res, HEC, b"v3");
        install_bundled_in(&res, &data, "1.3.0", false).unwrap();
        assert_ne!(date(false), OLD);
        backdate();
        record_install(&data, "songbook-hec.json").unwrap();
        assert_ne!(date(false), OLD);

        // Poste synchronisé, ou date jamais enregistrée : date du fichier.
        backdate();
        let written = storage::utc_stamp(fs::metadata(data.join(HEC)).unwrap().modified().unwrap());
        assert_eq!(date(true), written);
        write_state(&data, &LibraryState::default()).unwrap();
        assert_eq!(date(false), written);
    }

    #[test]
    fn synced_workstation_keeps_its_songbooks() {
        let (res, data) = setup("synced");
        fs::write(data.join(HEC), b"editeur").unwrap();
        fs::write(data.join(LSG), b"ancien").unwrap();
        install_bundled_in(&res, &data, "1.0.0", true).unwrap();
        assert_eq!(fs::read(data.join(HEC)).unwrap(), b"editeur");
        assert_eq!(fs::read(data.join(LSG)).unwrap(), b"v1");
    }

    #[test]
    fn content_deleted_before_comes_back_hidden() {
        let (res, data) = setup("deleted");
        fs::write(data.join("songbooks/songbook-hec.json.bak"), b"supprime").unwrap();
        install_bundled_in(&res, &data, "1.0.0", false).unwrap();
        assert!(data.join(HEC).exists());
        let hidden: Vec<String> = read_state(&data).hidden.into_iter().collect();
        assert_eq!(hidden, ["songbook-hec.json"]);
    }

    #[test]
    fn visibility_persists_and_survives_an_app_update() {
        let (res, data) = setup("visible");
        install_bundled_in(&res, &data, "1.0.0", false).unwrap();
        set_visible_in(&data, "bible-lsg.json", false).unwrap();
        ship(&res, LSG, b"v2");
        install_bundled_in(&res, &data, "1.1.0", false).unwrap();
        assert!(read_state(&data).hidden.contains("bible-lsg.json"));
        assert!(data.join(LSG).exists());
        set_visible_in(&data, "bible-lsg.json", true).unwrap();
        assert!(read_state(&data).hidden.is_empty());
        assert!(set_visible_in(&data, "songbook-abc.json", false).is_err());
    }

    #[test]
    fn download_is_checked_before_it_replaces_a_file() {
        let good = br#"{"songbook_code":"HEC","songs":[{"title":"A","verses":[{"text":"x"}]}]}"#;
        assert!(check_download("songbook-hec.json", &blob_sha(good), good).is_ok());
        assert!(check_download("songbook-hec.json", &blob_sha(b"autre"), good).is_err());
        assert!(check_download("songbook-ref.json", &blob_sha(good), good).is_err());
        assert!(check_download("bible-lsg.json", &blob_sha(good), good).is_err());
        let empty = br#"{"songbook_code":"HEC","songs":[]}"#;
        assert!(check_download("songbook-hec.json", &blob_sha(empty), empty).is_err());
    }

    #[test]
    fn licensed_bibles_are_read_only_but_can_be_hidden() {
        assert!(is_official("bible-fac.vblic"));
        for name in ["bible-fac.vblic", "BIBLE-FAC.VBLIC"] {
            assert!(check_allowed(name, Action::Change).is_err());
            assert!(check_allowed(name, Action::Export).unwrap_err().contains("licensed"));
        }
        // Les autres contenus fournis avec Verso restent exportables.
        assert!(check_allowed("bible-lsg.json", Action::Export).is_ok());

        let (_, data) = setup("licensed");
        set_visible_in(&data, "bible-fac.vblic", false).unwrap();
        assert!(read_state(&data).hidden.contains("bible-fac.vblic"));
        set_visible_in(&data, "bible-fac.vblic", true).unwrap();
        assert!(read_state(&data).hidden.is_empty());
    }

    /// Même contrôle que pour les autres contenus, sur le fichier chiffré : seul
    /// un fichier intact, à la clé de ce build et au bon nom, remplace l'ancien.
    #[test]
    fn licensed_download_is_checked_before_it_replaces_a_file() {
        use crate::licensed::{test_key, tests::{install, FIXTURE, KEY}};
        let (_, data) = setup("licensed-download");
        let good = fs::read(install(&data, FIXTURE)).unwrap();
        let check = |name: &str, bytes: &[u8]| check_download(name, &blob_sha(bytes), bytes);

        test_key::set(Some(KEY));
        check("bible-fac.vblic", &good).unwrap();
        assert!(check_download("bible-fac.vblic", &blob_sha(b"autre"), &good).is_err());
        assert!(check("bible-lsg.vblic", &good).is_err(), "code d'une autre Bible");
        assert!(check("bible-fac.vblic", &good[..good.len() - 1]).is_err(), "tronqué");
        assert!(check("bible-fac.vblic", FIXTURE.as_bytes()).is_err(), "JSON en clair");
        assert!(check("bible-fac.json", &good).is_err(), "fichier chiffré sous un nom de JSON");
        for key in [None, Some([8; 32])] {
            test_key::set(key);
            assert!(check("bible-fac.vblic", &good).is_err());
        }
    }

    /// Les fichiers livrés passent le contrôle appliqué aux téléchargements.
    #[test]
    fn shipped_files_pass_the_download_check() {
        let root = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
        for (_, files, ..) in SOURCES {
            for file in *files {
                let bytes = fs::read(root.join(file.0)).unwrap();
                storage::check_official_file(seed_name(file), &bytes).unwrap();
            }
        }
    }

    /// Contrôle manuel des sources en ligne : `cargo test -- --ignored online`.
    #[test]
    #[ignore = "accès réseau"]
    fn online_sources_deliver_valid_files() {
        let _ = rustls::crypto::ring::default_provider().install_default();
        let (_, data) = setup("online");
        let client = reqwest::Client::builder().user_agent("Verso/test").build().unwrap();
        tauri::async_runtime::block_on(async {
            for (_, files, repo, dir) in SOURCES {
                let (updated, errors) = update_kind(&client, &data, files, repo, dir).await.unwrap();
                assert!(updated && errors.is_empty(), "{errors:?}");
                let (again, _) = update_kind(&client, &data, files, repo, dir).await.unwrap();
                assert!(!again, "rien à télécharger la seconde fois");
            }
        });
    }
}
