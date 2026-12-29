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
//! Les bibles sont en lecture seule pour l'app : elles sont lues à la demande
//! depuis le dossier `bibles/` et mises en cache mémoire.

use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use crate::lang::msg;
use crate::library::check_personal;

// ─── Modèles ────────────────────────────────────────────────────────────────

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Verse {
    #[serde(rename = "type", default = "default_verse_type")]
    pub vtype: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub number: Option<i64>,
    pub text: String,
}

/// Type de section par défaut (strophe) si le champ `type` est absent du JSON,
/// pour éviter qu'une seule section mal formée n'empêche le parsing de tout le recueil.
fn default_verse_type() -> String {
    "verse".to_string()
}

/// Normalise un code de type de section vers la forme canonique internationale
/// (`verse`, `chorus`, `bridge`, `intro`, `outro`, `prechorus`, `middle`,
/// `solo`, `other` ; les trois derniers viennent d'OpenLyrics). Accepte aussi
/// les anciens codes français (`S`, `R`, `P`, `I`, `O`) des recueils existants
/// ainsi que les alias longs FR/EN, pour une lecture rétrocompatible. Tout code
/// inconnu retombe sur `verse`.
pub fn canonical_vtype(raw: &str) -> &'static str {
    match raw.trim().to_ascii_lowercase().as_str() {
        "v" | "s" | "verse" | "strophe" | "couplet" => "verse",
        "c" | "r" | "chorus" | "refrain" => "chorus",
        "b" | "p" | "bridge" | "pont" => "bridge",
        "i" | "intro" | "introduction" => "intro",
        "o" | "outro" | "final" | "coda" => "outro",
        "pc" | "prechorus" | "pre-chorus" | "pré-refrain" | "pre-refrain" => "prechorus",
        "middle" | "transition" => "middle",
        "solo" => "solo",
        "other" | "autre" => "other",
        _ => "verse",
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Song {
    /// Identifiant de session : assigné séquentiellement à la lecture des
    /// recueils (`read_songbook_files`), il n'est ni lu ni écrit dans les
    /// fichiers. Sert uniquement de clé de lookup en mémoire pour
    /// `get_song`/`update_song`. Les recueils déposés par l'utilisateur n'ont
    /// donc pas à fournir d'`id` ; un champ `id` présent dans un ancien fichier
    /// est ignoré.
    #[serde(default, skip_serializing)]
    pub id: i64,
    pub title: String,
    #[serde(default)]
    pub author: Option<String>,
    /// Mention de copyright, affichée après l'auteur dans la ligne de crédit
    /// de la projection. Reprise d'OpenLyrics (`<copyright>`).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub copyright: Option<String>,
    /// Numéro CCLI du chant : conservé (et réécrit à l'export OpenLyrics
    /// `<ccliNo>`), jamais affiché.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ccli: Option<u64>,
    #[serde(default)]
    pub songbook_code: Option<String>,
    #[serde(default)]
    pub source_number: Option<i64>,
    pub verses: Vec<Verse>,
    /// Nom du fichier de recueil d'où vient le chant (`read_songbook_files`),
    /// jamais écrit : dit quel fichier réécrire et si le recueil est officiel.
    #[serde(skip)]
    pub file: String,
}

/// Fichier de recueil : enveloppe portant le nom lisible une seule fois, plus
/// la liste des chants. Le code (`songbook_code`) et le nom
/// (`songbook_name`) sont propagés sur chaque `Song` à la lecture pour rester
/// disponibles à plat.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Songbook {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub songbook_code: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub songbook_name: Option<String>,
    /// Date et heure d'ajout du recueil à Verso (RFC 3339, UTC), affichées dans
    /// Réglages > Recueils. Stockée dans le fichier car celui-ci est réécrit à
    /// chaque enregistrement : sa date de création système ne tient pas.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub songbook_added_at: Option<String>,
    pub songs: Vec<Song>,
}

/// Vue allégée pour la liste de recherche (sans le corps des strophes).
#[derive(Debug, Clone, Serialize)]
pub struct SongSummary {
    pub id: i64,
    pub title: String,
    pub songbook_code: Option<String>,
    pub source_number: Option<i64>,
    /// Première ligne de chaque couplet (incipits), pour la recherche.
    pub incipits: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BibleBook {
    pub name: String,
    /// chapters[c] = versets du chapitre c+1 ; chapters[c][v] = verset v+1.
    pub chapters: Vec<Vec<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Bible {
    pub bible_code: String,
    /// Nom lisible de la traduction (ex. « Bible du Semeur »). Optionnel ; à
    /// défaut on retombe sur le code `bible_code`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bible_name: Option<String>,
    /// Mention de crédit/licence de la traduction (ex. éditeur + licence CC).
    /// Optionnelle ; affichée discrètement dans l'interface quand elle est
    /// présente (traductions sous licence exigeant l'attribution).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bible_copyright: Option<String>,
    pub books: Vec<BibleBook>,
}

impl Bible {
    /// Versets d'un chapitre (numéroté à partir de 1), s'il existe et n'est pas vide.
    pub fn chapter(&self, book: &str, chapter: usize) -> Option<&[String]> {
        let book = self.books.iter().find(|b| b.name == book)?;
        let verses = book.chapters.get(chapter.checked_sub(1)?)?;
        (!verses.is_empty()).then_some(verses.as_slice())
    }
}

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

/// Dossier contenant un fichier JSON par recueil de chants. Public pour que le
/// module `sync` puisse y recopier les recueils tirés du dépôt de données et en
/// extraire ceux à publier.
pub fn songbooks_dir(app: &AppHandle) -> PathBuf {
    let dir = data_dir(app).join("songbooks");
    let _ = fs::create_dir_all(&dir);
    dir
}

/// Dossier contenant un fichier JSON par traduction de bible (déposé par l'utilisateur).
fn bibles_dir(app: &AppHandle) -> PathBuf {
    let dir = data_dir(app).join("bibles");
    let _ = fs::create_dir_all(&dir);
    dir
}

/// Nom de recueil → slug ASCII utilisé dans le nom de fichier `songbook-<slug>.json`.
/// Doit rester cohérent avec le découpage des ressources empaquetées.
fn book_slug(book: &str) -> String {
    let mut s = String::new();
    for c in book.trim().to_lowercase().chars() {
        if c.is_ascii_alphanumeric() {
            s.push(c);
        } else if c == ' ' || c == '-' || c == '_' {
            s.push('-');
        }
        // tout autre caractère (accents, ponctuation) est ignoré
    }
    if s.is_empty() {
        "sans-recueil".to_string()
    } else {
        s
    }
}

/// Code de bible → slug ASCII utilisé dans le nom de fichier `bible-<slug>.json`.
/// Même normalisation que `book_slug`, avec un repli neutre.
pub fn bible_slug(code: &str) -> String {
    let mut s = String::new();
    for c in code.trim().to_lowercase().chars() {
        if c.is_ascii_alphanumeric() {
            s.push(c);
        } else if c == ' ' || c == '-' || c == '_' {
            s.push('-');
        }
    }
    if s.is_empty() {
        "sans-bible".to_string()
    } else {
        s
    }
}

fn projection_state_path(app: &AppHandle) -> PathBuf {
    data_dir(app).join("projection_state.json")
}

/// Dossier des médias d'un type donné, au même niveau que `songbooks/` et
/// `bibles/`. L'utilisateur y dépose ses fichiers directement (pas d'import via
/// l'interface).
pub fn media_dir(app: &AppHandle, kind: &str) -> PathBuf {
    let dir = data_dir(app).join(kind);
    let _ = fs::create_dir_all(&dir);
    dir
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

fn has_media_file(dir: &Path, extensions: &[&str]) -> bool {
    fs::read_dir(dir)
        .map(|entries| {
            entries.flatten().any(|entry| {
                let path = entry.path();
                path.is_file()
                    && path
                        .file_name()
                        .and_then(|name| name.to_str())
                        .map(|name| {
                            !is_hidden(name)
                                && extensions
                                    .iter()
                                    .any(|ext| name.to_lowercase().ends_with(ext))
                        })
                        .unwrap_or(false)
            })
        })
        .unwrap_or(false)
}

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
    let images = media_dir(app, "images");
    if !has_media_file(&images, &[".jpg", ".jpeg", ".png", ".webp"]) {
        copy_seed_files(app, IMAGE_SEED_FILES);
    }
    let _ = fs::write(&marker, b"");
}

// ─── Chants ─────────────────────────────────────────────────────────────────

/// Vrai pour les fichiers cachés (commençant par `.`), notamment les fichiers
/// AppleDouble `._*` créés par macOS, qui ne doivent jamais être traités comme
/// des recueils ou des bibles réels.
fn is_hidden(name: &str) -> bool {
    name.starts_with('.')
}

/// Liste les fichiers `<prefix>*.json` d'un dossier, triés par nom.
fn prefixed_json_files(dir: &Path, prefix: &str) -> Vec<PathBuf> {
    let mut files: Vec<PathBuf> = fs::read_dir(dir)
        .map(|it| {
            it.flatten()
                .map(|e| e.path())
                .filter(|p| {
                    p.file_name()
                        .and_then(|n| n.to_str())
                        .map(|n| !is_hidden(n) && n.starts_with(prefix) && n.ends_with(".json"))
                        .unwrap_or(false)
                })
                .collect()
        })
        .unwrap_or_default();
    files.sort();
    files
}

/// Liste les fichiers `songbook-*.json` d'un dossier, triés par nom. Public pour
/// que le module `sync` partage exactement le même critère (préfixe + extension)
/// lors de la copie des recueils entre le dossier de données et le clone Git.
pub fn songbook_files(dir: &Path) -> Vec<PathBuf> {
    prefixed_json_files(dir, "songbook-")
}

/// Parse un fichier de recueil en acceptant deux formats : le format wrapper
/// actuel (`{ songbook_code, songbook_name, songs: [...] }`) et l'ancien
/// format (tableau de chants nu) encore présent dans les installations
/// existantes.
fn parse_songbook(bytes: &[u8]) -> Result<Songbook, serde_json::Error> {
    match serde_json::from_slice::<Songbook>(bytes) {
        Ok(book) => Ok(book),
        Err(_) => serde_json::from_slice::<Vec<Song>>(bytes).map(|songs| Songbook {
            songbook_code: None,
            songbook_name: None,
            songbook_added_at: None,
            songs,
        }),
    }
}

fn read_songbook_files(files: &[PathBuf]) -> Result<Vec<Song>, String> {
    let mut songs: Vec<Song> = Vec::new();
    // Compteur d'id de session. Les fichiers sont lus dans un ordre déterministe
    // (`songbook_files` trie), donc la même installation reproduit les mêmes id à
    // chaque chargement, ce qui suffit à la stabilité intra-session attendue par
    // `get_song`/`update_song`. Aucun id n'est attendu dans les fichiers.
    let mut next_id: i64 = 0;
    for path in files {
        let bytes = fs::read(path).map_err(|e| msg!("Lecture de {} : {e}", "Cannot read {}: {e}", path.display()))?;
        let book: Songbook =
            parse_songbook(&bytes).map_err(|e| msg!("Recueil {} invalide : {e}", "Invalid songbook {}: {e}", path.display()))?;
        let file = path.file_name().and_then(|n| n.to_str()).unwrap_or_default();
        // Propage le code du recueil (wrapper) vers chaque chant qui ne le porte
        // pas, pour que le filtrage/groupement par code fonctionne. Le nom
        // lisible n'est pas propagé : il se résout via `list_songbooks`.
        for mut s in book.songs {
            s.id = next_id;
            next_id += 1;
            s.file = file.to_string();
            if s.songbook_code.is_none() {
                s.songbook_code = book.songbook_code.clone();
            }
            // Normalise les types de section en mémoire : les anciens codes
            // français restent lisibles même si le fichier n'a pas été migré.
            for v in &mut s.verses {
                v.vtype = canonical_vtype(&v.vtype).to_string();
            }
            songs.push(s);
        }
    }
    Ok(songs)
}

pub fn load_songs(app: &AppHandle, state: &AppState) -> Result<Vec<Song>, String> {
    {
        let cache = state.songs.lock().unwrap();
        if let Some(s) = cache.as_ref() {
            return Ok(s.clone());
        }
    }

    // Lecture du dossier `songbooks/` : un fichier par recueil.
    let dir = songbooks_dir(app);
    let files = songbook_files(&dir);
    let songs = read_songbook_files(&files)?;

    *state.songs.lock().unwrap() = Some(songs.clone());
    Ok(songs)
}

/// S'assure que le cache des chants est chargé, puis exécute `f` sous le lock
/// avec un emprunt de la liste. Évite de cloner tout le Vec (corps des strophes
/// inclus) pour des accès en lecture seule comme `list_songs`/`get_song`, où
/// seul un sous-ensemble des champs est lu.
pub fn with_songs<T>(
    app: &AppHandle,
    state: &AppState,
    f: impl FnOnce(&[Song]) -> T,
) -> Result<T, String> {
    {
        let cache = state.songs.lock().unwrap();
        if let Some(s) = cache.as_ref() {
            return Ok(f(s));
        }
    }

    // Cache froid : on lit le dossier puis on l'installe, et on applique `f` sur
    // la version mise en cache (sous le lock) pour rester cohérent.
    let dir = songbooks_dir(app);
    let files = songbook_files(&dir);
    let songs = read_songbook_files(&files)?;
    let mut cache = state.songs.lock().unwrap();
    let stored = cache.insert(songs);
    Ok(f(stored))
}

/// Invalide le cache mémoire des chants : le prochain `load_songs` relira le
/// dossier `songbooks/`. Utilisé après une synchronisation (pull) qui a remplacé
/// les fichiers de recueils sous les pieds du cache.
pub fn invalidate_songs_cache(state: &AppState) {
    *state.songs.lock().unwrap() = None;
}

/// Remplace les sections d'un chant et réécrit son recueil, et lui seul. Refusé
/// pour un recueil officiel, sauf sur un poste synchronisé (voir `library`).
pub fn update_song(
    app: &AppHandle,
    state: &AppState,
    id: i64,
    verses: Vec<Verse>,
) -> Result<(), String> {
    let mut songs = load_songs(app, state)?;
    let song = songs
        .iter_mut()
        .find(|s| s.id == id)
        .ok_or_else(|| msg!("Chant introuvable", "Song not found"))?;
    crate::library::check_writable(app, &song.file)?;
    song.verses = verses;
    let file = song.file.clone();
    write_songbook(&songbooks_dir(app).join(&file), &songs, &file)?;
    *state.songs.lock().unwrap() = Some(songs);
    Ok(())
}

/// Réécrit le recueil `path` avec ceux des `songs` qui viennent de `file`, au
/// format wrapper : le code et le nom lisible en tête, puis les chants. Le nom et
/// la date d'ajout ne sont pas portés par les chants : ils sont repris du fichier
/// existant.
fn write_songbook(path: &Path, songs: &[Song], file: &str) -> Result<(), String> {
    let songs: Vec<Song> = songs.iter().filter(|s| s.file == file).cloned().collect();
    let existing = fs::read(path).ok().and_then(|b| parse_songbook(&b).ok());
    let book = Songbook {
        songbook_code: songs
            .iter()
            .find_map(|s| s.songbook_code.clone())
            .filter(|s| !s.is_empty()),
        songbook_name: existing
            .as_ref()
            .and_then(|b| b.songbook_name.clone())
            .filter(|s| !s.is_empty()),
        songbook_added_at: existing.and_then(|b| b.songbook_added_at),
        songs,
    };
    let json = serde_json::to_vec(&book).map_err(|e| msg!("Sérialisation : {e}", "Serialization error: {e}"))?;
    write_atomic(path, &json)
}

// ─── Bibles ─────────────────────────────────────────────────────────────────

pub fn load_bible(app: &AppHandle, state: &AppState, bible_code: &str) -> Result<Bible, String> {
    load_bible_in(&bibles_dir(app), state, bible_code)
}

fn load_bible_in(dir: &Path, state: &AppState, bible_code: &str) -> Result<Bible, String> {
    {
        let cache = state.bibles.lock().unwrap();
        if let Some(b) = cache.get(bible_code) {
            return Ok(b.clone());
        }
    }
    // Privilégie le nom canonique, mais accepte aussi les fichiers plus anciens
    // ou déposés directement par l'utilisateur sous un autre nom. Le code
    // interne de la Bible reste la source de vérité.
    let path = find_bible_path(dir, bible_code)
        .ok_or_else(|| msg!("Bible « {bible_code} » introuvable", "Bible “{bible_code}” not found"))?;
    let bible = read_bible_file(&path).map_err(|e| format!("{bible_code} : {e}"))?;
    state
        .bibles
        .lock()
        .unwrap()
        .insert(bible_code.to_string(), bible.clone());
    Ok(bible)
}

fn path_name(path: &Path) -> &str {
    path.file_name().and_then(|name| name.to_str()).unwrap_or_default()
}

/// Lit une Bible installée : JSON en clair, ou Bible sous licence déchiffrée en
/// mémoire.
fn read_bible_file(path: &Path) -> Result<Bible, String> {
    if crate::licensed::is_licensed_file(path_name(path)) {
        return crate::licensed::read(path);
    }
    let bytes = fs::read(path).map_err(|e| msg!("Lecture : {e}", "Read error: {e}"))?;
    serde_json::from_slice(&bytes).map_err(|e| msg!("Bible invalide : {e}", "Invalid Bible: {e}"))
}

// ─── Gestion des contenus (ajout / suppression depuis la modale) ─────────────

/// Fichiers du dossier `bibles/` : JSON en clair, ou Bible sous licence chiffrée.
const BIBLE_EXTS: &[&str] = &[".json", crate::licensed::EXTENSION];

/// Type de contenu géré par la fenêtre des Réglages → (sous-dossier, extensions
/// autorisées). `songbooks` et `bibles` sont des JSON, sauf les Bibles sous
/// licence ; `pdf` et `images` sont des fichiers loose. Le Zefania XML passe par
/// `zefania_candidate` et `import_zefania`.
fn content_kind(kind: &str) -> Option<(&'static str, &'static [&'static str])> {
    match kind {
        "songbooks" => Some(("songbooks", &[".json"])),
        "bibles" => Some(("bibles", BIBLE_EXTS)),
        "pdf" => Some(("pdf", &[".pdf"])),
        "images" => Some(("images", &[".jpg", ".jpeg", ".png", ".webp"])),
        _ => None,
    }
}

// ─── Format Verso (fichiers d'échange) ──────────────────────────────────────
//
// Les recueils et les Bibles s'échangent dans des fichiers `.vsongs` et
// `.vbible` : le JSON des fichiers installés, précédé d'un en-tête `format` /
// `format_version`. Les fichiers installés dans le dossier de données restent
// des `.json` sans en-tête. L'en-tête est facultatif à l'ajout (les anciens
// `.json` restent acceptés) ; un en-tête d'un autre type ou d'une version plus
// récente est refusé.

const SONGBOOK_FORMAT: &str = "verso-songbook";
const BIBLE_FORMAT: &str = "verso-bible";
const FORMAT_VERSION: u64 = 1;

/// Extensions acceptées à l'ajout depuis la modale (format Verso, puis `.json`
/// historique). Pour les autres types, ce sont celles du dossier.
fn import_exts(kind: &str) -> Option<&'static [&'static str]> {
    match kind {
        "songbooks" => Some(&[".vsongs", ".json"]),
        "bibles" => Some(&[".vbible", ".json"]),
        _ => content_kind(kind).map(|(_, exts)| exts),
    }
}

#[derive(Deserialize)]
struct FormatHeader {
    #[serde(default)]
    format: Option<String>,
    #[serde(default)]
    format_version: Option<u64>,
}

/// Vérifie l'en-tête éventuel d'un fichier à ajouter (`expected` : format
/// attendu). Un fichier sans en-tête lisible est accepté : sa structure est
/// validée ensuite.
fn check_format(bytes: &[u8], expected: &str) -> Result<(), String> {
    let Ok(header) = serde_json::from_slice::<FormatHeader>(bytes) else {
        return Ok(());
    };
    match header.format.as_deref() {
        None => {}
        Some(f) if f == expected => {}
        Some(SONGBOOK_FORMAT) => return Err(msg!("Ce fichier contient un recueil, pas une Bible.", "This file contains a songbook, not a Bible.")),
        Some(BIBLE_FORMAT) => return Err(msg!("Ce fichier contient une Bible, pas un recueil.", "This file contains a Bible, not a songbook.")),
        Some(_) => return Err(msg!("Format de fichier inconnu.", "Unknown file format.")),
    }
    if header.format_version.is_some_and(|v| v > FORMAT_VERSION) {
        return Err(msg!("Ce fichier vient d'une version plus récente de Verso.", "This file comes from a newer version of Verso."));
    }
    Ok(())
}

/// JSON indenté de `value`, précédé de l'en-tête du format Verso.
fn with_format_header<T: Serialize>(format: &str, value: &T) -> Result<Vec<u8>, String> {
    let body = serde_json::to_vec_pretty(value).map_err(|e| msg!("Sérialisation : {e}", "Serialization error: {e}"))?;
    // `value` est une structure à champs obligatoires : `body` est un objet
    // non vide (`{` suivi d'un saut de ligne et du premier champ).
    let mut out =
        format!("{{\n  \"format\": \"{format}\",\n  \"format_version\": {FORMAT_VERSION},")
            .into_bytes();
    out.extend_from_slice(&body[1..]);
    Ok(out)
}

/// Fichier `.vsongs` d'un recueil installé (`bytes` : son JSON). La date
/// d'ajout à Verso n'est pas exportée : l'ajout la réécrit.
fn songbook_export_bytes(bytes: &[u8]) -> Result<Vec<u8>, String> {
    let mut book = parse_songbook(bytes).map_err(|e| msg!("Recueil invalide : {e}", "Invalid songbook: {e}"))?;
    if book.songbook_code.is_none() {
        book.songbook_code = book_code(&book);
    }
    book.songbook_added_at = None;
    with_format_header(SONGBOOK_FORMAT, &book)
}

/// Fichier `.vbible` d'une Bible installée (`bytes` : son JSON).
fn bible_export_bytes(bytes: &[u8]) -> Result<Vec<u8>, String> {
    let bible: Bible = serde_json::from_slice(bytes).map_err(|e| msg!("Bible invalide : {e}", "Invalid Bible: {e}"))?;
    with_format_header(BIBLE_FORMAT, &bible)
}

/// JSON de la Bible à exporter, désignée par son fichier ou par son code.
fn read_exportable_bible(dir: &Path, filename: &str) -> Result<Vec<u8>, String> {
    let name = sanitize_filename(filename).ok_or_else(|| msg!("Nom de fichier invalide", "Invalid file name"))?;
    let mut path = dir.join(&name);
    if !path.is_file() {
        let stem = name.strip_suffix(".json").unwrap_or(&name);
        path = bible_with_code(dir, stem.strip_prefix("bible-").unwrap_or(stem), None)
            .ok_or_else(|| msg!("Fichier introuvable", "File not found"))?;
    }
    check_personal(path_name(&path))?;
    fs::read(&path).map_err(|e| msg!("Lecture : {e}", "Read error: {e}"))
}

/// Exporte un recueil ou une Bible installés (nom de fichier du dossier) au
/// format Verso, au chemin `dest` choisi par l'utilisateur.
pub fn export_content(app: &AppHandle, kind: &str, filename: &str, dest: &str) -> Result<(), String> {
    let (sub, _) = content_kind(kind).ok_or_else(|| msg!("Type de contenu invalide", "Invalid content type"))?;
    export_content_in(&content_dir(app, sub), kind, filename, dest)
}

fn export_content_in(dir: &Path, kind: &str, filename: &str, dest: &str) -> Result<(), String> {
    let out = match kind {
        "songbooks" => {
            let name = sanitize_filename(filename)
                .filter(|name| name.to_lowercase().ends_with(".json"))
                .ok_or_else(|| msg!("Nom de fichier invalide", "Invalid file name"))?;
            let bytes = fs::read(dir.join(name)).map_err(|e| msg!("Lecture : {e}", "Read error: {e}"))?;
            songbook_export_bytes(&bytes)?
        }
        "bibles" => bible_export_bytes(&read_exportable_bible(dir, filename)?)?,
        _ => return Err(msg!("Type de contenu invalide", "Invalid content type")),
    };
    fs::write(dest, out).map_err(|e| msg!("Écriture : {e}", "Write error: {e}"))
}

/// Vérifie qu'un fichier officiel téléchargé est un recueil ou une Bible
/// lisible, non vide, et porte le code attendu d'après son nom. Une Bible sous
/// licence doit se déchiffrer avec la clé de ce build.
pub fn check_official_file(filename: &str, bytes: &[u8]) -> Result<(), String> {
    let invalid = |e: serde_json::Error| format!("Fichier illisible : {e}");
    let (expected, filled) = if filename.starts_with("songbook-") {
        let book: Songbook = serde_json::from_slice(bytes).map_err(invalid)?;
        let code = book_code(&book).unwrap_or_default();
        (format!("songbook-{}.json", book_slug(&code)), !book.songs.is_empty())
    } else if crate::licensed::is_licensed_file(filename) {
        let bible = crate::licensed::decode(filename, bytes)?;
        (crate::licensed::file_name(&bible.bible_code), !bible.books.is_empty())
    } else {
        let bible: Bible = serde_json::from_slice(bytes).map_err(invalid)?;
        (format!("bible-{}.json", bible_slug(&bible.bible_code)), !bible.books.is_empty())
    };
    if expected != filename {
        return Err("Le code du fichier n'est pas celui attendu".into());
    }
    if !filled {
        return Err("Fichier vide".into());
    }
    Ok(())
}

/// Dossier cible d'un type de contenu (créé au besoin).
fn content_dir(app: &AppHandle, kind: &str) -> PathBuf {
    let dir = data_dir(app).join(kind);
    let _ = fs::create_dir_all(&dir);
    dir
}

/// Vide les caches mémoire impactés par un changement de contenu, pour que les
/// listes reflètent l'ajout/suppression au prochain accès.
pub fn invalidate_caches(state: &AppState, kind: &str) {
    match kind {
        "songbooks" => *state.songs.lock().unwrap() = None,
        "bibles" => state.bibles.lock().unwrap().clear(),
        _ => {}
    }
}

/// Description d'un contenu listé dans la modale.
#[derive(Debug, Clone, Serialize)]
pub struct ContentEntry {
    /// Nom de fichier (identifiant pour la suppression).
    pub filename: String,
    /// Libellé affiché (recueil : nom lisible ; bible : traduction ; sinon le nom).
    pub label: String,
    /// Recueil ou Bible : code, prérempli dans la boîte « Modifier » (et, pour un
    /// recueil, préfixe du nom de fichier proposé à l'export).
    #[serde(skip_serializing_if = "Option::is_none")]
    pub code: Option<String>,
    /// Recueil : date d'ajout (RFC 3339), affichée sous le nom.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub added_at: Option<String>,
    /// Contenu fourni avec Verso : ni suppression ni remplacement.
    pub official: bool,
    /// Contenu officiel : date d'installation de sa version actuelle sur ce
    /// poste (RFC 3339), affichée sous le nom.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub installed_at: Option<String>,
    /// Faux si l'utilisateur a masqué ce contenu officiel.
    pub visible: bool,
}

/// Liste les contenus d'un type donné pour la modale (triés par libellé).
pub fn list_content(app: &AppHandle, kind: &str) -> Result<Vec<ContentEntry>, String> {
    let (sub, exts) = content_kind(kind).ok_or_else(|| msg!("Type de contenu invalide", "Invalid content type"))?;
    let hidden = crate::library::hidden_files(app);
    Ok(list_content_in(&content_dir(app, sub), kind, exts, &hidden, |path| {
        crate::library::installed_at(app, path)
    }))
}

fn list_content_in(
    dir: &Path,
    kind: &str,
    exts: &[&str],
    hidden: &BTreeSet<String>,
    installed_at: impl Fn(&Path) -> Option<String>,
) -> Vec<ContentEntry> {
    let mut out: Vec<ContentEntry> = Vec::new();
    if let Ok(rd) = fs::read_dir(dir) {
        for entry in rd.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if is_hidden(&name) {
                continue;
            }
            let lower = name.to_lowercase();
            if !exts.iter().any(|e| lower.ends_with(e)) {
                continue;
            }
            let official = matches!(kind, "songbooks" | "bibles") && crate::library::is_official(&name);
            let visible = !(official && hidden.contains(&name));
            let installed_at = if official { installed_at(&entry.path()) } else { None };
            if kind == "songbooks" {
                let path = entry.path();
                let book = fs::read(&path).ok().and_then(|b| parse_songbook(&b).ok());
                let code = book.as_ref().and_then(book_code);
                let label = book
                    .as_ref()
                    .and_then(|b| b.songbook_name.clone())
                    .filter(|s| !s.is_empty())
                    .or_else(|| code.clone())
                    .unwrap_or_else(|| name.clone());
                let added_at = match book.as_ref().and_then(|b| b.songbook_added_at.clone()) {
                    // Pas de date d'ajout dans un recueil officiel : son fichier
                    // doit rester identique à celui de l'éditeur.
                    _ if official => None,
                    Some(at) => Some(at),
                    None if book.is_some() => backfill_added_at(&path),
                    None => None,
                };
                out.push(ContentEntry { filename: name, label, code, added_at, official, installed_at, visible });
                continue;
            }
            let (label, code) = match kind {
                "bibles" => match bible_content_name(&entry.path()) {
                    Some(bible) => (bible.name, Some(bible.code)),
                    // Fournie avec Verso mais illisible (autre clé, fichier abîmé) :
                    // l'utilisateur n'en ferait rien.
                    None if official => continue,
                    None => (name.strip_suffix(".json").unwrap_or(&name).to_string(), None),
                },
                _ => (name.clone(), None),
            };
            out.push(ContentEntry { filename: name, label, code, added_at: None, official, installed_at, visible });
        }
    }
    out.sort_by(|a, b| a.label.to_lowercase().cmp(&b.label.to_lowercase()));
    out
}

/// Code d'un recueil lu : celui du wrapper, sinon celui du premier chant.
fn book_code(book: &Songbook) -> Option<String> {
    book.songbook_code
        .clone()
        .or_else(|| book.songs.first().and_then(|s| s.songbook_code.clone()))
        .filter(|s| !s.is_empty())
}

/// Horodatage RFC 3339 en UTC, à la seconde (`2026-11-26T14:20:00Z`).
pub fn utc_stamp(t: std::time::SystemTime) -> String {
    chrono::DateTime::<chrono::Utc>::from(t).to_rfc3339_opts(chrono::SecondsFormat::Secs, true)
}

/// Recueil antérieur au champ `songbook_added_at` : on y inscrit une fois la
/// date actuelle du fichier (création, sinon modification), pour qu'elle ne
/// change plus aux enregistrements suivants. Le reste du JSON est conservé tel
/// quel ; un ancien recueil en tableau nu passe au format wrapper.
fn backfill_added_at(path: &Path) -> Option<String> {
    let meta = fs::metadata(path).ok()?;
    let stamp = utc_stamp(meta.created().or_else(|_| meta.modified()).ok()?);
    let bytes = fs::read(path).ok()?;
    let mut value: serde_json::Value = serde_json::from_slice(&bytes).ok()?;
    if value.is_array() {
        value = serde_json::json!({ "songs": value });
    }
    value
        .as_object_mut()?
        .insert("songbook_added_at".into(), stamp.clone().into());
    if let Ok(json) = serde_json::to_vec(&value) {
        let _ = write_atomic(path, &json);
    }
    Some(stamp)
}

/// Nom lisible d'un recueil : `songbook_name` du wrapper si présent, sinon le
/// code `songbook_code`.
fn songbook_label(path: &Path) -> Option<String> {
    let bytes = fs::read(path).ok()?;
    let book = parse_songbook(&bytes).ok()?;
    book.songbook_name
        .or_else(|| book.songbook_code.clone())
        .or_else(|| book.songs.first().and_then(|s| s.songbook_code.clone()))
        .filter(|s| !s.is_empty())
}

/// Code interne d'une bible (`bible_code` du fichier).
fn bible_code(path: &Path) -> Option<String> {
    let bible = read_bible_file(path).ok()?;
    Some(bible.bible_code).filter(|s| !s.is_empty())
}

/// Liste tous les fichiers bibliques d'un dossier. Priorité entre deux Bibles de
/// même code, réglée ici et nulle part ailleurs : celle fournie avec Verso
/// d'abord, puis l'ordre des noms. Le fichier de l'utilisateur reste en place et
/// dans les Réglages. Le nom d'un JSON n'est pas une contrainte : les fichiers
/// historiques `DRB.json`/`LSG.json` et ceux déposés directement par
/// l'utilisateur doivent être utilisables au même titre que les noms canoniques
/// `bible-*.json`.
fn bible_files(dir: &Path) -> Vec<PathBuf> {
    let mut files: Vec<PathBuf> = fs::read_dir(dir)
        .map(|it| {
            it.flatten()
                .map(|entry| entry.path())
                .filter(|path| {
                    let name = path_name(path).to_lowercase();
                    !is_hidden(&name) && BIBLE_EXTS.iter().any(|ext| name.ends_with(ext))
                })
                .collect()
        })
        .unwrap_or_default();
    files.sort_by_key(|path| (!crate::library::is_official(path_name(path)), path.clone()));
    files
}

/// Fichier de la Bible de code `code`. Les noms canoniques sont essayés d'abord,
/// pour ne pas lire toutes les Bibles.
fn find_bible_path(dir: &Path, code: &str) -> Option<PathBuf> {
    let canonical = format!("bible-{}", bible_slug(code));
    let mut files = bible_files(dir);
    files.sort_by_key(|path| !path.file_stem().is_some_and(|stem| stem.eq_ignore_ascii_case(&canonical)));
    files.into_iter().find(|path| bible_code(path).as_deref() == Some(code))
}

/// Bible qui a déjà pris ce code, autre que `current`. Deux codes qui donnent le
/// même nom de fichier (`BDS`, `bds`, `B.D.S`) n'en font qu'un.
fn bible_with_code(dir: &Path, code: &str, current: Option<&Path>) -> Option<PathBuf> {
    bible_files(dir)
        .into_iter()
        .filter(|path| Some(path.as_path()) != current)
        .find(|path| bible_code(path).is_some_and(|c| bible_slug(&c) == bible_slug(code)))
}

/// Code interne d'un recueil (`songbook_code` du wrapper, ou du premier chant).
fn songbook_code(path: &Path) -> Option<String> {
    let bytes = fs::read(path).ok()?;
    let book = parse_songbook(&bytes).ok()?;
    book.songbook_code
        .or_else(|| book.songs.first().and_then(|s| s.songbook_code.clone()))
        .filter(|s| !s.is_empty())
}

/// Code et nom lisible d'un contenu, pour la résolution côté front (filtres,
/// en-têtes, boutons). `name` retombe sur `code` si aucun nom lisible.
#[derive(Debug, Clone, Serialize)]
pub struct ContentName {
    pub code: String,
    pub name: String,
}

/// Code et nom d'une bible lus en une seule passe. Les fichiers bibliques sont
/// volumineux : les désérialiser séparément pour chaque champ doublait le coût
/// de `list_bibles_named` au démarrage.
fn bible_content_name(path: &Path) -> Option<ContentName> {
    let bible = read_bible_file(path).ok()?;
    let code = bible.bible_code;
    if code.is_empty() {
        return None;
    }
    let name = bible
        .bible_name
        .filter(|name| !name.is_empty())
        .unwrap_or_else(|| code.clone());
    Some(ContentName { code, name })
}

/// Code et nom d'un recueil, `None` s'il est illisible ou sans code.
fn songbook_content_name(path: &Path) -> Option<ContentName> {
    let code = songbook_code(path)?;
    let name = songbook_label(path).unwrap_or_else(|| code.clone());
    Some(ContentName { code, name })
}

/// Recueils présents : `{ code, nom lisible }`, triés par nom.
pub fn list_songbooks(app: &AppHandle) -> Vec<ContentName> {
    let dir = songbooks_dir(app);
    let mut out: Vec<ContentName> = songbook_files(&dir)
        .into_iter()
        .filter_map(|p| songbook_content_name(&p))
        .collect();
    out.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    out
}

/// Traductions de Bible à proposer : `{ code, nom lisible }`, triées par nom,
/// sans celles que l'utilisateur a masquées. Le code provient du champ
/// `bible_code` du fichier, le nom lisible de `bible_name`.
pub fn list_bibles_named(app: &AppHandle) -> Vec<ContentName> {
    let dir = bibles_dir(app);
    let mut out = bible_files_named(&dir);

    // Un fichier incomplet ou corrompu ne doit pas laisser l'onglet Bible vide.
    // Si aucune traduction n'est réellement lisible, restaure les fichiers
    // embarqués connus.
    if out.is_empty() {
        copy_seed_files(app, BIBLE_SEED_FILES);
        out = bible_files_named(&dir);
    }

    // Masquage par code : un ancien fichier du même code (`LSG.json`) ne doit
    // pas faire réapparaître la traduction masquée.
    let hidden = crate::library::hidden_files(app);
    out.retain(|b| !is_code_hidden(&b.code, &hidden));
    out.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    out
}

fn is_code_hidden(code: &str, hidden: &BTreeSet<String>) -> bool {
    let canonical = format!("bible-{}", bible_slug(code));
    BIBLE_EXTS.iter().any(|ext| hidden.contains(&format!("{canonical}{ext}")))
}

fn bible_files_named(dir: &Path) -> Vec<ContentName> {
    let mut out = Vec::new();
    for path in bible_files(dir) {
        let Some(bible) = bible_content_name(&path) else {
            continue;
        };
        if !out.iter().any(|entry: &ContentName| entry.code == bible.code) {
            out.push(bible);
        }
    }
    out
}

/// Importe un fichier (chemin source absolu) dans le sous-dossier du type donné.
/// L'extension doit correspondre au type. Le nom de fichier est assaini ; pour
/// les recueils et les Bibles (format Verso `.vsongs` / `.vbible`, ou `.json`
/// historique), on vérifie l'en-tête éventuel, puis on installe un fichier
/// `.json` sans en-tête au nom canonique `songbook-<slug>.json` ou
/// `bible-<slug>.json` d'après le contenu du fichier. Si ce fichier existe déjà
/// et que `replace` est faux, rien n'est écrit : le contenu en place est renvoyé
/// pour que l'interface demande confirmation. Les PDF et images ignorent
/// `replace`.
pub fn import_content(
    app: &AppHandle,
    state: &AppState,
    kind: &str,
    source: &str,
    replace: bool,
) -> Result<Option<ContentName>, String> {
    let (sub, _) = content_kind(kind).ok_or_else(|| msg!("Type de contenu invalide", "Invalid content type"))?;
    let exts = import_exts(kind).ok_or_else(|| msg!("Type de contenu invalide", "Invalid content type"))?;
    let src = Path::new(source);
    let orig = src
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| msg!("Chemin source invalide", "Invalid source path"))?;
    let lower = orig.to_lowercase();
    if !exts.iter().any(|e| lower.ends_with(e)) {
        return Err(msg!("Extension de fichier non autorisée", "File extension not allowed"));
    }

    match kind {
        "songbooks" => {
            let bytes = fs::read(src).map_err(|e| msg!("Lecture : {e}", "Read error: {e}"))?;
            check_format(&bytes, SONGBOOK_FORMAT)?;
            // Nom canonique d'après le recueil contenu dans le fichier (cohérent
            // avec `write_songbook` et les fichiers fournis).
            let book: Songbook =
                serde_json::from_slice(&bytes).map_err(|e| msg!("Recueil invalide : {e}", "Invalid songbook: {e}"))?;
            let code = book
                .songbook_code
                .as_deref()
                .or_else(|| book.songs.first().and_then(|s| s.songbook_code.as_deref()))
                .filter(|s| !s.is_empty())
                .unwrap_or("sans-recueil");
            let fname = format!("songbook-{}.json", book_slug(code));
            crate::library::check_writable(app, &fname)?;
            let dest = content_dir(app, sub).join(fname);
            // Copie avec la date d'ajout à Verso, sans l'en-tête du format ; le
            // reste du JSON est conservé tel quel (le parse a validé la structure).
            let mut value: serde_json::Value =
                serde_json::from_slice(&bytes).map_err(|e| msg!("Recueil invalide : {e}", "Invalid songbook: {e}"))?;
            if let Some(obj) = value.as_object_mut() {
                obj.remove("format");
                obj.remove("format_version");
                obj.insert(
                    "songbook_added_at".into(),
                    utc_stamp(std::time::SystemTime::now()).into(),
                );
            }
            let json = serde_json::to_vec(&value).map_err(|e| msg!("Sérialisation : {e}", "Serialization error: {e}"))?;
            if let Some(existing) = write_unless_taken(&dest, &json, replace, code, songbook_content_name)? {
                return Ok(Some(existing));
            }
        }
        "bibles" => {
            let bytes = fs::read(src).map_err(|e| msg!("Lecture : {e}", "Read error: {e}"))?;
            if let Some(existing) = import_bible_into(&content_dir(app, sub), &bytes, replace)? {
                return Ok(Some(existing));
            }
        }
        _ => {
            let name = sanitize_filename(orig).ok_or_else(|| msg!("Nom de fichier invalide", "Invalid file name"))?;
            fs::copy(src, content_dir(app, sub).join(&name)).map_err(|e| msg!("Copie : {e}", "Copy error: {e}"))?;
        }
    }
    invalidate_caches(state, kind);
    Ok(None)
}

/// Installe la Bible au format Verso `bytes` dans `dir` (voir `import_content`).
/// Un code déjà pris désigne la Bible à remplacer, si l'utilisateur en a le droit.
fn import_bible_into(dir: &Path, bytes: &[u8], replace: bool) -> Result<Option<ContentName>, String> {
    check_format(bytes, BIBLE_FORMAT)?;
    // Nom canonique d'après le code de Bible contenu dans le fichier ; le parse
    // valide aussi la structure (évite une traduction illisible). La Bible est
    // réécrite d'après sa structure, ce qui retire l'en-tête.
    let bible: Bible =
        serde_json::from_slice(bytes).map_err(|e| msg!("Bible invalide : {e}", "Invalid Bible: {e}"))?;
    let dest = bible_with_code(dir, &bible.bible_code, None)
        .unwrap_or_else(|| dir.join(format!("bible-{}.json", bible_slug(&bible.bible_code))));
    check_personal(path_name(&dest))?;
    let json = serde_json::to_vec(&bible).map_err(|e| msg!("Sérialisation : {e}", "Serialization error: {e}"))?;
    write_unless_taken(&dest, &json, replace, &bible.bible_code, bible_content_name)
}

/// Écrit `json` dans `dest`, sauf si le fichier existe et que `replace` est
/// faux : renvoie alors le code et le nom du contenu en place, lus par
/// `read_name` (à défaut, `code`, celui du fichier importé).
fn write_unless_taken(
    dest: &Path,
    json: &[u8],
    replace: bool,
    code: &str,
    read_name: fn(&Path) -> Option<ContentName>,
) -> Result<Option<ContentName>, String> {
    if !replace && dest.exists() {
        return Ok(Some(read_name(dest).unwrap_or_else(|| ContentName {
            code: code.to_string(),
            name: code.to_string(),
        })));
    }
    write_atomic(dest, json)?;
    Ok(None)
}

// ─── Zefania XML ────────────────────────────────────────────────────────────

/// Règle commune aux codes de recueil et de Bible : au moins une lettre ou un
/// chiffre ASCII, pour que le nom de fichier `<type>-<slug>.json` ait un sens.
pub fn is_valid_code(code: &str) -> bool {
    code.trim().chars().any(|c| c.is_ascii_alphanumeric())
}

/// Bible lisible trouvée dans un fichier Zefania, proposée à l'utilisateur
/// avant l'import.
#[derive(Debug, Clone, Serialize)]
pub struct ZefaniaCandidate {
    /// Nom de fichier affiché dans la boîte d'import.
    pub label: String,
    /// Nom proposé (`<title>`, sinon `biblename`), vide à défaut.
    pub name: String,
    /// Code proposé : `<identifier>` s'il respecte la règle des codes, sinon vide.
    pub code: String,
}

/// Lit un fichier Zefania `.xml` (une Bible par fichier), avec son nom affiché.
/// La lecture s'arrête à `MAX_XML_BYTES` : `zefania::parse_full` refuse alors
/// le fichier comme trop gros.
fn read_zefania_xml(source: &str) -> Result<(String, Vec<u8>), String> {
    use std::io::Read;
    let path = Path::new(source);
    let label = path.file_name().and_then(|n| n.to_str()).unwrap_or(source).to_string();
    if !label.to_lowercase().ends_with(".xml") {
        return Err(msg!("Extension de fichier non autorisée", "File extension not allowed"));
    }
    let mut bytes = Vec::new();
    fs::File::open(path)
        .and_then(|f| f.take(crate::zefania::MAX_XML_BYTES).read_to_end(&mut bytes))
        .map_err(|e| msg!("Lecture de {label} : {e}", "Cannot read {label}: {e}"))?;
    Ok((label, bytes))
}

/// Nom et code proposés pour la Bible Zefania du fichier `.xml` `source`.
pub fn zefania_candidate(source: &str) -> Result<ZefaniaCandidate, String> {
    let (label, bytes) = read_zefania_xml(source)?;
    let (bible, identifier) = crate::zefania::parse_full(&bytes, &label)?;
    Ok(ZefaniaCandidate {
        label,
        name: bible.bible_name.unwrap_or_default(),
        code: identifier.filter(|c| is_valid_code(c)).unwrap_or_default(),
    })
}

/// Importe la Bible Zefania du fichier `source` sous le nom et le code choisis.
/// Refuse un code ou un nom déjà utilisés par une Bible : l'import ne remplace
/// jamais une traduction existante.
pub fn import_zefania(
    app: &AppHandle,
    state: &AppState,
    source: &str,
    name: &str,
    code: &str,
) -> Result<(), String> {
    import_zefania_into(&bibles_dir(app), source, name, code)?;
    invalidate_caches(state, "bibles");
    Ok(())
}

fn import_zefania_into(dir: &Path, source: &str, name: &str, code: &str) -> Result<(), String> {
    let name = name.trim();
    let code = code.trim();
    if name.is_empty() || code.is_empty() {
        return Err(msg!("Nom et code de la Bible requis.", "The Bible needs a name and a code."));
    }
    if !is_valid_code(code) {
        return Err(msg!("Le code doit contenir au moins une lettre ou un chiffre sans accent.", "The code must contain at least one unaccented letter or digit."));
    }
    if bible_with_code(dir, code, None).is_some() {
        return Err(msg!("Une Bible porte déjà le code {code}.", "A Bible already uses the code {code}."));
    }
    if bible_files_named(dir).iter().any(|b| b.name.to_lowercase() == name.to_lowercase()) {
        return Err(msg!("Une Bible porte déjà le nom « {name} ».", "A Bible is already named “{name}”."));
    }
    let path = dir.join(format!("bible-{}.json", bible_slug(code)));
    check_personal(path_name(&path))?;
    if path.exists() {
        return Err(msg!("Le fichier {} existe déjà.", "The file {} already exists.", path.display()));
    }
    let (label, bytes) = read_zefania_xml(source)?;
    let (mut bible, _) = crate::zefania::parse_full(&bytes, &label)?;
    bible.bible_code = code.to_string();
    bible.bible_name = Some(name.to_string());
    let json = serde_json::to_vec(&bible).map_err(|e| msg!("Sérialisation : {e}", "Serialization error: {e}"))?;
    write_atomic(&path, &json)
}

// ─── OpenLyrics ─────────────────────────────────────────────────────────────

/// Résultat d'un import OpenLyrics : chants écrits et fichiers ignorés.
#[derive(Debug, Clone, Serialize)]
pub struct OpenLyricsImport {
    pub imported: usize,
    pub ignored: usize,
}

/// Importe des fichiers OpenLyrics (`.xml`, ou `.zip` qui les réunit) dans un
/// NOUVEAU recueil `name`/`code`. Refuse un nom, un code ou un fichier de
/// recueil déjà existants : l'import n'ajoute jamais à un recueil existant.
/// Rien n'est écrit si aucun chant n'est lisible (`imported` = 0).
pub fn import_openlyrics(
    app: &AppHandle,
    state: &AppState,
    sources: &[String],
    name: &str,
    code: &str,
) -> Result<OpenLyricsImport, String> {
    let name = name.trim();
    let code = code.trim();
    if name.is_empty() || code.is_empty() {
        return Err(msg!("Nom et code du recueil requis.", "The songbook needs a name and a code."));
    }
    if !is_valid_code(code) {
        return Err(msg!("Le code doit contenir au moins une lettre ou un chiffre sans accent.", "The code must contain at least one unaccented letter or digit."));
    }
    for book in list_songbooks(app) {
        if book.code.eq_ignore_ascii_case(code) {
            return Err(msg!("Un recueil porte déjà le code {code}.", "A songbook already uses the code {code}."));
        }
        if book.name.to_lowercase() == name.to_lowercase() {
            return Err(msg!("Un recueil porte déjà le nom « {name} ».", "A songbook is already named “{name}”."));
        }
    }
    let fname = format!("songbook-{}.json", book_slug(code));
    crate::library::check_writable(app, &fname)?;
    let path = songbooks_dir(app).join(fname);
    if path.exists() {
        return Err(msg!("Le fichier {} existe déjà.", "The file {} already exists.", path.display()));
    }

    let docs = crate::openlyrics::read_sources(sources)?;
    let converted = crate::openlyrics::convert(docs, name, code);
    let imported = converted.songs.len();
    if imported > 0 {
        let book = Songbook {
            songbook_code: Some(code.to_string()),
            songbook_name: Some(name.to_string()),
            songbook_added_at: Some(utc_stamp(std::time::SystemTime::now())),
            songs: converted.songs,
        };
        let json = serde_json::to_vec(&book).map_err(|e| msg!("Sérialisation : {e}", "Serialization error: {e}"))?;
        write_atomic(&path, &json)?;
        invalidate_caches(state, "songbooks");
    }
    Ok(OpenLyricsImport { imported, ignored: converted.ignored })
}

/// Exporte un recueil (nom de fichier du dossier `songbooks/`) en archive
/// `.zip` d'un fichier OpenLyrics par chant, au chemin `dest` choisi par
/// l'utilisateur. Renvoie le nombre de chants exportés.
pub fn export_openlyrics(app: &AppHandle, filename: &str, dest: &str) -> Result<usize, String> {
    let fname = sanitize_filename(filename).ok_or_else(|| msg!("Nom de fichier invalide", "Invalid file name"))?;
    if !fname.starts_with("songbook-") || !fname.ends_with(".json") {
        return Err(msg!("Ce n'est pas un recueil.", "This is not a songbook."));
    }
    let bytes = fs::read(songbooks_dir(app).join(&fname)).map_err(|e| msg!("Lecture : {e}", "Read error: {e}"))?;
    let mut book = parse_songbook(&bytes).map_err(|e| msg!("Recueil invalide : {e}", "Invalid songbook: {e}"))?;
    let name = book
        .songbook_name
        .clone()
        .filter(|s| !s.is_empty())
        .or_else(|| book_code(&book))
        .unwrap_or_default();
    for s in &mut book.songs {
        for v in &mut s.verses {
            v.vtype = canonical_vtype(&v.vtype).to_string();
        }
    }
    let generator = format!("Verso {}", app.package_info().version);
    let modified = chrono::Local::now().to_rfc3339_opts(chrono::SecondsFormat::Secs, false);
    let zip = crate::openlyrics::songbook_zip(&book.songs, &name, &generator, &modified)?;
    fs::write(dest, zip).map_err(|e| msg!("Écriture : {e}", "Write error: {e}"))?;
    Ok(book.songs.len())
}

/// Exporte une Bible en un fichier Zefania XML (`.xml`).
pub fn export_zefania(app: &AppHandle, filename: &str, dest: &str) -> Result<(), String> {
    export_zefania_in(&bibles_dir(app), filename, dest)
}

fn export_zefania_in(dir: &Path, filename: &str, dest: &str) -> Result<(), String> {
    let bytes = read_exportable_bible(dir, filename)?;
    let bible: Bible = serde_json::from_slice(&bytes).map_err(|e| msg!("Bible invalide : {e}", "Invalid Bible: {e}"))?;
    fs::write(dest, crate::zefania::to_xml(&bible)).map_err(|e| msg!("Écriture : {e}", "Write error: {e}"))
}

/// Change le nom et le code d'un recueil ou d'une Bible de l'utilisateur. Le
/// fichier suit le code (`<type>-<slug>.json`). Refusé pour un contenu officiel,
/// y compris sur un poste synchronisé : son code identifie son fichier. Renvoie
/// le nom du fichier après modification.
pub fn rename_content(
    app: &AppHandle,
    state: &AppState,
    kind: &str,
    filename: &str,
    name: &str,
    code: &str,
) -> Result<String, String> {
    if !matches!(kind, "songbooks" | "bibles") {
        return Err(msg!("Type de contenu invalide", "Invalid content type"));
    }
    let file = sanitize_filename(filename).ok_or_else(|| msg!("Nom de fichier invalide", "Invalid file name"))?;
    check_personal(&file)?;
    let renamed = rename_content_in(&content_dir(app, kind), kind, &file, name, code)?;
    invalidate_caches(state, kind);
    Ok(renamed)
}

fn rename_content_in(dir: &Path, kind: &str, file: &str, name: &str, code: &str) -> Result<String, String> {
    let songbooks = kind == "songbooks";
    let name = name.trim();
    let code = code.trim();
    if name.is_empty() || code.is_empty() {
        return Err(if songbooks {
            msg!("Nom et code du recueil requis.", "The songbook needs a name and a code.")
        } else {
            msg!("Nom et code de la Bible requis.", "The Bible needs a name and a code.")
        });
    }
    if !is_valid_code(code) {
        return Err(msg!("Le code doit contenir au moins une lettre ou un chiffre sans accent.", "The code must contain at least one unaccented letter or digit."));
    }

    let path = dir.join(file);
    let bytes = fs::read(&path).map_err(|e| msg!("Lecture : {e}", "Read error: {e}"))?;
    let serialize_error = |e| msg!("Sérialisation : {e}", "Serialization error: {e}");
    let (old_name, old_code, json) = if songbooks {
        let mut book = parse_songbook(&bytes).map_err(|e| msg!("Recueil invalide : {e}", "Invalid songbook: {e}"))?;
        let old_code = book_code(&book).unwrap_or_default();
        let old_name = book.songbook_name.replace(name.to_string()).unwrap_or_default();
        book.songbook_code = Some(code.to_string());
        // Les chants qui répètent le code du recueil le suivent.
        for song in &mut book.songs {
            if song.songbook_code.as_deref() == Some(old_code.as_str()) {
                song.songbook_code = Some(code.to_string());
            }
        }
        (old_name, old_code, serde_json::to_vec(&book).map_err(serialize_error)?)
    } else {
        let mut bible: Bible =
            serde_json::from_slice(&bytes).map_err(|e| msg!("Bible invalide : {e}", "Invalid Bible: {e}"))?;
        let old_name = bible.bible_name.replace(name.to_string()).unwrap_or_default();
        let old_code = std::mem::replace(&mut bible.bible_code, code.to_string());
        (old_name, old_code, serde_json::to_vec(&bible).map_err(serialize_error)?)
    };

    // Seul ce qui change est comparé aux autres contenus : deux recueils de même
    // nom, ajoutés depuis des fichiers Verso, restent modifiables.
    let others: Vec<ContentName> = if songbooks {
        songbook_files(dir).iter().filter(|p| **p != path).filter_map(|p| songbook_content_name(p)).collect()
    } else {
        bible_files(dir).iter().filter(|p| **p != path).filter_map(|p| bible_content_name(p)).collect()
    };
    let taken = if songbooks {
        others.iter().any(|c| c.code.eq_ignore_ascii_case(code))
    } else {
        bible_with_code(dir, code, Some(&path)).is_some()
    };
    if code != old_code && taken {
        return Err(if songbooks {
            msg!("Un recueil porte déjà le code {code}.", "A songbook already uses the code {code}.")
        } else {
            msg!("Une Bible porte déjà le code {code}.", "A Bible already uses the code {code}.")
        });
    }
    if name != old_name && others.iter().any(|c| c.name.to_lowercase() == name.to_lowercase()) {
        return Err(if songbooks {
            msg!("Un recueil porte déjà le nom « {name} ».", "A songbook is already named “{name}”.")
        } else {
            msg!("Une Bible porte déjà le nom « {name} ».", "A Bible is already named “{name}”.")
        });
    }

    let target = if songbooks {
        format!("songbook-{}.json", book_slug(code))
    } else {
        format!("bible-{}.json", bible_slug(code))
    };
    // Casse ignorée, comme sur les systèmes de fichiers de macOS et de Windows.
    if code == old_code || target.eq_ignore_ascii_case(file) {
        write_atomic(&path, &json)?;
        return Ok(file.to_string());
    }
    check_personal(&target)?;
    let dest = dir.join(&target);
    if dest.exists() {
        return Err(msg!("Le fichier {} existe déjà.", "The file {} already exists.", dest.display()));
    }
    write_atomic(&dest, &json)?;
    if let Err(e) = fs::remove_file(&path) {
        // L'ancien fichier reste en place : on retire le nouveau, pour ne pas
        // laisser le contenu en double.
        let _ = fs::remove_file(&dest);
        return Err(msg!("Renommage : {e}", "Rename error: {e}"));
    }
    Ok(target)
}

/// Supprime un contenu de son sous-dossier (nom de fichier assaini).
pub fn delete_content(
    app: &AppHandle,
    state: &AppState,
    kind: &str,
    filename: &str,
) -> Result<(), String> {
    let (sub, _) = content_kind(kind).ok_or_else(|| msg!("Type de contenu invalide", "Invalid content type"))?;
    let name = sanitize_filename(filename).ok_or_else(|| msg!("Nom de fichier invalide", "Invalid file name"))?;
    if matches!(kind, "songbooks" | "bibles") {
        check_personal(&name)?;
    }
    let path = content_dir(app, sub).join(&name);
    if !path.exists() {
        return Err(msg!("Fichier introuvable", "File not found"));
    }
    // Soft delete : on archive le fichier en .bak plutôt que de le supprimer,
    // pour pouvoir le restaurer en cas d'erreur.
    let mut backup = path.clone();
    let backup_name = format!(
        "{}.bak",
        path.file_name().and_then(|n| n.to_str()).unwrap_or(&name)
    );
    backup.set_file_name(&backup_name);
    fs::rename(&path, &backup).map_err(|e| msg!("Suppression : {e}", "Delete error: {e}"))?;
    invalidate_caches(state, kind);
    Ok(())
}

// ─── État de projection ─────────────────────────────────────────────────────

pub fn read_projection_state(app: &AppHandle, state: &AppState) -> serde_json::Value {
    if let Some(current) = state.projection.lock().unwrap().as_ref() {
        return current.clone();
    }
    let path = projection_state_path(app);
    fs::read(&path)
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .unwrap_or(serde_json::Value::Null)
}

/// Garde l'état en mémoire et sur le disque. Le texte d'une Bible sous licence ne
/// va jamais sur le disque : l'écran est alors vide au lancement suivant.
pub fn write_projection_state(app: &AppHandle, state: &AppState, payload: &serde_json::Value) -> Result<(), String> {
    *state.projection.lock().unwrap() = Some(payload.clone());
    save_projection_state(&projection_state_path(app), &bibles_dir(app), payload)
}

fn save_projection_state(path: &Path, bibles_dir: &Path, payload: &serde_json::Value) -> Result<(), String> {
    let blank = serde_json::json!({ "type": "blank" });
    let saved = if shows_licensed_bible(bibles_dir, payload) { &blank } else { payload };
    let json = serde_json::to_vec(saved).map_err(|e| format!("Sérialisation état : {e}"))?;
    write_atomic(path, &json)
}

/// Vrai si l'état contient un verset d'une Bible sous licence, à l'écran ou masqué
/// par l'opérateur (`previous`). La présence du fichier chiffré suffit : le
/// déchiffrer à chaque verset ralentirait la projection.
fn shows_licensed_bible(bibles_dir: &Path, payload: &serde_json::Value) -> bool {
    [payload, &payload["previous"]].into_iter().any(|shown| {
        shown["bibleCode"]
            .as_str()
            .is_some_and(|code| bibles_dir.join(crate::licensed::file_name(code)).exists())
    })
}

// ─── Réglages ───────────────────────────────────────────────────────────────

type Settings = serde_json::Map<String, serde_json::Value>;

/// Réglages que l'interface peut enregistrer dans `settings.json`.
const SETTING_KEYS: &[&str] = &[
    "projection_screen",
    "default_bible",
    "language",
    "projection_align",
    "projection_valign",
    "projection_font",
    "operator_theme",
    "projection_theme",
];

fn settings_path(app: &AppHandle) -> PathBuf {
    data_dir(app).join("settings.json")
}

/// Fichier absent ou illisible comme JSON : réglages vides, que l'interface
/// complète avec sa copie locale. Une erreur de lecture est remontée, pour ne
/// pas remplacer un fichier valide mais momentanément inaccessible.
fn read_settings_file(path: &Path) -> Result<Settings, String> {
    match fs::read(path) {
        Ok(bytes) => Ok(serde_json::from_slice(&bytes).unwrap_or_default()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Settings::new()),
        Err(e) => Err(msg!("Lecture des réglages : {e}", "Settings read error: {e}")),
    }
}

/// Fusionne `changes` dans le fichier, sans toucher aux autres réglages.
fn merge_settings_file(path: &Path, changes: Settings) -> Result<(), String> {
    if let Some(key) = changes.keys().find(|k| !SETTING_KEYS.contains(&k.as_str())) {
        return Err(msg!("Réglage inconnu : {key}", "Unknown setting: {key}"));
    }
    let mut settings = read_settings_file(path)?;
    settings.extend(changes);
    let json = serde_json::to_vec_pretty(&settings).map_err(|e| e.to_string())?;
    write_atomic(path, &json)
}

pub fn read_settings(app: &AppHandle, state: &AppState) -> Result<Settings, String> {
    let _guard = state.settings.lock().map_err(|e| e.to_string())?;
    read_settings_file(&settings_path(app))
}

pub fn save_settings(app: &AppHandle, state: &AppState, changes: Settings) -> Result<(), String> {
    let _guard = state.settings.lock().map_err(|e| e.to_string())?;
    merge_settings_file(&settings_path(app), changes)
}

// ─── Helpers fichiers ───────────────────────────────────────────────────────

/// Écriture atomique : écrit dans un fichier temporaire puis renomme.
pub fn write_atomic(path: &Path, bytes: &[u8]) -> Result<(), String> {
    let tmp = path.with_extension("tmp");
    fs::write(&tmp, bytes).map_err(|e| msg!("Écriture : {e}", "Write error: {e}"))?;
    fs::rename(&tmp, path).map_err(|e| msg!("Renommage : {e}", "Rename error: {e}"))?;
    Ok(())
}

/// Empêche les noms de fichiers d'échapper le dossier (path traversal).
pub fn sanitize_filename(name: &str) -> Option<String> {
    let base = Path::new(name).file_name()?.to_str()?.to_string();
    if base.is_empty() || base == "." || base == ".." {
        return None;
    }
    Some(base)
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeSet;
    use std::fs;
    use std::path::{Path, PathBuf};
    use std::time::{SystemTime, UNIX_EPOCH};

    use crate::licensed::{test_key, tests as licensed};

    use super::{
        bible_content_name, bible_export_bytes, bible_files_named, check_format, find_bible_path,
        export_content_in, export_zefania_in, import_bible_into, import_zefania_into, merge_settings_file, parse_songbook, read_settings_file, read_songbook_files, rename_content_in,
        songbook_code, songbook_content_name, songbook_export_bytes, write_songbook, write_unless_taken, zefania_candidate, Bible,
        content_kind, bible_with_code, is_code_hidden, list_content_in, check_official_file, invalidate_caches, load_bible_in, save_projection_state, write_atomic, AppState, ContentEntry,
        BIBLE_FORMAT, SONGBOOK_FORMAT,
    };

    fn manifest_path(rel: &str) -> PathBuf {
        PathBuf::from(env!("CARGO_MANIFEST_DIR")).join(rel)
    }

    #[test]
    fn settings_are_merged_and_survive_a_damaged_file() {
        let nonce = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos();
        let dir = std::env::temp_dir().join(format!("verso-settings-{nonce}"));
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("settings.json");
        let change = |v: serde_json::Value| v.as_object().unwrap().clone();

        assert!(read_settings_file(&path).unwrap().is_empty());
        merge_settings_file(&path, change(serde_json::json!({ "default_bible": "LSG" }))).unwrap();
        merge_settings_file(&path, change(serde_json::json!({ "language": "fr" }))).unwrap();
        let settings = read_settings_file(&path).unwrap();
        assert_eq!(settings["default_bible"], "LSG");
        assert_eq!(settings["language"], "fr");

        let layout = serde_json::json!({ "projection_align": "center", "projection_valign": "center" });
        merge_settings_file(&path, change(layout)).unwrap();
        let settings = read_settings_file(&path).unwrap();
        assert_eq!(settings["projection_align"], "center");
        assert_eq!(settings["projection_valign"], "center");
        assert_eq!(settings["language"], "fr");

        assert!(merge_settings_file(&path, change(serde_json::json!({ "autre": 1 }))).is_err());
        assert_eq!(read_settings_file(&path).unwrap(), settings);

        fs::write(&path, b"{ \"language\": ").unwrap();
        assert!(read_settings_file(&path).unwrap().is_empty());
        merge_settings_file(&path, change(serde_json::json!({ "language": "en" }))).unwrap();
        assert_eq!(read_settings_file(&path).unwrap()["language"], "en");

        fs::remove_dir_all(&dir).unwrap();
    }

    /// L'exemple documenté porte l'en-tête du format Verso et s'ajoute tel quel.
    #[test]
    fn examples_carry_the_verso_format_header() {
        let songs = fs::read(manifest_path("../examples/songbook-abc.vsongs")).unwrap();
        let bible = fs::read(manifest_path("../examples/bible-abc.vbible")).unwrap();
        assert!(songs.starts_with(b"{\n  \"format\": \"verso-songbook\",\n  \"format_version\": 1,"));
        assert!(bible.starts_with(b"{\n  \"format\": \"verso-bible\",\n  \"format_version\": 1,"));
        check_format(&songs, SONGBOOK_FORMAT).unwrap();
        check_format(&bible, BIBLE_FORMAT).unwrap();
        parse_songbook(&songs).unwrap();
        serde_json::from_slice::<Bible>(&bible).unwrap();
    }

    #[test]
    fn export_puts_the_header_first_and_round_trips() {
        let installed = br#"{"songbook_code":"ABC","songbook_name":"Mon recueil",
            "songbook_added_at":"2026-03-03T17:47:00Z",
            "songs":[{"title":"Chant","verses":[{"type":"verse","text":"Ligne"}]}]}"#;
        let out = songbook_export_bytes(installed).unwrap();
        let text = String::from_utf8(out.clone()).unwrap();
        assert!(text.starts_with("{\n  \"format\": \"verso-songbook\",\n  \"format_version\": 1,\n  \"songbook_code\": \"ABC\""));
        assert!(!text.contains("songbook_added_at"), "la date d'ajout n'est pas exportée");
        check_format(&out, SONGBOOK_FORMAT).unwrap();
        let book = parse_songbook(&out).unwrap();
        assert_eq!(book.songbook_name.as_deref(), Some("Mon recueil"));
        assert_eq!(book.songs[0].verses[0].text, "Ligne");

        let bible = r#"{"bible_code":"ABC","books":[{"name":"Genèse","chapters":[["Au commencement"]]}]}"#.as_bytes();
        let out = bible_export_bytes(bible).unwrap();
        check_format(&out, BIBLE_FORMAT).unwrap();
        let back: Bible = serde_json::from_slice(&out).unwrap();
        assert_eq!(back.bible_code, "ABC");
        assert_eq!(back.books[0].chapters[0][0], "Au commencement");
    }

    /// Ancien recueil installé (tableau de chants nu) : l'export reprend le
    /// code porté par les chants.
    #[test]
    fn export_of_a_bare_song_array_keeps_its_code() {
        let installed = br#"[{"title":"Chant","songbook_code":"OLD","verses":[]}]"#;
        let out = songbook_export_bytes(installed).unwrap();
        assert_eq!(parse_songbook(&out).unwrap().songbook_code.as_deref(), Some("OLD"));
    }

    #[test]
    fn header_is_optional_but_must_match_when_present() {
        // Ancien `.json` sans en-tête, ou tableau nu : accepté.
        check_format(br#"{"songbook_code":"ABC","songs":[]}"#, SONGBOOK_FORMAT).unwrap();
        check_format(br#"[{"title":"Chant","verses":[]}]"#, SONGBOOK_FORMAT).unwrap();
        // Mauvais type, format inconnu, version plus récente : refusés.
        let bible = br#"{"format":"verso-bible","format_version":1,"bible_code":"ABC","books":[]}"#;
        assert!(check_format(bible, SONGBOOK_FORMAT).unwrap_err().contains("contains a Bible"));
        let songs = br#"{"format":"verso-songbook","format_version":1,"songs":[]}"#;
        assert!(check_format(songs, BIBLE_FORMAT).unwrap_err().contains("contains a songbook"));
        assert!(check_format(br#"{"format":"autre","songs":[]}"#, SONGBOOK_FORMAT).is_err());
        let newer = br#"{"format":"verso-bible","format_version":2,"bible_code":"ABC","books":[]}"#;
        assert!(check_format(newer, BIBLE_FORMAT).unwrap_err().contains("newer"));
    }

    fn test_dir(name: &str) -> PathBuf {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        let dir = std::env::temp_dir().join(format!("verso-{name}-{nonce}"));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    /// Sauvegarder un chant ne réécrit que son recueil, au même nom de fichier.
    #[test]
    fn saving_a_song_rewrites_only_its_songbook() {
        let dir = test_dir("save-song");
        let abc = dir.join("songbook-abc.json");
        let hec = dir.join("songbook-hec.json");
        fs::write(
            &abc,
            br#"{"songbook_code":"ABC","songbook_name":"Mon recueil","songbook_added_at":"2026-03-03T17:47:00Z",
                "songs":[{"title":"Un","verses":[{"type":"verse","text":"x"}]}]}"#,
        )
        .unwrap();
        let official = br#"{"songbook_code":"HEC","songs":[{"title":"Deux","verses":[{"type":"verse","text":"y"}]}]}"#;
        fs::write(&hec, official).unwrap();

        let mut songs = read_songbook_files(&[abc.clone(), hec.clone()]).unwrap();
        assert_eq!(songs[1].file, "songbook-hec.json");
        songs[0].verses[0].text = "corrigé".into();
        write_songbook(&abc, &songs, "songbook-abc.json").unwrap();

        let book = parse_songbook(&fs::read(&abc).unwrap()).unwrap();
        assert_eq!(book.songbook_name.as_deref(), Some("Mon recueil"));
        assert_eq!(book.songbook_added_at.as_deref(), Some("2026-03-03T17:47:00Z"));
        assert_eq!(book.songs.len(), 1);
        assert_eq!(book.songs[0].verses[0].text, "corrigé");
        assert_eq!(fs::read(&hec).unwrap(), official);
    }

    /// Un contenu en place n'est remplacé que sur demande explicite.
    #[test]
    fn import_never_replaces_without_being_asked() {
        let dir = test_dir("replace");
        let new = br#"{"songs":[]}"#;

        let book = dir.join("songbook-abc.json");
        assert!(write_unless_taken(&book, new, false, "ABC", songbook_content_name).unwrap().is_none());
        assert_eq!(fs::read(&book).unwrap(), new);

        let old = br#"{"songbook_code":"ABC","songbook_name":"Mon recueil","songs":[]}"#;
        fs::write(&book, old).unwrap();
        let found = write_unless_taken(&book, new, false, "abc", songbook_content_name).unwrap().unwrap();
        assert_eq!((found.code.as_str(), found.name.as_str()), ("ABC", "Mon recueil"));
        assert_eq!(fs::read(&book).unwrap(), old);
        assert!(write_unless_taken(&book, new, true, "ABC", songbook_content_name).unwrap().is_none());
        assert_eq!(fs::read(&book).unwrap(), new);

        let bible = dir.join("bible-mar.json");
        let old = br#"{"bible_code":"MAR","bible_name":"Martin","books":[]}"#;
        fs::write(&bible, old).unwrap();
        let found = write_unless_taken(&bible, b"{}", false, "MAR", bible_content_name).unwrap().unwrap();
        assert_eq!((found.code.as_str(), found.name.as_str()), ("MAR", "Martin"));
        assert_eq!(fs::read(&bible).unwrap(), old);

        // Fichier en place illisible : la question est posée quand même.
        fs::write(&bible, "cassé").unwrap();
        let found = write_unless_taken(&bible, b"{}", false, "MAR", bible_content_name).unwrap().unwrap();
        assert_eq!(found.name, "MAR");

        fs::remove_dir_all(dir).unwrap();
    }

    /// Le nouveau code gagne le fichier et les chants ; rien d'autre ne change.
    #[test]
    fn renaming_a_songbook_moves_its_file_and_its_songs() {
        let dir = test_dir("rename-songbook");
        let old = dir.join("songbook-abc.json");
        fs::write(
            &old,
            br#"{"songbook_code":"ABC","songbook_name":"Mon recueil","songbook_added_at":"2026-03-03T17:47:00Z",
                "songs":[{"title":"Un","songbook_code":"ABC","source_number":1,"verses":[{"type":"verse","text":"x"}]},
                         {"title":"Deux","verses":[{"type":"verse","text":"y"}]}]}"#,
        )
        .unwrap();
        let other = br#"{"songbook_code":"XYZ","songbook_name":"Autre","songs":[]}"#;
        fs::write(dir.join("songbook-xyz.json"), other).unwrap();
        let rename = |file: &str, name: &str, code: &str| rename_content_in(&dir, "songbooks", file, name, code);

        // Refus : rien n'est écrit.
        let before = fs::read(&old).unwrap();
        for (name, code) in [("", "ABC"), ("Mon recueil", " "), ("Mon recueil", "é"), ("Mon recueil", "xyz"), ("autre", "ABC"), ("Mon recueil", "HEC")] {
            assert!(rename("songbook-abc.json", name, code).is_err(), "{name} / {code}");
        }
        assert_eq!(fs::read(&old).unwrap(), before);

        assert_eq!(rename("songbook-abc.json", " Nos chants ", " NC 2 ").unwrap(), "songbook-nc-2.json");
        assert!(!old.exists());
        let path = dir.join("songbook-nc-2.json");
        let book = parse_songbook(&fs::read(&path).unwrap()).unwrap();
        assert_eq!(book.songbook_name.as_deref(), Some("Nos chants"));
        assert_eq!(book.songbook_added_at.as_deref(), Some("2026-03-03T17:47:00Z"));
        let songs = read_songbook_files(&[path.clone()]).unwrap();
        assert_eq!(songs.len(), 2);
        assert!(songs.iter().all(|s| s.songbook_code.as_deref() == Some("NC 2")));

        // Seule la casse change : même fichier. Autre code, même nom de fichier : refus.
        assert_eq!(rename("songbook-nc-2.json", "Nos chants", "nc 2").unwrap(), "songbook-nc-2.json");
        assert_eq!(songbook_code(&path).as_deref(), Some("nc 2"));
        assert_eq!(fs::read(dir.join("songbook-xyz.json")).unwrap(), other);
        fs::write(dir.join("songbook-a-b.json"), "cassé").unwrap();
        assert!(rename("songbook-nc-2.json", "Nos chants", "A B").is_err());
        assert!(path.exists());

        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn a_chapter_is_found_by_exact_book_name() {
        let bible: Bible = serde_json::from_value(serde_json::json!({
            "bible_code": "TST",
            "books": [{ "name": "Song of Solomon", "chapters": [["Un", "Deux"], []] }],
        }))
        .unwrap();
        assert_eq!(bible.chapter("Song of Solomon", 1).unwrap(), ["Un", "Deux"]);
        for (book, chapter) in [("Song of Solomon", 0), ("Song of Solomon", 2), ("Song of Solomon", 3), ("Song", 1)] {
            assert!(bible.chapter(book, chapter).is_none(), "{book} {chapter}");
        }
    }

    #[test]
    fn renaming_a_bible_keeps_its_text() {
        let dir = test_dir("rename-bible");
        // Ancien nom de fichier : gardé tant que le code ne change pas.
        fs::write(
            dir.join("Martin.json"),
            r#"{"bible_code":"MAR","bible_copyright":"Domaine public","books":[{"name":"Jean","chapters":[["Au commencement"]]}]}"#,
        )
        .unwrap();
        assert_eq!(rename_content_in(&dir, "bibles", "Martin.json", "Martin", "MAR").unwrap(), "Martin.json");
        assert_eq!(rename_content_in(&dir, "bibles", "Martin.json", "Martin 1744", "M44").unwrap(), "bible-m44.json");
        assert!(!dir.join("Martin.json").exists());

        let bible: Bible = serde_json::from_slice(&fs::read(dir.join("bible-m44.json")).unwrap()).unwrap();
        assert_eq!((bible.bible_code.as_str(), bible.bible_name.as_deref()), ("M44", Some("Martin 1744")));
        assert_eq!(bible.bible_copyright.as_deref(), Some("Domaine public"));
        assert_eq!(bible.books[0].chapters[0][0], "Au commencement");

        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn bible_with_legacy_filename_is_listed_and_loadable() {
        let dir = test_dir("legacy-bible");
        let path = dir.join("DRB.json");
        fs::write(
            &path,
            br#"{"bible_code":"DRB","bible_name":"Darby","books":[]}"#,
        )
        .unwrap();

        let listed = bible_files_named(&dir);
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].code, "DRB");
        assert_eq!(find_bible_path(&dir, "DRB"), Some(path));

        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn duplicate_bible_codes_are_listed_once() {
        let dir = test_dir("duplicate-bible");
        let bible = br#"{"bible_code":"LSG","bible_name":"Louis Segond 1910","books":[]}"#;
        fs::write(dir.join("LSG.json"), bible).unwrap();
        fs::write(dir.join("bible-lsg.json"), bible).unwrap();

        let listed = bible_files_named(&dir);
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].code, "LSG");

        fs::remove_dir_all(dir).unwrap();
    }

    /// Une Bible sous licence se liste et se lit comme une autre, sans que son
    /// texte apparaisse sur le disque.
    #[test]
    fn licensed_bible_is_listed_and_loaded_without_a_clear_copy() {
        test_key::set(Some(licensed::KEY));
        let dir = test_dir("licensed");
        let path = licensed::install(&dir, licensed::FIXTURE);
        assert_eq!(path, dir.join("bible-fac.vblic"));
        fs::write(dir.join("bible-lsg.json"), r#"{"bible_code":"LSG","books":[]}"#).unwrap();

        let listed: Vec<_> = bible_files_named(&dir).into_iter().map(|b| (b.code, b.name)).collect();
        assert_eq!(listed, [("FAC".into(), "Bible factice".into()), ("LSG".into(), "LSG".into())]);

        let entries = list_bibles_in(&dir, &BTreeSet::new());
        let entry = entries.iter().find(|e| e.filename == "bible-fac.vblic").unwrap();
        assert!(entry.official && entry.visible);
        assert_eq!((entry.label.as_str(), entry.code.as_deref()), ("Bible factice", Some("FAC")));

        let bible = load_bible_in(&dir, &AppState::default(), "FAC").unwrap();
        assert_eq!(bible.books[0].chapters[0][1], "Deuxième verset inventé.");
        assert_eq!(bible.bible_copyright.as_deref(), Some("Texte factice de démonstration"));

        let mut files: Vec<_> = fs::read_dir(&dir).unwrap().flatten().map(|e| e.path()).collect();
        files.sort();
        assert_eq!(files, [path.clone(), dir.join("bible-lsg.json")]);
        assert!(!fs::read(&path).unwrap().windows(6).any(|w| w == b"verset"));

        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn licensed_bible_is_absent_without_its_key() {
        let dir = test_dir("licensed-no-key");
        licensed::install(&dir, licensed::FIXTURE);
        for key in [None, Some([8; 32])] {
            test_key::set(key);
            assert!(bible_files_named(&dir).is_empty());
            assert!(list_bibles_in(&dir, &BTreeSet::new()).is_empty());
            assert!(load_bible_in(&dir, &AppState::default(), "FAC").is_err());
            assert!(bible_with_code(&dir, "FAC", None).is_none());
        }
        fs::remove_dir_all(dir).unwrap();
    }

    /// Une Église a sa propre Bible FAC avant que Verso ne la fournisse : celle de
    /// Verso l'emporte, le fichier personnel reste intact, dans les Réglages.
    #[test]
    fn provided_bible_wins_over_a_personal_one_of_the_same_code() {
        test_key::set(Some(licensed::KEY));
        let dir = test_dir("licensed-duplicate");
        let own = dir.join("bible-fac.json");
        let personal = r#"{"bible_code":"FAC","bible_name":"La nôtre","books":[]}"#;
        fs::write(&own, personal).unwrap();
        assert_eq!(find_bible_path(&dir, "FAC"), Some(own.clone()));

        let path = licensed::install(&dir, licensed::FIXTURE);
        assert_eq!(find_bible_path(&dir, "FAC"), Some(path.clone()));
        assert_eq!(bible_with_code(&dir, "FAC", None), Some(path.clone()));
        let listed: Vec<_> = bible_files_named(&dir).into_iter().map(|b| b.name).collect();
        assert_eq!(listed, ["Bible factice"]);
        assert_eq!(fs::read_to_string(&own).unwrap(), personal);

        // Les Réglages montrent les deux ; seule la personnelle peut être changée.
        let entries = list_bibles_in(&dir, &BTreeSet::new());
        let official: Vec<_> = entries.iter().map(|e| (e.label.as_str(), e.official)).collect();
        assert_eq!(official, [("Bible factice", true), ("La nôtre", false)]);

        // Masquer celle de Verso ne fait pas réapparaître la personnelle, mais lui
        // donner un autre code la rend utilisable.
        let hidden = BTreeSet::from(["bible-fac.vblic".to_string()]);
        assert!(is_code_hidden("FAC", &hidden) && !is_code_hidden("LSG", &hidden));
        assert_eq!(rename_content_in(&dir, "bibles", "bible-fac.json", "La nôtre", "NOUS").unwrap(), "bible-nous.json");
        assert_eq!(bible_files_named(&dir).len(), 2);

        // Même règle pour une Bible fournie en clair, face à un ancien fichier.
        for (file, name) in [("LSG.json", "Ancienne"), ("bible-lsg.json", "Fournie")] {
            fs::write(dir.join(file), format!(r#"{{"bible_code":"LSG","bible_name":"{name}","books":[]}}"#)).unwrap();
        }
        let listed = bible_files_named(&dir);
        assert_eq!(listed.iter().find(|b| b.code == "LSG").unwrap().name, "Fournie");

        fs::remove_dir_all(dir).unwrap();
    }

    /// Un fichier chiffré renommé est ignoré, même sous un nom de JSON.
    #[test]
    fn renamed_licensed_file_is_ignored() {
        test_key::set(Some(licensed::KEY));
        let dir = test_dir("licensed-renamed");
        let path = licensed::install(&dir, licensed::FIXTURE);
        fs::rename(&path, dir.join("bible-autre.vblic")).unwrap();
        assert!(bible_files_named(&dir).is_empty());
        fs::rename(dir.join("bible-autre.vblic"), dir.join("bible-fac.json")).unwrap();
        assert!(bible_files_named(&dir).is_empty());
        fs::remove_dir_all(dir).unwrap();
    }

    /// Mise à jour en ligne : remplacer le fichier chiffré puis vider le cache,
    /// comme `library::update_online`, suffit à lire la nouvelle version.
    #[test]
    fn newer_licensed_file_is_loaded_after_the_cache_is_cleared() {
        test_key::set(Some(licensed::KEY));
        let (dir, online) = (test_dir("licensed-installed"), test_dir("licensed-online"));
        let path = licensed::install(&dir, licensed::FIXTURE);
        let newer = licensed::install(&online, &licensed::FIXTURE.replace("Premier verset inventé", "Premier verset corrigé"));
        let state = AppState::default();
        let first_verse = || load_bible_in(&dir, &state, "FAC").unwrap().books[0].chapters[0][0].clone();
        assert_eq!(first_verse(), "Premier verset inventé.");

        let bytes = fs::read(newer).unwrap();
        check_official_file("bible-fac.vblic", &bytes).unwrap();
        write_atomic(&path, &bytes).unwrap();
        assert_eq!(first_verse(), "Premier verset inventé.", "encore en cache");
        invalidate_caches(&state, "bibles");
        assert_eq!(first_verse(), "Premier verset corrigé.");
        assert_eq!(bible_files_named(&dir).len(), 1);
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 1, "aucun autre fichier écrit");

        let empty = licensed::FIXTURE.split_once("\"books\"").unwrap().0.to_string() + r#""books":[]}"#;
        assert!(serde_json::from_str::<Bible>(&empty).is_ok());
        let empty = licensed::seal(&empty);
        assert!(check_official_file("bible-fac.vblic", &empty).unwrap_err().contains("vide"));

        fs::remove_dir_all(dir).unwrap();
        fs::remove_dir_all(online).unwrap();
    }

    /// Aucune Bible fournie avec Verso ne s'exporte, chiffrée ou non, qu'elle soit
    /// désignée par son fichier ou par son code.
    #[test]
    fn provided_bibles_cannot_be_exported() {
        test_key::set(Some(licensed::KEY));
        let (dir, out) = (test_dir("export"), test_dir("export-out"));
        licensed::install(&dir, licensed::FIXTURE);
        let bible = |file: &str, code: &str| {
            let json = format!(r#"{{"bible_code":"{code}","books":[{{"name":"Jean","chapters":[["Texte de {code}"]]}}]}}"#);
            fs::write(dir.join(file), json).unwrap();
        };
        bible("bible-lsg.json", "LSG");
        bible("bible-mar.json", "MAR");
        let files = ["bible.vbible", "bible.xml"].map(|file| out.join(file).to_str().unwrap().to_string());
        let export = |name: &str| [export_content_in(&dir, "bibles", name, &files[0]), export_zefania_in(&dir, name, &files[1])];

        for name in [
            "bible-fac.vblic", "BIBLE-FAC.VBLIC", "../bibles/bible-fac.vblic", "FAC", "fac", "bible-fac", "bible-fac.json",
            "bible-lsg.json", "BIBLE-LSG.JSON", "LSG",
        ] {
            for result in export(name) {
                assert!(result.unwrap_err().contains("included with Verso"), "{name}");
            }
        }
        // Sans la clé, le fichier reste refusé.
        test_key::set(None);
        assert!(export("bible-fac.vblic").iter().all(|result| result.is_err()));
        assert_eq!(fs::read_dir(&out).unwrap().count(), 0);

        // Une Bible personnelle s'exporte, même de même code qu'une Bible fournie.
        test_key::set(Some(licensed::KEY));
        bible("bible-fac.json", "FAC");
        for (name, text) in [("bible-mar.json", "Texte de MAR"), ("bible-fac.json", "Texte de FAC")] {
            for (result, file) in export(name).into_iter().zip(&files) {
                result.unwrap();
                assert!(fs::read_to_string(file).unwrap().contains(text));
            }
        }
        fs::remove_dir_all(dir).unwrap();
        fs::remove_dir_all(out).unwrap();
    }

    /// Le verset projeté d'une Bible sous licence n'est jamais écrit, même masqué
    /// par l'opérateur, et l'enregistrement efface le verset précédent.
    #[test]
    fn projected_licensed_text_is_not_saved() {
        let dir = test_dir("licensed-projection");
        licensed::install(&dir, licensed::FIXTURE);
        let path = dir.join("projection_state.json");
        let saved = |state: &serde_json::Value| -> serde_json::Value {
            save_projection_state(&path, &dir, state).unwrap();
            serde_json::from_slice(&fs::read(&path).unwrap()).unwrap()
        };
        let verse = |code: &str| serde_json::json!({ "type": "bible", "bibleCode": code, "text": "Un verset" });
        let hidden = |code: &str| serde_json::json!({ "type": "blank", "previous": verse(code) });

        for free in [verse("LSG"), hidden("LSG"), serde_json::json!({ "type": "image", "filename": "a.png" })] {
            assert_eq!(saved(&free), free);
        }
        for licensed in [verse("FAC"), hidden("FAC")] {
            saved(&verse("LSG"));
            assert_eq!(saved(&licensed), serde_json::json!({ "type": "blank" }));
        }
        fs::remove_dir_all(dir).unwrap();
    }

    /// Ni l'ajout ni le renommage d'une autre Bible ne prennent le code d'une
    /// Bible fournie avec Verso, y compris sous une écriture de même nom de fichier.
    #[test]
    fn provided_code_cannot_be_taken() {
        test_key::set(Some(licensed::KEY));
        let (dir, src) = (test_dir("licensed-code"), test_dir("licensed-code-src"));
        let path = licensed::install(&dir, licensed::FIXTURE);
        let sealed = fs::read(&path).unwrap();
        let vbible = |code: &str| format!(r#"{{"format":"verso-bible","format_version":1,"bible_code":"{code}","bible_name":"Autre","books":[]}}"#);
        let xml = src.join("abc.xml");
        fs::copy(manifest_path("../examples/zefania-abc.xml"), &xml).unwrap();
        let xml = xml.to_str().unwrap();
        fs::write(dir.join("bible-mar.json"), r#"{"bible_code":"MAR","bible_name":"Martin","books":[]}"#).unwrap();

        for code in ["FAC", "fac", "F.A.C"] {
            for replace in [false, true] {
                let err = import_bible_into(&dir, vbible(code).as_bytes(), replace).unwrap_err();
                assert!(err.contains("included with Verso"), "{code}: {err}");
            }
            assert!(import_zefania_into(&dir, xml, "Autre", code).unwrap_err().contains("already uses"), "{code}");
            let err = rename_content_in(&dir, "bibles", "bible-mar.json", "Martin", code).unwrap_err();
            assert!(err.contains("already uses"), "{code}: {err}");
        }
        assert!(import_zefania_into(&dir, xml, "Bible factice", "ZZ").unwrap_err().contains("already named"));
        // Le fichier chiffré ne se renomme pas lui-même.
        assert!(rename_content_in(&dir, "bibles", "bible-fac.vblic", "Autre", "ZZ").is_err());

        assert_eq!(fs::read(&path).unwrap(), sealed);
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 2, "aucun fichier ajouté");
        assert!(import_bible_into(&dir, vbible("ZZ").as_bytes(), false).unwrap().is_none());
        assert!(dir.join("bible-zz.json").exists());

        // Un code pris par une Bible personnelle désigne le fichier à remplacer,
        // même sous un nom historique, après confirmation.
        fs::rename(dir.join("bible-zz.json"), dir.join("ZZ.json")).unwrap();
        assert_eq!(import_bible_into(&dir, vbible("zz").as_bytes(), false).unwrap().unwrap().code, "ZZ");
        assert!(import_bible_into(&dir, vbible("zz").as_bytes(), true).unwrap().is_none());
        assert_eq!(bible_with_code(&dir, "ZZ", None), Some(dir.join("ZZ.json")));
        assert!(!dir.join("bible-zz.json").exists());

        fs::remove_dir_all(dir).unwrap();
        fs::remove_dir_all(src).unwrap();
    }

    fn list_bibles_in(dir: &Path, hidden: &BTreeSet<String>) -> Vec<ContentEntry> {
        list_content_in(dir, "bibles", content_kind("bibles").unwrap().1, hidden, |_| None)
    }

    #[test]
    fn zefania_xml_import_with_chosen_name_and_code() {
        let src = test_dir("zefania-src");
        let dest = test_dir("zefania-dest");
        let example = fs::read(concat!(env!("CARGO_MANIFEST_DIR"), "/../examples/zefania-abc.xml")).unwrap();
        let xml = src.join("zefania-abc.xml");
        fs::write(&xml, &example).unwrap();
        let xml = xml.to_str().unwrap();

        // Nom et code proposés d'après <title> et <identifier>.
        let found = zefania_candidate(xml).unwrap();
        assert_eq!(found.label, "zefania-abc.xml");
        assert_eq!(found.name, "Nom lisible de la traduction");
        assert_eq!(found.code, "ABC");
        import_zefania_into(&dest, xml, "Ma Bible", "MB").unwrap();
        let bible: Bible = serde_json::from_slice(&fs::read(dest.join("bible-mb.json")).unwrap()).unwrap();
        assert_eq!(bible.bible_code, "MB");
        assert_eq!(bible.bible_name.as_deref(), Some("Ma Bible"));
        assert_eq!(bible.books[0].name, "Genèse");

        // Code ou nom déjà pris (sans casse), code sans lettre ni chiffre : refusés.
        let taken = import_zefania_into(&dest, xml, "Autre", "mb").unwrap_err();
        assert!(taken.contains("code"), "{taken}");
        let taken = import_zefania_into(&dest, xml, "ma bible", "ZZ").unwrap_err();
        assert!(taken.contains("named"), "{taken}");
        assert!(import_zefania_into(&dest, xml, "Autre", "--").is_err());
        assert!(import_zefania_into(&dest, xml, "", "ZZ").is_err());

        // Un <identifier> qui n'est pas un code valide laisse le code vide.
        let other = src.join("autre.xml");
        fs::write(&other, String::from_utf8(example.clone()).unwrap()
            .replace("<identifier>ABC</identifier>", "<identifier>—</identifier>")).unwrap();
        assert_eq!(zefania_candidate(other.to_str().unwrap()).unwrap().code, "");

        // Une archive .zip n'est plus acceptée.
        let zip = src.join("bibles.zip");
        fs::write(&zip, b"PK").unwrap();
        let zip = zip.to_str().unwrap();
        assert!(zefania_candidate(zip).unwrap_err().contains("extension"));
        assert!(import_zefania_into(&dest, zip, "Trois", "TRO").unwrap_err().contains("extension"));

        // Un XML qui n'est pas du Zefania, ou une autre extension : erreur claire.
        let song = src.join("song.xml");
        fs::write(&song, "<song/>").unwrap();
        let err = zefania_candidate(song.to_str().unwrap()).unwrap_err();
        assert!(err.contains("Zefania"), "{err}");
        assert!(zefania_candidate(dest.join("bible-mb.json").to_str().unwrap()).is_err());
        let _ = fs::remove_dir_all(&src);
        let _ = fs::remove_dir_all(&dest);
    }
}
