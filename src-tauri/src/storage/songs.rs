//! Recueils et chants : lecture, cache et écriture des fichiers `songbook-*.json`.

use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use tauri::AppHandle;

use super::*;
use crate::lang::msg;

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
    match raw.trim().to_lowercase().as_str() {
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

/// Dossier contenant un fichier JSON par recueil de chants.
pub fn songbooks_dir(app: &AppHandle) -> PathBuf {
    content_dir(app, "songbooks")
}

/// Nom du fichier d'un recueil d'après son code.
pub(super) fn songbook_file_name(code: &str) -> String {
    format!("songbook-{}.json", slug(code, "sans-recueil"))
}

/// Liste les fichiers `songbook-*.json` d'un dossier, triés par nom. Public pour
/// que le module `sync` partage exactement le même critère (préfixe + extension)
/// lors de la copie des recueils entre le dossier de données et le clone Git.
pub fn songbook_files(dir: &Path) -> Vec<PathBuf> {
    let mut files = files_with_ext(dir, &[".json"]);
    files.retain(|path| path_name(path).starts_with("songbook-") && path_name(path).ends_with(".json"));
    files.sort();
    files
}

/// Parse un fichier de recueil en acceptant deux formats : le format wrapper
/// actuel (`{ songbook_code, songbook_name, songs: [...] }`) et l'ancien
/// format (tableau de chants nu) encore présent dans les installations
/// existantes.
pub(super) fn parse_songbook(bytes: &[u8]) -> Result<Songbook, String> {
    let is_array = json_bytes(bytes).iter().find(|b| !b.is_ascii_whitespace()) == Some(&b'[');
    if !is_array {
        return from_user_json(bytes);
    }
    from_user_json(bytes).map(|songs| Songbook {
        songbook_code: None,
        songbook_name: None,
        songbook_added_at: None,
        songs,
    })
}

impl Songbook {
    /// Code du recueil : celui du wrapper, sinon celui du premier chant.
    pub(super) fn code(&self) -> Option<String> {
        let song_code = || self.songs.first().and_then(|s| s.songbook_code.clone());
        self.songbook_code.clone().filter(|s| !s.is_empty()).or_else(song_code).filter(|s| !s.is_empty())
    }

    /// Nom lisible, sinon le code.
    pub(super) fn name(&self) -> Option<String> {
        self.songbook_name.clone().filter(|s| !s.is_empty()).or_else(|| self.code())
    }
}

pub(super) fn read_songbook_files(files: &[PathBuf]) -> Result<Vec<Song>, String> {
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
    let songs = read_songbook_files(&songbook_files(&songbooks_dir(app)))?;
    let mut cache = state.songs.lock().unwrap();
    let stored = cache.insert(songs);
    Ok(f(stored))
}

/// Invalide le cache mémoire des chants : le prochain `with_songs` relira le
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
    let mut songs = with_songs(app, state, |songs| songs.to_vec())?;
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
pub(super) fn write_songbook(path: &Path, songs: &[Song], file: &str) -> Result<(), String> {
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
    let json = to_json(&book)?;
    write_atomic(path, &json)
}

/// Recueil antérieur au champ `songbook_added_at` : on y inscrit une fois la
/// date actuelle du fichier (création, sinon modification), pour qu'elle ne
/// change plus aux enregistrements suivants. Le reste du JSON est conservé tel
/// quel ; un ancien recueil en tableau nu passe au format wrapper.
pub(super) fn backfill_added_at(path: &Path) -> Option<String> {
    let meta = fs::metadata(path).ok()?;
    let stamp = utc_stamp(meta.created().or_else(|_| meta.modified()).ok()?);
    let bytes = fs::read(path).ok()?;
    let mut value: serde_json::Value = serde_json::from_slice(&json_bytes(&bytes)).ok()?;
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

/// Code et nom d'un recueil, `None` s'il est illisible ou sans code.
pub(super) fn songbook_content_name(path: &Path) -> Option<ContentName> {
    let book = parse_songbook(&fs::read(path).ok()?).ok()?;
    Some(ContentName { code: book.code()?, name: book.name()? })
}

/// Recueil qui a déjà pris ce code, autre que `current`, quel que soit le nom de son
/// fichier. Même règle que `bible_with_code`.
pub(super) fn songbook_with_code(dir: &Path, code: &str, current: Option<&Path>) -> Option<PathBuf> {
    songbook_files(dir)
        .into_iter()
        .filter(|path| Some(path.as_path()) != current)
        .find(|path| songbook_content_name(path).is_some_and(|c| songbook_file_name(&c.code) == songbook_file_name(code)))
}

/// Recueils présents : `{ code, nom lisible }`, triés par nom.
pub fn list_songbooks(app: &AppHandle) -> Vec<ContentName> {
    let dir = songbooks_dir(app);
    let mut out: Vec<ContentName> = songbook_files(&dir)
        .into_iter()
        .filter_map(|p| songbook_content_name(&p))
        .collect();
    out.sort_by_key(|entry| entry.name.to_lowercase());
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::storage::test_support::test_dir;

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
}
