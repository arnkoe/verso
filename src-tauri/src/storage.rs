//! Stockage fichiers : tout l'état applicatif vit dans le dossier de données de
//! l'app (app data dir). Pas de base SQLite. Les recueils et les Bibles livrés
//! avec l'app (contenus fournis avec Verso) y sont installés et tenus à jour par le module
//! `library` ; l'utilisateur ne peut que les masquer. Des images d'exemple sont
//! déposées au premier lancement (voir `seed_defaults`). Tout le reste
//! appartient à l'utilisateur.
//!
//! Arborescence (sous app_data_dir) :
//!   songbooks/songbook-<recueil>.json - un fichier par recueil (déposés/édités par l'utilisateur)
//!   bibles/bible-<traduction>.json - une bible par traduction (déposées par l'utilisateur)
//!   bibles/bible-<traduction>.vblic - Bible sous licence, chiffrée (voir `licensed`)
//!   library.json            - état des contenus fournis avec Verso (masqués, versions et dates d'installation)
//!   settings.json           - réglages choisis (écran de projection, Bible par défaut, langue, thèmes)
//!   projection_state.json   - dernier état projeté (repris à l'ouverture de la projection)
//!   pdf/<fichier>           - PDFs déposés par l'utilisateur
//!   images/<fichier>        - images déposées par l'utilisateur
//!
//! Chaque sous-module gère un type de contenu ; ce fichier garde ce qu'ils
//! partagent : état, chemins, installation initiale et accès aux fichiers.
//!
//! Les bibles sont en lecture seule pour l'app : elles sont lues à la demande
//! depuis le dossier `bibles/` et mises en cache mémoire.

mod bibles;
mod content;
mod exchange;
mod projection_state;
mod settings;
mod songs;

use std::borrow::Cow;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError};

use serde::Serialize;
use tauri::{AppHandle, Manager};

use crate::lang::msg;

pub use bibles::*;
pub use content::*;
pub use exchange::*;
pub use projection_state::*;
pub use settings::*;
pub use songs::*;

// ─── État partagé ───────────────────────────────────────────────────────────

#[derive(Default)]
pub struct AppState {
    /// Cache des bibles déjà chargées en mémoire (clé = code de bible).
    pub bibles: Mutex<std::collections::HashMap<String, Bible>>,
    /// Cache du recueil de chants.
    pub songs: Mutex<Option<Vec<Song>>>,
    /// Dernier état projeté depuis le lancement, que le fichier n'a pas toujours
    /// (voir `shows_licensed_bible`).
    pub projection: Mutex<Option<serde_json::Value>>,
    /// Sérialise les écritures de `settings.json` (plusieurs fenêtres).
    pub settings: Mutex<()>,
}

/// Champs d'un fichier que cette version de Verso ne connaît pas.
pub type Extra = serde_json::Map<String, serde_json::Value>;

/// Sérialise les modifications des recueils et des Bibles : elles relisent un
/// fichier puis le réécrivent, et une autre s'y perdrait. À prendre avant les
/// verrous d'`AppState`.
pub(crate) fn lock_content() -> MutexGuard<'static, ()> {
    static LOCK: Mutex<()> = Mutex::new(());
    // Rien n'est protégé par la valeur : un verrou empoisonné reste utilisable.
    LOCK.lock().unwrap_or_else(PoisonError::into_inner)
}

// ─── Chemins ────────────────────────────────────────────────────────────────

/// Dossier de données : un répertoire « Verso » sous le dossier de données de
/// l'app (app data dir). On évite délibérément les Documents de l'utilisateur :
/// sous macOS ils sont protégés par TCC et provoquent des demandes d'autorisation
/// répétées tant que l'app n'a pas une signature stable. L'utilisateur ouvre ce
/// dossier via le bouton dédié (commande `reveal_verso_dir`).
pub fn data_dir(app: &AppHandle) -> PathBuf {
    let dir = app
        .path()
        .app_data_dir()
        .expect("dossier de données indisponible")
        .join("Verso");
    let _ = fs::create_dir_all(&dir);
    dir
}

/// Sous-dossier du dossier de données, créé au besoin : `songbooks`, `bibles`, `pdf`
/// ou `images`. L'utilisateur peut y déposer ses fichiers directement.
pub fn content_dir(app: &AppHandle, kind: &str) -> PathBuf {
    let dir = data_dir(app).join(kind);
    let _ = fs::create_dir_all(&dir);
    dir
}

/// Code → partie du nom de fichier (`songbook-<slug>.json`, `bible-<slug>.json`),
/// en ASCII. `fallback` : slug d'un code sans lettre ni chiffre. Doit rester
/// cohérent avec le découpage des ressources empaquetées.
fn slug(code: &str, fallback: &str) -> String {
    let slug: String = code
        .trim()
        .to_lowercase()
        .chars()
        .filter_map(|c| match c {
            ' ' | '-' | '_' => Some('-'),
            // Tout autre caractère (accents, ponctuation) est ignoré.
            c => c.is_ascii_alphanumeric().then_some(c),
        })
        .collect();
    if slug.is_empty() { fallback.to_string() } else { slug }
}

// ─── Seed initial ─────────────────────────────────────────────────────────────

/// Recueils et Bibles fournis avec Verso, empaquetés dans le build (libres
/// de droits, ou sous licence permettant la redistribution avec attribution) et
/// installés dans le dossier de données par le module `library`. Cette liste
/// définit les contenus officiels, en lecture seule. Le chemin source est relatif au dossier de ressources
/// du bundle ; la destination est relative à `data_dir`.
/// Chaque bible embarquée porte son crédit dans son champ `bible_copyright`
/// (« Texte libre de droits » pour la Darby et la Louis Segond 1910, éditeur et
/// année pour la Darby révisée sous licence CC BY-NC-ND), affiché dans
/// l'opérateur et en pied du slide projeté.
pub const SONGBOOK_SEED_FILES: &[(&str, &str)] = &[
    (
        "resources/songbooks/songbook-ref.json",
        "songbooks/songbook-ref.json",
    ),
    (
        "resources/songbooks/songbook-hec.json",
        "songbooks/songbook-hec.json",
    ),
];

pub const BIBLE_SEED_FILES: &[(&str, &str)] = &[
    ("resources/bibles/bible-drb.json", "bibles/bible-drb.json"),
    ("resources/bibles/bible-drr.json", "bibles/bible-drr.json"),
    ("resources/bibles/bible-lsg.json", "bibles/bible-lsg.json"),
];

/// Bibles sous licence fournies avec Verso : fichiers chiffrés `bible-<slug>.vblic`
/// (voir `licensed`), rangés à côté des autres. Vide tant qu'aucun accord n'est
/// signé. Un build sans clé les ignore.
pub const LICENSED_BIBLE_SEED_FILES: &[(&str, &str)] = &[];

const IMAGE_SEED_FILES: &[(&str, &str)] = &[
    ("resources/images/cene.png", "images/cene.png"),
    ("resources/images/ciel.png", "images/ciel.png"),
];

fn copy_seed_files(app: &AppHandle, files: &[(&str, &str)]) {
    let Ok(resource_dir) = app.path().resource_dir() else {
        eprintln!("Dossier des ressources Verso indisponible");
        return;
    };
    let dest_dir = data_dir(app);
    for (resource_rel, dest_rel) in files {
        let dest = dest_dir.join(dest_rel);
        let src = resource_dir.join(resource_rel);
        if let Err(error) = fs::copy(&src, &dest) {
            eprintln!(
                "Impossible d'amorcer {} depuis {} : {error}",
                dest.display(),
                src.display()
            );
        }
    }
}

/// Prépare le dossier de données au démarrage : installe ou met à jour les
/// contenus fournis avec Verso, et dépose les images d'exemple au premier lancement si le
/// dossier des images est vide (marqueur `.seeded`).
pub fn seed_defaults(app: &AppHandle) {
    songbooks_dir(app);
    bibles_dir(app);
    crate::library::install_bundled(app);

    let marker = data_dir(app).join(".seeded");
    if marker.exists() {
        return;
    }
    if files_with_ext(&content_dir(app, "images"), IMAGE_EXTS).is_empty() {
        copy_seed_files(app, IMAGE_SEED_FILES);
    }
    let _ = fs::write(&marker, b"");
}

// ─── Helpers fichiers ───────────────────────────────────────────────────────

/// Vrai pour les fichiers cachés (commençant par `.`), notamment les fichiers
/// AppleDouble `._*` créés par macOS, qui ne doivent jamais être traités comme
/// des recueils ou des bibles réels.
fn is_hidden(name: &str) -> bool {
    name.starts_with('.')
}

/// Nom d'un fichier visible qui porte une de ces extensions (en minuscules, avec le
/// point), sans tenir compte de la casse.
fn has_ext(name: &str, exts: &[&str]) -> bool {
    let name = name.to_lowercase();
    !is_hidden(&name) && exts.iter().any(|ext| name.ends_with(ext))
}

/// Fichiers visibles d'un dossier qui portent une de ces extensions.
fn files_with_ext(dir: &Path, exts: &[&str]) -> Vec<PathBuf> {
    fs::read_dir(dir)
        .map(|entries| {
            entries
                .flatten()
                .map(|entry| entry.path())
                .filter(|path| has_ext(path_name(path), exts) && path.is_file())
                .collect()
        })
        .unwrap_or_default()
}

fn path_name(path: &Path) -> &str {
    path.file_name().and_then(|name| name.to_str()).unwrap_or_default()
}

/// Cause d'une erreur de fichier, dans la langue de l'interface pour les plus
/// courantes : celles du système sont en anglais sur macOS.
pub(crate) fn io_text(e: std::io::Error) -> String {
    use std::io::ErrorKind;
    // Codes du système : `ErrorKind` ne les nomme pas tous dans la version de Rust
    // déclarée par `Cargo.toml`.
    let is = |unix: &[i32], windows: &[i32]| {
        e.raw_os_error().is_some_and(|code| if cfg!(windows) { windows } else { unix }.contains(&code))
    };
    match e.kind() {
        ErrorKind::NotFound => msg!("fichier ou dossier introuvable", "file or folder not found"),
        ErrorKind::PermissionDenied => msg!("accès refusé", "access denied"),
        // EROFS ; ERROR_WRITE_PROTECT.
        _ if is(&[30], &[19]) => msg!("accès refusé", "access denied"),
        // ENOSPC ; ERROR_HANDLE_DISK_FULL, ERROR_DISK_FULL.
        _ if is(&[28], &[39, 112]) => msg!("disque plein", "disk full"),
        // ENAMETOOLONG (Linux, macOS) ; ERROR_INVALID_NAME, ERROR_FILENAME_EXCED_RANGE.
        _ if is(&[36, 63], &[123, 206]) => msg!("nom de fichier trop long ou interdit", "file name too long or not allowed"),
        // EISDIR.
        _ if is(&[21], &[]) => msg!("c'est un dossier", "it is a folder"),
        _ => e.to_string(),
    }
}

/// Lit un fichier que `replace_atomic` peut remplacer au même moment. Windows refuse
/// alors parfois de l'ouvrir, un court instant (« accès refusé ») : sans nouvel essai,
/// un contenu valide passerait pour absent ou illisible. Un vrai refus est rendu après
/// un dixième de seconde. Le renommage n'en a pas besoin : `fs::rename` remplace aussi
/// un fichier en cours de lecture.
pub(crate) fn read_bytes(path: &Path) -> std::io::Result<Vec<u8>> {
    const RETRIES: u32 = if cfg!(windows) { 20 } else { 0 };
    for _ in 0..RETRIES {
        match fs::read(path) {
            Err(e) if e.kind() == std::io::ErrorKind::PermissionDenied => {
                std::thread::sleep(std::time::Duration::from_millis(5));
            }
            done => return done,
        }
    }
    fs::read(path)
}

fn read_file(path: &Path) -> Result<Vec<u8>, String> {
    read_bytes(path).map_err(io_text).map_err(|e| msg!("Lecture : {e}", "Read error: {e}"))
}

/// Octets JSON d'un fichier tapé à la main : le Bloc-notes de Windows y ajoute un
/// BOM, ou l'enregistre en UTF-16, que `serde_json` refuse.
fn json_bytes(bytes: &[u8]) -> Cow<'_, [u8]> {
    match bytes {
        [0xEF, 0xBB, 0xBF, rest @ ..] => Cow::Borrowed(rest),
        [0xFF, 0xFE, ..] | [0xFE, 0xFF, ..] => crate::openlyrics::decode_unicode(bytes)
            .map_or(Cow::Borrowed(bytes), |text| Cow::Owned(text.into_bytes())),
        _ => Cow::Borrowed(bytes),
    }
}

/// Lit un JSON écrit par l'utilisateur, avec une erreur qui dit où regarder.
pub(crate) fn from_user_json<T: serde::de::DeserializeOwned>(bytes: &[u8]) -> Result<T, String> {
    serde_json::from_slice(&json_bytes(bytes)).map_err(|e| {
        let (line, column) = (e.line(), e.column());
        let detail = e.to_string();
        let missing = detail.strip_prefix("missing field `").and_then(|rest| rest.split('`').next());
        match missing {
            Some(field) => msg!("champ « {field} » absent (ligne {line}, colonne {column})", "missing field “{field}” (line {line}, column {column})"),
            None if e.is_data() => msg!("valeur inattendue ({detail})", "unexpected value ({detail})"),
            None => msg!("le JSON est mal formé (ligne {line}, colonne {column})", "malformed JSON (line {line}, column {column})"),
        }
    })
}

fn to_json<T: Serialize>(value: &T) -> Result<Vec<u8>, String> {
    serde_json::to_vec(value).map_err(|e| msg!("Sérialisation : {e}", "Serialization error: {e}"))
}

/// Écriture atomique : écrit dans un fichier temporaire puis renomme.
pub fn write_atomic(path: &Path, bytes: &[u8]) -> Result<(), String> {
    replace_atomic(path, |tmp| {
        fs::write(tmp, bytes).map_err(io_text).map_err(|e| msg!("Écriture : {e}", "Write error: {e}"))
    })
}

/// Copie atomique : `dest` garde son contenu si la copie échoue, y compris quand
/// `src` est ce même fichier (une copie directe le viderait).
fn copy_atomic(src: &Path, dest: &Path) -> Result<(), String> {
    replace_atomic(dest, |tmp| {
        fs::copy(src, tmp).map(|_| ()).map_err(io_text).map_err(|e| msg!("Copie : {e}", "Copy error: {e}"))
    })
}

/// Remplace `path` par le fichier temporaire que remplit `fill`. Son nom est
/// propre à chaque écriture : deux écritures simultanées ne se mélangent pas. Il
/// est retiré en cas d'échec.
fn replace_atomic(path: &Path, fill: impl FnOnce(&Path) -> Result<(), String>) -> Result<(), String> {
    static COUNT: AtomicU64 = AtomicU64::new(0);
    let count = COUNT.fetch_add(1, Ordering::Relaxed);
    let tmp = path.with_file_name(format!(".verso-{}-{count}.tmp", std::process::id()));
    let done = fill(&tmp)
        .and_then(|()| fs::rename(&tmp, path).map_err(io_text).map_err(|e| msg!("Renommage : {e}", "Rename error: {e}")));
    if done.is_err() {
        let _ = fs::remove_file(&tmp);
    }
    done
}

/// Empêche les noms de fichiers d'échapper le dossier (path traversal).
pub fn sanitize_filename(name: &str) -> Option<String> {
    let base = Path::new(name).file_name()?.to_str()?.to_string();
    if base.is_empty() || base == "." || base == ".." {
        return None;
    }
    Some(base)
}

/// Horodatage RFC 3339 en UTC, à la seconde (`2026-11-26T14:20:00Z`).
pub fn utc_stamp(t: std::time::SystemTime) -> String {
    chrono::DateTime::<chrono::Utc>::from(t).to_rfc3339_opts(chrono::SecondsFormat::Secs, true)
}

#[cfg(test)]
mod test_support {
    use std::collections::BTreeSet;
    use std::fs;
    use std::path::{Path, PathBuf};
    use std::time::{SystemTime, UNIX_EPOCH};

    use super::*;

    pub fn manifest_path(rel: &str) -> PathBuf {
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(rel)
    }

    pub fn test_dir(name: &str) -> PathBuf {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("verso-{name}-{nonce}"));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    pub fn list_bibles_in(dir: &Path, hidden: &BTreeSet<String>) -> Vec<ContentEntry> {
        list_content_in(dir, "bibles", BIBLE_EXTS, hidden, |_| None)
    }
}

#[cfg(test)]
mod tests {
    use super::test_support::test_dir;
    use super::*;

    fn names(dir: &Path) -> Vec<String> {
        let mut names: Vec<_> = fs::read_dir(dir).unwrap().flatten().map(|e| e.file_name().into_string().unwrap()).collect();
        names.sort();
        names
    }

    #[test]
    fn failed_writes_leave_nothing_behind() {
        let dir = test_dir("atomic-fail");
        fs::create_dir(dir.join("pris.json")).unwrap();
        assert!(write_atomic(&dir.join("pris.json"), b"{}").is_err());
        assert!(write_atomic(&dir.join("absent/x.json"), b"{}").is_err());
        fs::write(dir.join("a.png"), "image").unwrap();
        assert!(copy_atomic(&dir.join("absent.png"), &dir.join("a.png")).is_err());
        assert_eq!(fs::read(dir.join("a.png")).unwrap(), b"image");
        assert_eq!(names(&dir), ["a.png", "pris.json"]);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn file_errors_are_explained() {
        let dir = test_dir("errors");
        assert_eq!(read_file(&dir.join("absent")).unwrap_err(), "Read error: file or folder not found");
        assert_eq!(write_atomic(&dir.join("absent/x"), b"").unwrap_err(), "Write error: file or folder not found");
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(read_file(&dir).unwrap_err(), "Read error: it is a folder");
            let path = dir.join("x.json");
            fs::write(&path, "avant").unwrap();
            fs::set_permissions(&dir, fs::Permissions::from_mode(0o500)).unwrap();
            assert_eq!(write_atomic(&path, b"apres").unwrap_err(), "Write error: access denied");
            fs::set_permissions(&dir, fs::Permissions::from_mode(0o700)).unwrap();
            assert_eq!(fs::read(&path).unwrap(), b"avant");
        }
        let long = dir.join(songbook_file_name(&"a".repeat(300)));
        assert_eq!(write_atomic(&long, b"{}").unwrap_err(), "Rename error: file name too long or not allowed");
        assert_eq!(names(&dir).iter().filter(|n| n.ends_with(".tmp")).count(), 0);
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn simultaneous_writes_never_mix() {
        let dir = test_dir("atomic-race");
        let path = dir.join("x.json");
        std::thread::scope(|scope| {
            for i in 0..8u8 {
                let path = &path;
                scope.spawn(move || {
                    for _ in 0..20 {
                        write_atomic(path, &vec![i; 100_000 + i as usize]).unwrap();
                        // Comme l'app : Windows peut refuser la lecture pendant un remplacement.
                        let read = read_bytes(path).unwrap();
                        assert!(read.len() == 100_000 + read[0] as usize && read.iter().all(|b| *b == read[0]));
                    }
                });
            }
        });
        assert_eq!(names(&dir), ["x.json"]);
        fs::remove_dir_all(dir).unwrap();
    }

    /// Une image du dossier Verso, glissée sur la fenêtre, est ajoutée sur
    /// elle-même.
    #[test]
    fn copying_a_file_onto_itself_keeps_it() {
        let dir = test_dir("self-copy");
        let image = dir.join("a.png");
        fs::write(&image, vec![7; 5000]).unwrap();
        copy_atomic(&image, &image).unwrap();
        assert_eq!(fs::read(&image).unwrap(), vec![7; 5000]);
        #[cfg(unix)]
        {
            let link = dir.join("lien.png");
            std::os::unix::fs::symlink(&image, &link).unwrap();
            copy_atomic(&link, &image).unwrap();
            assert_eq!(fs::read(&image).unwrap(), vec![7; 5000]);
        }
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn listing_keeps_visible_files_of_the_right_type() {
        let dir = test_dir("listing");
        for name in ["B.PNG", "a.jpeg", "é.webp", "c.gif", ".d.png", "._B.PNG", "e.png.bak", "png", "f.pdf"] {
            fs::write(dir.join(name), "x").unwrap();
        }
        fs::create_dir(dir.join("dossier.png")).unwrap();
        let mut expected = vec!["B.PNG", "a.jpeg", "é.webp"];
        #[cfg(unix)]
        {
            std::os::unix::fs::symlink(dir.join("B.PNG"), dir.join("lien.png")).unwrap();
            std::os::unix::fs::symlink(dir.join("absent"), dir.join("casse.png")).unwrap();
            expected.push("lien.png");
        }
        let mut found: Vec<_> = files_with_ext(&dir, IMAGE_EXTS).iter().map(|p| path_name(p).to_string()).collect();
        found.sort();
        expected.sort();
        assert_eq!(found, expected);
        assert!(files_with_ext(&dir.join("absent"), IMAGE_EXTS).is_empty());
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn file_names_cannot_leave_their_folder() {
        for (raw, clean) in [("../../a.png", Some("a.png")), ("/etc/passwd", Some("passwd")), ("a/..", None), ("..", None), ("", None), ("/", None)] {
            assert_eq!(sanitize_filename(raw).as_deref(), clean, "{raw}");
        }
        #[cfg(windows)]
        assert_eq!(sanitize_filename(r"..\..\a.png").as_deref(), Some("a.png"));
        for (code, file) in [("../../X", "songbook-x.json"), ("CON", "songbook-con.json"), (" Été 2_b ", "songbook-t-2-b.json"), (r#"a/\:*?"<>|b"#, "songbook-ab.json"), ("é", "songbook-sans-recueil.json")] {
            assert_eq!(songbook_file_name(code), file);
        }
    }
}
