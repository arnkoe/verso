//! Recueils et chants : lecture, cache et écriture des fichiers `songbook-*.json`.

use std::collections::hash_map::DefaultHasher;
use std::fs;
use std::hash::{Hash, Hasher};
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
    /// Champs inconnus de cette version de Verso, réécrits tels quels.
    #[serde(flatten)]
    pub extra: Extra,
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
    /// Identifiant calculé à la lecture des recueils (`song_id`), ni lu ni écrit
    /// dans les fichiers. Sert uniquement de clé de lookup en mémoire pour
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
    /// Champs inconnus de cette version de Verso, réécrits tels quels.
    #[serde(flatten)]
    pub extra: Extra,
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
    /// Champs inconnus de cette version de Verso, réécrits tels quels.
    #[serde(flatten)]
    pub extra: Extra,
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
        extra: Extra::new(),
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

/// Identifiant d'un chant, tiré de son fichier, de son rang et de son titre. Il ne
/// change donc pas quand un autre recueil est ajouté, renommé ou supprimé, et un
/// identifiant périmé ne désigne aucun chant : l'interface ne peut ni ouvrir ni
/// enregistrer un autre chant que celui qu'elle montre. 53 bits : au-delà,
/// JavaScript arrondit.
fn song_id(file: &str, rank: usize, title: &str) -> i64 {
    let mut hasher = DefaultHasher::new();
    (file, rank, title).hash(&mut hasher);
    (hasher.finish() >> 11) as i64
}

/// Lit les chants de ces recueils. Un fichier illisible est laissé de côté, pour ne
/// pas priver l'utilisateur de tous les autres ; l'erreur n'est rendue que si aucun
/// recueil n'est lisible.
pub(super) fn read_songbook_files(files: &[PathBuf]) -> Result<Vec<Song>, String> {
    let mut songs: Vec<Song> = Vec::new();
    let mut readable = false;
    let mut error = None;
    for path in files {
        let read = read_file(path).and_then(|bytes| parse_songbook(&bytes));
        let book = match read {
            Ok(book) => book,
            Err(e) => {
                let e = msg!("Recueil {} invalide : {e}", "Invalid songbook {}: {e}", path.display());
                eprintln!("{e}");
                error.get_or_insert(e);
                continue;
            }
        };
        readable = true;
        let file = path_name(path);
        // Propage le code du recueil (wrapper) vers chaque chant qui ne le porte
        // pas, pour que le filtrage/groupement par code fonctionne. Le nom
        // lisible n'est pas propagé : il se résout via `list_songbooks`.
        for (rank, mut s) in book.songs.into_iter().enumerate() {
            s.id = song_id(file, rank, &s.title);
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
    match error {
        Some(e) if !readable => Err(e),
        _ => Ok(songs),
    }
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
    // Le verrou couvre la lecture du dossier : un ajout fait pendant ce temps vide
    // le cache après elle, et non avant, ce qui le laisserait périmé.
    let mut cache = state.songs.lock().unwrap();
    if cache.is_none() {
        *cache = Some(read_songbook_files(&songbook_files(&songbooks_dir(app)))?);
    }
    Ok(f(cache.as_deref().unwrap_or_default()))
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
    let _guard = lock_content();
    let file = with_songs(app, state, |songs| songs.iter().find(|s| s.id == id).map(|s| s.file.clone()))?
        .ok_or_else(song_not_found)?;
    crate::library::check_writable(app, &file)?;
    let mut cache = state.songs.lock().unwrap();
    let saved = save_verses(&songbooks_dir(app), cache.as_deref_mut().unwrap_or_default(), id, verses);
    if saved.is_err() {
        // Le fichier n'est peut-être plus celui du cache : il sera relu.
        *cache = None;
    }
    saved
}

fn song_not_found() -> String {
    msg!("Chant introuvable", "Song not found")
}

/// Remplace les sections du chant `id` dans son fichier, relu juste avant, puis dans
/// `songs`. Le reste du fichier est conservé : autres chants, code, nom, champs
/// inconnus. Refusé si le chant n'y est plus tel que `songs` le connaît.
fn save_verses(dir: &Path, songs: &mut [Song], id: i64, mut verses: Vec<Verse>) -> Result<(), String> {
    let index = songs.iter().position(|s| s.id == id).ok_or_else(song_not_found)?;
    let known = &songs[index];
    let rank = songs[..index].iter().filter(|s| s.file == known.file).count();
    let path = dir.join(&known.file);
    let mut book = parse_songbook(&read_file(&path)?).map_err(|e| msg!("Recueil invalide : {e}", "Invalid songbook: {e}"))?;
    let same = |s: &&mut Song| {
        s.title == known.title
            && s.source_number == known.source_number
            && s.verses.len() == known.verses.len()
            && s.verses.iter().zip(&known.verses).all(|(a, b)| a.number == b.number && a.text == b.text)
    };
    let song = book.songs.get_mut(rank).filter(same).ok_or_else(|| {
        msg!(
            "Ce chant a changé dans le dossier Verso depuis son ouverture. Copiez votre texte, puis rouvrez le chant.",
            "This song has changed in the Verso folder since it was opened. Copy your text, then open the song again."
        )
    })?;
    keep_extra_fields(&song.verses, &mut verses);
    song.verses = verses.clone();
    if book.songbook_code.is_none() {
        book.songbook_code = book.code();
    }
    write_atomic(&path, &to_json(&book)?)?;
    for v in &mut verses {
        v.vtype = canonical_vtype(&v.vtype).to_string();
    }
    songs[index].verses = verses;
    Ok(())
}

/// Reporte les champs inconnus des anciennes sections : sur celles qui n'ont pas
/// changé, sinon sur celle de même rang si leur nombre est le même.
fn keep_extra_fields(old: &[Verse], new: &mut [Verse]) {
    let key = |v: &Verse| (canonical_vtype(&v.vtype), v.number, v.text.clone());
    let mut left: Vec<Option<&Verse>> = old.iter().map(Some).collect();
    let mut changed = Vec::new();
    for (i, verse) in new.iter_mut().enumerate() {
        match left.iter_mut().find(|o| o.is_some_and(|o| key(o) == key(verse))).and_then(Option::take) {
            Some(same) => verse.extra = same.extra.clone(),
            None => changed.push(i),
        }
    }
    if old.len() == new.len() {
        for i in changed {
            if let Some(o) = left[i] {
                new[i].extra = o.extra.clone();
            }
        }
    }
}

/// Recueil antérieur au champ `songbook_added_at` : on y inscrit une fois la
/// date actuelle du fichier (création, sinon modification), pour qu'elle ne
/// change plus aux enregistrements suivants. Le reste du JSON est conservé tel
/// quel ; un ancien recueil en tableau nu passe au format wrapper.
pub(super) fn backfill_added_at(path: &Path) -> Option<String> {
    let _guard = lock_content();
    let meta = fs::metadata(path).ok()?;
    let stamp = utc_stamp(meta.created().or_else(|_| meta.modified()).ok()?);
    let bytes = read_bytes(path).ok()?;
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
    let book = parse_songbook(&read_bytes(path).ok()?).ok()?;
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
    list_songbooks_in(&songbooks_dir(app))
}

pub(super) fn list_songbooks_in(dir: &Path) -> Vec<ContentName> {
    let mut out: Vec<ContentName> = songbook_files(dir)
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
        let id = songs[0].id;
        save_verses(&dir, &mut songs, id, verses(r#"[{"type":"verse","text":"corrigé"}]"#)).unwrap();

        let book = parse_songbook(&fs::read(&abc).unwrap()).unwrap();
        assert_eq!(book.songbook_name.as_deref(), Some("Mon recueil"));
        assert_eq!(book.songbook_added_at.as_deref(), Some("2026-03-03T17:47:00Z"));
        assert_eq!(book.songs.len(), 1);
        assert_eq!(book.songs[0].verses[0].text, "corrigé");
        assert_eq!(fs::read(&hec).unwrap(), official);
    }

    fn verses(json: &str) -> Vec<Verse> {
        serde_json::from_str(json).unwrap()
    }

    /// Tout ce que Verso ne connaît pas, et le code du recueil, survivent à
    /// l'enregistrement d'un chant.
    #[test]
    fn saving_a_song_loses_no_field() {
        let dir = test_dir("save-fields");
        let path = dir.join("songbook-a.json");
        let before = serde_json::json!({
            "songbook_code": "A", "songbook_name": "Mon recueil", "songbook_added_at": "2026-03-03T17:47:00Z", "langue": "fr",
            "songs": [
                { "title": "Un", "author": null, "songbook_code": "Z", "source_number": 1, "ccli": 12, "copyright": "©", "tonalite": { "ton": "G" },
                  "verses": [
                    { "type": "S", "number": 1, "text": "x", "note": "a" },
                    { "type": "chorus", "text": "r", "note": "b" },
                    { "type": "verse", "number": 2, "text": "y", "note": "c" } ] },
                { "title": "Deux", "author": "B", "songbook_code": null, "source_number": null, "verses": [{ "type": "R", "text": "z", "capo": 2 }] },
            ],
        });
        fs::write(&path, format!("\u{feff}{before}")).unwrap();
        let mut songs = read_songbook_files(&[path.clone()]).unwrap();
        let id = songs[0].id;
        let read = || serde_json::from_slice::<serde_json::Value>(&fs::read(&path).unwrap()).unwrap();

        // Une strophe corrigée : elle garde ses champs, les autres ne bougent pas.
        save_verses(&dir, &mut songs, id, verses(r#"[{"type":"verse","number":1,"text":"x"},{"type":"chorus","text":"r"},{"type":"verse","number":2,"text":"Y"}]"#)).unwrap();
        let mut expected = before.clone();
        expected["songs"][0]["verses"][0]["type"] = "verse".into();
        expected["songs"][0]["verses"][2]["text"] = "Y".into();
        assert_eq!(read(), expected);

        // Une strophe retirée : les champs suivent les textes restants.
        save_verses(&dir, &mut songs, id, verses(r#"[{"type":"chorus","text":"r"},{"type":"verse","number":2,"text":"Y"}]"#)).unwrap();
        expected["songs"][0]["verses"].as_array_mut().unwrap().remove(0);
        assert_eq!(read(), expected);
        assert_eq!(songs[0].verses.len(), 2);
        fs::remove_dir_all(dir).unwrap();
    }

    /// Fichier modifié, remplacé ou supprimé pendant que le chant est ouvert : rien
    /// n'est écrasé.
    #[test]
    fn saving_a_song_changed_on_disk_is_refused() {
        let dir = test_dir("save-changed");
        let path = dir.join("songbook-a.json");
        let book = |songs: &str| format!(r#"{{"songbook_code":"A","songs":[{songs}]}}"#);
        let (one, two) = (r#"{"title":"Un","verses":[{"text":"x"}]}"#, r#"{"title":"Deux","verses":[{"text":"y"}]}"#);
        fs::write(&path, book(&format!("{one},{two}"))).unwrap();
        let mut songs = read_songbook_files(&[path.clone()]).unwrap();
        let id = songs[0].id;
        let new = || verses(r#"[{"text":"neuf"}]"#);

        for changed in [book(&format!("{two},{one}")), book(two), book(""), book(r#"{"title":"Un","verses":[{"text":"autre"}]}"#)] {
            fs::write(&path, &changed).unwrap();
            assert!(save_verses(&dir, &mut songs, id, new()).unwrap_err().contains("changed"), "{changed}");
            assert_eq!(fs::read_to_string(&path).unwrap(), changed);
        }
        fs::remove_file(&path).unwrap();
        assert!(save_verses(&dir, &mut songs, id, new()).is_err());
        assert!(!path.exists());
        assert!(save_verses(&dir, &mut songs, -1, new()).unwrap_err().contains("not found"));
        fs::remove_dir_all(dir).unwrap();
    }

    /// Un identifiant ne passe jamais d'un chant à un autre.
    #[test]
    fn song_ids_survive_other_songbooks() {
        let dir = test_dir("song-ids");
        let write = |code: &str, titles: &[&str]| {
            let songs: Vec<_> = titles.iter().map(|t| serde_json::json!({ "title": t, "verses": [] })).collect();
            fs::write(dir.join(songbook_file_name(code)), serde_json::json!({ "songbook_code": code, "songs": songs }).to_string()).unwrap();
        };
        let ids = || -> Vec<(i64, String)> {
            read_songbook_files(&songbook_files(&dir)).unwrap().into_iter().map(|s| (s.id, s.title)).collect()
        };
        write("M", &["Un", "Un", "Deux"]);
        let before = ids();
        assert_eq!(before.iter().map(|(id, _)| id).collect::<std::collections::HashSet<_>>().len(), 3);
        assert!(before.iter().all(|(id, _)| (0..1i64 << 53).contains(id)));
        write("A", &["Zéro", "Un"]);
        assert_eq!(ids()[2..], before);

        rename_content_in(&dir, "songbooks", "songbook-m.json", "M", "B").unwrap();
        assert!(ids().iter().all(|entry| !before.contains(entry)));
        fs::remove_dir_all(dir).unwrap();
    }

    /// Un recueil illisible n'emporte pas les autres.
    #[test]
    fn one_broken_songbook_does_not_hide_the_others() {
        let dir = test_dir("broken-songbook");
        fs::write(dir.join("songbook-a.json"), "cassé").unwrap();
        let error = read_songbook_files(&songbook_files(&dir)).unwrap_err();
        assert!(error.contains("songbook-a.json") && error.contains("malformed JSON"), "{error}");
        fs::write(dir.join("songbook-b.json"), r#"{"songbook_code":"B","songs":[{"title":"Un","verses":[]}]}"#).unwrap();
        fs::create_dir(dir.join("songbook-c.json")).unwrap();
        assert_eq!(read_songbook_files(&songbook_files(&dir)).unwrap().len(), 1);
        assert!(read_songbook_files(&[]).unwrap().is_empty());
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn section_types_are_read_in_french_and_english() {
        for (raw, kind) in [("S", "verse"), (" Refrain ", "chorus"), ("P", "bridge"), ("PRÉ-REFRAIN", "prechorus"), ("pc", "prechorus"),
            ("O", "outro"), ("Solo", "solo"), ("Autre", "other"), ("inconnu", "verse"), ("", "verse")] {
            assert_eq!(canonical_vtype(raw), kind, "{raw}");
        }
    }
}
