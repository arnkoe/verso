//! Contenus fournis avec Verso : les recueils et les Bibles livrés avec l'app
//! (`SONGBOOK_SEED_FILES`, `BIBLE_SEED_FILES`, `LICENSED_BIBLE_SEED_FILES`). Ils
//! sont en lecture seule pour l'utilisateur, qui peut seulement les masquer, et
//! tenus à jour par l'éditeur.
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
use crate::storage::{self, AppState, BIBLE_SEED_FILES, LICENSED_BIBLE_SEED_FILES, SONGBOOK_SEED_FILES};
use crate::sync;

type SeedFile = (&'static str, &'static str);

/// Type de contenu, listes de fichiers officiels, dépôt, dossier.
type Source = (&'static str, &'static [&'static [SeedFile]], &'static str, &'static str);

/// Sources en ligne. Les fichiers se lisent par `readable_files`. Ces
/// dépôts sont publics : une Bible sous licence n'y figure que chiffrée
/// (`.vblic`), jamais en JSON.
const SOURCES: &[Source] = &[
    ("songbooks", &[SONGBOOK_SEED_FILES], "arnkoe/verso-songbooks", ""),
    ("bibles", &[BIBLE_SEED_FILES, LICENSED_BIBLE_SEED_FILES], "arnkoe/verso", "src-tauri/resources/bibles"),
];

/// Fichiers d'une source que ce build sait lire : sans clé, les Bibles sous
/// licence sont ignorées, à l'installation comme à la mise à jour.
fn readable_files(lists: &[&[SeedFile]]) -> Vec<SeedFile> {
    lists
        .concat()
        .into_iter()
        .filter(|file| licensed::has_key() || !licensed::is_licensed_file(file.1))
        .collect()
}

const GITHUB_API: &str = "https://api.github.com";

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

/// Réserve une action aux contenus de l'utilisateur : renommer, remplacer ou
/// supprimer un recueil ou une Bible, exporter une Bible. Un contenu fourni avec
/// Verso peut seulement être masqué, y compris sur un poste synchronisé : la
/// publication suivante le retirerait à tout le monde (`check_writable` y permet
/// de corriger un chant).
pub fn check_personal(filename: &str) -> Result<(), String> {
    if is_official(filename) {
        return Err(read_only_error());
    }
    Ok(())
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
pub(crate) fn blob_sha(bytes: &[u8]) -> String {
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
        SOURCES,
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
/// premier passage est remplacé, même modifié, et gardé en `.bak`. Sur un poste synchronisé
/// (`synced`), les recueils présents sont laissés à `sync`.
fn install_bundled_in(
    sources: &[Source],
    resource_dir: &Path,
    data_dir: &Path,
    app_version: &str,
    synced: bool,
) -> Result<(), String> {
    let _guard = STATE_LOCK.lock().unwrap();
    let mut state = read_state(data_dir);
    let same_app = state.app_version == app_version;
    let mut errors = Vec::new();
    for (kind, lists, ..) in sources {
        for file in &readable_files(lists) {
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
            // Fichier que Verso n'a pas installé : recueil ou Bible de l'utilisateur
            // au nom d'un contenu désormais fourni. Il en garde une copie.
            if exists && !state.bundled.contains_key(name) {
                if let Err(e) = keep_aside(&dest, &bytes) {
                    errors.push(format!("{} : {e}", dest.display()));
                    continue;
                }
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

/// Copie `path` en `.bak`, comme une suppression dans les Réglages, si son contenu
/// n'est pas déjà `new`.
fn keep_aside(path: &Path, new: &[u8]) -> Result<(), String> {
    let old = fs::read(path).map_err(storage::io_text)?;
    if old == new {
        return Ok(());
    }
    let mut aside = path.as_os_str().to_owned();
    aside.push(".bak");
    storage::write_atomic(Path::new(&aside), &old)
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
    for (kind, lists, repo, dir) in SOURCES {
        if *kind == "songbooks" && sync::is_configured(app) {
            continue;
        }
        match update_kind(&client, &data_dir, GITHUB_API, &readable_files(lists), repo, dir).await {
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
    api: &str,
    files: &[SeedFile],
    repo: &str,
    dir: &str,
) -> Result<(bool, Vec<String>), String> {
    let listing = get(
        client,
        &format!("{api}/repos/{repo}/contents/{dir}"),
        "application/vnd.github+json",
        MAX_DOWNLOAD_BYTES,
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
        let url = format!("{api}/repos/{repo}/git/blobs/{}", entry.sha);
        let result = match get(client, &url, "application/vnd.github.raw+json", entry.size).await {
            Ok(bytes) => install_download(&dest, name, &entry.sha, &bytes),
            Err(e) => Err(e),
        };
        match result {
            Ok(false) => {}
            Ok(true) => {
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

/// Télécharge `url`, sans jamais garder plus de `max` octets en mémoire.
async fn get(client: &reqwest::Client, url: &str, accept: &str, max: u64) -> Result<Vec<u8>, String> {
    let failed = |e| format!("Téléchargement : {e}");
    let mut response = client
        .get(url)
        .header("Accept", accept)
        .send()
        .await
        .and_then(|r| r.error_for_status())
        .map_err(failed)?;
    let mut bytes = Vec::new();
    while let Some(chunk) = response.chunk().await.map_err(failed)? {
        if (bytes.len() + chunk.len()) as u64 > max {
            return Err("Téléchargement : réponse plus grosse que prévu".into());
        }
        bytes.extend_from_slice(&chunk);
    }
    Ok(bytes)
}

/// Remplace `dest` par un fichier téléchargé, s'il passe `check_download`. Renvoie
/// faux, sans erreur, pour une Bible sous licence chiffrée avec une clé plus
/// récente que cette version de Verso : le fichier installé est gardé.
fn install_download(dest: &Path, name: &str, sha: &str, bytes: &[u8]) -> Result<bool, String> {
    let intact = blob_sha(bytes) == sha;
    if intact && licensed::is_licensed_file(name) && licensed::has_unknown_key(bytes) {
        return Ok(false);
    }
    check_download(name, sha, bytes)?;
    storage::write_atomic(dest, bytes)?;
    Ok(true)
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

    /// Installation depuis les sources réelles.
    fn install_bundled_in(res: &Path, data: &Path, version: &str, synced: bool) -> Result<(), String> {
        super::install_bundled_in(SOURCES, res, data, version, synced)
    }

    /// Dossiers `ressources` et `données` temporaires, avec les cinq fichiers
    /// officiels remplacés par un contenu court.
    fn setup(label: &str) -> (PathBuf, PathBuf) {
        let stamp = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos();
        let root = std::env::temp_dir().join(format!("verso-library-{label}-{stamp}"));
        let (res, data) = (root.join("res"), root.join("data"));
        for (_, lists, ..) in SOURCES {
            for (src, dest) in readable_files(lists) {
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
            assert!(check_personal(name).is_err(), "{name}");
        }
        assert!(!is_official("songbook-abc.json"));
        assert!(check_personal("songbook-abc.json").is_ok());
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
        assert!(check_personal("bible-fac.vblic").is_err());
        assert!(check_personal("BIBLE-FAC.VBLIC").is_err());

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
        use crate::licensed::{test_key, tests::{install, seal, without_credit, FIXTURE, KEY}};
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
        for json in without_credit() {
            assert!(check("bible-fac.vblic", &seal(&json)).unwrap_err().contains("copyright"), "{json}");
        }
        for key in [None, Some([8; 32])] {
            test_key::set(key);
            assert!(check("bible-fac.vblic", &good).is_err());
        }
    }

    /// Une Bible sous licence listée suit le chemin des autres contenus :
    /// installée depuis le build, corrigée en ligne, puis par une version de l'app.
    #[test]
    fn listed_licensed_bible_is_installed_then_updated() {
        use crate::licensed::{test_key, tests::{seal, FIXTURE, KEY}};
        const NAME: &str = "bible-fac.vblic";
        const FAC: &str = "bibles/bible-fac.vblic";
        const LISTED: &[Source] = &[("bibles", &[BIBLE_SEED_FILES, &[("resources/bibles/bible-fac.vblic", FAC)]], "", "")];
        let (res, data) = setup("licensed-listed");
        let install = |version| super::install_bundled_in(LISTED, &res, &data, version, false);
        let dest = data.join(FAC);
        let installed = || fs::read(&dest).unwrap();
        let version = |text: &str| seal(&FIXTURE.replace("Premier verset inventé", text));
        let (v1, v2, v3) = (version("Un"), version("Deux"), version("Trois"));

        test_key::set(Some(KEY));
        ship(&res, FAC, &v1);
        install("1.0.0").unwrap();
        assert_eq!(installed(), v1);
        assert_eq!(fs::read(data.join(LSG)).unwrap(), b"v1");

        // Téléchargement tronqué : refusé, le fichier en place est gardé.
        let truncated = &v2[..v2.len() - 1];
        assert!(install_download(&dest, NAME, &blob_sha(truncated), truncated).is_err());
        assert_eq!(installed(), v1);
        assert!(install_download(&dest, NAME, &blob_sha(&v2), &v2).unwrap());
        assert_eq!(installed(), v2);

        // La correction en ligne reste tant que l'app ne livre rien de neuf.
        install("1.1.0").unwrap();
        assert_eq!(installed(), v2);
        ship(&res, FAC, &v3);
        install("1.2.0").unwrap();
        assert_eq!(installed(), v3);
    }

    /// Après un changement de clé, une version installée garde sa Bible, sans
    /// erreur. Tout autre fichier refusé reste une erreur.
    #[test]
    fn download_with_an_unknown_key_is_not_an_update() {
        use crate::licensed::{self, test_key, tests::{install, seal, FIXTURE, KEY}};
        const NAME: &str = "bible-fac.vblic";
        let (_, data) = setup("licensed-new-key");
        let dest = install(&data, FIXTURE);
        let current = fs::read(&dest).unwrap();
        let download = |name: &str, bytes: &[u8]| install_download(&dest, name, &blob_sha(bytes), bytes);
        let newer = seal(&FIXTURE.replace("Premier verset inventé", "Corrigé"));

        // Cette version a la clé `KEY` ; le fichier en ligne en annonce une autre.
        test_key::set(Some(KEY));
        let mut other_key = newer.clone();
        other_key[6] ^= 1;
        assert_eq!(download(NAME, &other_key), Ok(false));
        assert_eq!(fs::read(&dest).unwrap(), current);
        assert_eq!(licensed::read(&dest).unwrap().bible_code, "FAC");

        // Téléchargement abîmé, même si l'octet touché est dans l'identifiant.
        assert!(install_download(&dest, NAME, &blob_sha(&newer), &other_key).is_err());
        // Fichier altéré, tronqué, ou chiffré sous un nom de JSON.
        let mut altered = newer.clone();
        *altered.last_mut().unwrap() ^= 1;
        assert!(download(NAME, &altered).is_err());
        assert!(download(NAME, &other_key[..12]).is_err());
        assert!(download("bible-fac.json", &other_key).is_err());
        assert_eq!(fs::read(&dest).unwrap(), current);

        assert_eq!(download(NAME, &newer), Ok(true));
        assert_eq!(fs::read(&dest).unwrap(), newer);
    }

    /// Build sans clé : la Bible sous licence est ignorée sans erreur, que son
    /// fichier soit livré ou non ; un build avec clé l'installe ensuite.
    #[test]
    fn listed_licensed_bible_is_skipped_without_a_key() {
        use crate::licensed::{test_key, tests::{seal, FIXTURE, KEY}};
        const FAC: &str = "bibles/bible-fac.vblic";
        const LISTS: &[&[SeedFile]] = &[BIBLE_SEED_FILES, &[("resources/bibles/bible-fac.vblic", FAC)]];
        const LISTED: &[Source] = &[("bibles", LISTS, "", "")];
        let (res, data) = setup("licensed-skipped");
        let install = || super::install_bundled_in(LISTED, &res, &data, "1.0.0", false);

        test_key::set(None);
        assert_eq!(readable_files(LISTS), BIBLE_SEED_FILES);
        install().unwrap();
        ship(&res, FAC, &seal(FIXTURE));
        install().unwrap();
        assert!(!data.join(FAC).exists());
        assert!(data.join(LSG).exists());

        test_key::set(Some(KEY));
        assert_eq!(readable_files(LISTS).len(), BIBLE_SEED_FILES.len() + 1);
        install().unwrap();
        assert!(data.join(FAC).exists());
    }

    /// Les fichiers livrés passent le contrôle appliqué aux téléchargements. Les
    /// Bibles sous licence ne sont contrôlées qu'avec la clé (`VERSO_BIBLE_KEY`) :
    /// à lancer ainsi avant de les publier.
    #[test]
    fn shipped_files_pass_the_download_check() {
        let root = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
        for (_, lists, ..) in SOURCES {
            for file in &readable_files(lists) {
                let bytes = fs::read(root.join(file.0)).unwrap();
                storage::check_official_file(seed_name(file), &bytes).unwrap();
            }
        }
    }

    /// Faux GitHub sur ce poste : sert `routes` (chemin, réponse HTTP complète) et
    /// renvoie son adresse. Une réponse peut être coupée ou ne jamais finir.
    fn serve(routes: Vec<(String, Vec<u8>)>) -> String {
        use std::io::{Read, Write};
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let api = format!("http://{}", listener.local_addr().unwrap());
        std::thread::spawn(move || {
            for stream in listener.incoming() {
                let mut stream = stream.unwrap();
                let mut request = Vec::new();
                let mut buffer = [0; 1024];
                while !request.windows(4).any(|w| w == b"\r\n\r\n") {
                    match stream.read(&mut buffer) {
                        Ok(n) if n > 0 => request.extend_from_slice(&buffer[..n]),
                        _ => break,
                    }
                }
                let request = String::from_utf8_lossy(&request).into_owned();
                let path = request.split(' ').nth(1).unwrap_or_default();
                let missing = b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\n\r\n".to_vec();
                let response = routes.iter().find(|(p, _)| p == path).map_or(missing, |(_, r)| r.clone());
                let _ = stream.write_all(&response);
            }
        });
        api
    }

    fn ok(body: &[u8]) -> Vec<u8> {
        [format!("HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n", body.len()).as_bytes(), body].concat()
    }

    fn online(data: &Path, api: &str) -> Result<(bool, Vec<String>), String> {
        let _ = rustls::crypto::ring::default_provider().install_default();
        let client = reqwest::Client::builder().no_proxy().timeout(Duration::from_secs(2)).build().unwrap();
        tauri::async_runtime::block_on(update_kind(&client, data, api, SONGBOOK_SEED_FILES, "r", ""))
    }

    fn songbook(code: &str, title: &str) -> Vec<u8> {
        format!(r#"{{"songbook_code":"{code}","songs":[{{"title":"{title}","verses":[{{"text":"x"}}]}}]}}"#).into_bytes()
    }

    /// Liste d'un dépôt : nom, empreinte et taille annoncées.
    fn listing(files: &[(&str, &str, u64)]) -> (String, Vec<u8>) {
        let files: Vec<_> = files
            .iter()
            .map(|(name, sha, size)| serde_json::json!({ "name": name, "sha": sha, "size": size, "type": "file" }))
            .collect();
        ("/repos/r/contents/".into(), ok(&serde_json::to_vec(&files).unwrap()))
    }

    fn blob(sha: &str, response: Vec<u8>) -> (String, Vec<u8>) {
        (format!("/repos/r/git/blobs/{sha}"), response)
    }

    #[test]
    fn online_update_replaces_only_what_differs() {
        let (_, data) = setup("online-ok");
        let (hec, reflets) = (songbook("HEC", "Corrigé"), songbook("REF", "Inchangé"));
        fs::write(data.join(HEC), songbook("HEC", "Ancien")).unwrap();
        fs::write(data.join("songbooks/songbook-ref.json"), &reflets).unwrap();
        let (sha, same) = (blob_sha(&hec), blob_sha(&reflets));
        // Le contenu de REF n'est pas servi : le demander serait une erreur.
        let api = serve(vec![
            listing(&[("README.md", "0", 1), ("songbook-hec.json", &sha, hec.len() as u64), ("songbook-ref.json", &same, 1)]),
            blob(&sha, ok(&hec)),
        ]);
        assert_eq!(online(&data, &api), Ok((true, vec![])));
        assert_eq!(fs::read(data.join(HEC)).unwrap(), hec);
        assert!(read_state(&data).installed.contains_key("songbook-hec.json"));
        assert_eq!(online(&data, &api), Ok((false, vec![])));
        // Fichier abîmé ou effacé sur ce poste : rétabli.
        fs::write(data.join(HEC), "").unwrap();
        assert_eq!(online(&data, &api), Ok((true, vec![])));
        fs::remove_file(data.join(HEC)).unwrap();
        assert_eq!(online(&data, &api), Ok((true, vec![])));
        assert_eq!(fs::read(data.join(HEC)).unwrap(), hec);
    }

    /// Une mauvaise réponse ne remplace rien et n'empêche pas les autres fichiers.
    #[test]
    fn online_update_refuses_unexpected_answers() {
        let (_, data) = setup("online-bad");
        let old = songbook("HEC", "Ancien");
        let (hec, reflets) = (songbook("HEC", "Corrigé"), songbook("REF", "Corrigé"));
        let (sha, ref_sha) = (blob_sha(&hec), blob_sha(&reflets));
        let mut truncated = ok(&hec);
        truncated.truncate(truncated.len() - 10);
        let unfinished = b"HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n5\r\nabcde\r\n".to_vec();
        let endless = [b"HTTP/1.1 200 OK\r\nConnection: close\r\n\r\n".to_vec(), vec![b' '; 3 * 1024 * 1024]].concat();
        let size = hec.len() as u64;
        for (label, size, answer) in [
            ("tronquée", size, truncated),
            ("interrompue", size, unfinished),
            ("autre contenu", size, ok(b"<html>Connexion requise</html>")),
            ("plus longue qu'annoncé", size, endless),
            ("trop grosse", MAX_DOWNLOAD_BYTES + 1, ok(&hec)),
            ("erreur", size, b"HTTP/1.1 500 Oops\r\nContent-Length: 0\r\n\r\n".to_vec()),
        ] {
            fs::write(data.join(HEC), &old).unwrap();
            fs::write(data.join("songbooks/songbook-ref.json"), "ancien").unwrap();
            let api = serve(vec![
                listing(&[("songbook-hec.json", &sha, size), ("songbook-ref.json", &ref_sha, reflets.len() as u64)]),
                blob(&sha, answer),
                blob(&ref_sha, ok(&reflets)),
            ]);
            let (updated, errors) = online(&data, &api).unwrap();
            assert!(updated, "{label} : l'autre recueil est mis à jour");
            assert_eq!(errors.len(), 1, "{label} : {errors:?}");
            assert!(errors[0].starts_with("songbook-hec.json"), "{label} : {errors:?}");
            assert_eq!(errors[0].contains("plus grosse que prévu"), label == "plus longue qu'annoncé", "{errors:?}");
            assert_eq!(fs::read(data.join(HEC)).unwrap(), old, "{label}");
            assert_eq!(fs::read_dir(data.join("songbooks")).unwrap().count(), 2, "{label} : aucun reste");
        }
    }

    #[test]
    fn online_update_fails_quietly_without_a_usable_listing() {
        let (_, data) = setup("online-listing");
        let path = || "/repos/r/contents/".to_string();
        let never = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let closed = std::net::TcpListener::bind("127.0.0.1:0").unwrap().local_addr().unwrap();
        for (label, api) in [
            ("portail Wi-Fi", serve(vec![(path(), ok(b"<html></html>"))])),
            ("limite de GitHub", serve(vec![(path(), ok(br#"{"message":"API rate limit exceeded"}"#))])),
            ("dépôt absent", serve(vec![])),
            ("hors connexion", format!("http://{closed}")),
            ("serveur muet", format!("http://{}", never.local_addr().unwrap())),
        ] {
            assert!(online(&data, &api).is_err(), "{label}");
        }
        // Fichier retiré du dépôt : celui du poste est gardé.
        fs::write(data.join(HEC), "gardé").unwrap();
        assert_eq!(online(&data, &serve(vec![listing(&[])])), Ok((false, vec![])));
        assert_eq!(fs::read(data.join(HEC)).unwrap(), "gardé".as_bytes());
    }

    #[test]
    fn missing_or_damaged_state_is_rebuilt() {
        let (res, data) = setup("state");
        for damage in [None, Some(""), Some("{"), Some("[]"), Some(r#"{"hidden":3}"#), Some("{}")] {
            install_bundled_in(&res, &data, "1.0.0", false).unwrap();
            match damage {
                Some(text) => fs::write(data.join("library.json"), text).unwrap(),
                None => fs::remove_file(data.join("library.json")).unwrap(),
            }
            fs::remove_file(data.join(HEC)).unwrap();
            install_bundled_in(&res, &data, "1.0.0", false).unwrap();
            assert_eq!(fs::read(data.join(HEC)).unwrap(), b"v1", "{damage:?}");
            assert_eq!(read_state(&data).app_version, "1.0.0", "{damage:?}");
        }
        // Champs d'une autre version : les masqués restent masqués.
        fs::write(data.join("library.json"), r#"{"hidden":["bible-lsg.json"],"autre":1}"#).unwrap();
        install_bundled_in(&res, &data, "1.0.0", false).unwrap();
        assert!(read_state(&data).hidden.contains("bible-lsg.json"));
    }

    /// Fichier absent du paquet : les autres sont installés, et il l'est au
    /// lancement suivant. Une version plus ancienne remet ses propres fichiers.
    #[test]
    fn incomplete_package_and_older_version() {
        let (res, data) = setup("incomplete");
        fs::remove_file(res.join("resources").join(HEC)).unwrap();
        assert!(install_bundled_in(&res, &data, "1.0.0", false).unwrap_err().contains("songbook-hec.json"));
        assert!(!data.join(HEC).exists() && data.join(LSG).exists());
        ship(&res, HEC, b"v1");
        install_bundled_in(&res, &data, "1.0.0", false).unwrap();
        assert!(data.join(HEC).exists());

        ship(&res, HEC, b"v2");
        install_bundled_in(&res, &data, "1.1.0", false).unwrap();
        ship(&res, HEC, b"v1");
        install_bundled_in(&res, &data, "1.0.0", false).unwrap();
        assert_eq!(fs::read(data.join(HEC)).unwrap(), b"v1");
    }

    /// Recueil de l'utilisateur au nom d'un contenu que Verso fournit désormais.
    #[test]
    fn personal_file_replaced_by_a_provided_one_is_kept_aside() {
        let (res, data) = setup("personal");
        fs::write(data.join(HEC), b"perso").unwrap();
        fs::write(data.join(LSG), b"v1").unwrap();
        install_bundled_in(&res, &data, "1.0.0", false).unwrap();
        assert_eq!(fs::read(data.join(HEC)).unwrap(), b"v1");
        assert_eq!(fs::read(data.join("songbooks/songbook-hec.json.bak")).unwrap(), b"perso");
        assert!(!data.join("bibles/bible-lsg.json.bak").exists(), "fichier identique");
        // Les versions suivantes remplacent un fichier fourni : rien à garder.
        ship(&res, HEC, b"v2");
        install_bundled_in(&res, &data, "1.1.0", false).unwrap();
        assert_eq!(fs::read(data.join("songbooks/songbook-hec.json.bak")).unwrap(), b"perso");
        assert!(read_state(&data).hidden.is_empty());
    }

    /// Contrôle manuel des sources en ligne : `cargo test -- --ignored online`.
    #[test]
    #[ignore = "accès réseau"]
    fn online_sources_deliver_valid_files() {
        let _ = rustls::crypto::ring::default_provider().install_default();
        let (_, data) = setup("online");
        let client = reqwest::Client::builder().user_agent("Verso/test").build().unwrap();
        tauri::async_runtime::block_on(async {
            for (_, lists, repo, dir) in SOURCES {
                let files = &readable_files(lists);
                let (updated, errors) = update_kind(&client, &data, GITHUB_API, files, repo, dir).await.unwrap();
                assert!(updated && errors.is_empty(), "{errors:?}");
                let (again, _) = update_kind(&client, &data, GITHUB_API, files, repo, dir).await.unwrap();
                assert!(!again, "rien à télécharger la seconde fois");
            }
        });
    }
}
