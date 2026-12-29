//! Bibles : lecture, cache et choix du fichier qui porte un code.

use std::collections::BTreeSet;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use tauri::AppHandle;

use super::*;
use crate::lang::msg;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct BibleBook {
    pub name: String,
    /// chapters[c] = versets du chapitre c+1 ; chapters[c][v] = verset v+1.
    pub chapters: Vec<Vec<String>>,
    /// Champs inconnus de cette version de Verso, réécrits tels quels.
    #[serde(flatten)]
    pub extra: Extra,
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
    /// Champs inconnus de cette version de Verso, réécrits tels quels.
    #[serde(flatten)]
    pub extra: Extra,
}

impl Bible {
    /// Versets d'un chapitre (numéroté à partir de 1), s'il existe et n'est pas vide.
    pub fn chapter(&self, book: &str, chapter: usize) -> Option<&[String]> {
        let book = self.books.iter().find(|b| b.name == book)?;
        let verses = book.chapters.get(chapter.checked_sub(1)?)?;
        (!verses.is_empty()).then_some(verses.as_slice())
    }
}

/// Dossier contenant un fichier par traduction de Bible.
pub(super) fn bibles_dir(app: &AppHandle) -> PathBuf {
    content_dir(app, "bibles")
}

pub fn bible_slug(code: &str) -> String {
    slug(code, "sans-bible")
}

/// Nom du fichier d'une Bible en clair d'après son code.
pub(super) fn bible_file_name(code: &str) -> String {
    format!("bible-{}.json", bible_slug(code))
}

pub fn load_bible(app: &AppHandle, state: &AppState, bible_code: &str) -> Result<Bible, String> {
    load_bible_in(&bibles_dir(app), state, bible_code)
}

fn load_bible_in(dir: &Path, state: &AppState, bible_code: &str) -> Result<Bible, String> {
    // Verrou gardé pendant la lecture, comme dans `with_songs`.
    let mut cache = state.bibles.lock().unwrap();
    if let Some(b) = cache.get(bible_code) {
        return Ok(b.clone());
    }
    // Privilégie le nom canonique, mais accepte aussi les fichiers plus anciens
    // ou déposés directement par l'utilisateur sous un autre nom. Le code
    // interne de la Bible reste la source de vérité.
    let path = find_bible_path(dir, bible_code)
        .ok_or_else(|| msg!("Bible « {bible_code} » introuvable", "Bible “{bible_code}” not found"))?;
    let bible = read_bible_file(&path).map_err(|e| msg!("{bible_code} : {e}", "{bible_code}: {e}"))?;
    cache.insert(bible_code.to_string(), bible.clone());
    Ok(bible)
}

pub(super) fn parse_bible(bytes: &[u8]) -> Result<Bible, String> {
    from_user_json(bytes).map_err(|e| msg!("Bible invalide : {e}", "Invalid Bible: {e}"))
}

/// Lit une Bible installée : JSON en clair, ou Bible sous licence déchiffrée en
/// mémoire.
fn read_bible_file(path: &Path) -> Result<Bible, String> {
    if crate::licensed::is_licensed_file(path_name(path)) {
        return crate::licensed::read(path);
    }
    parse_bible(&read_file(path)?)
}

/// Fichiers du dossier `bibles/` : JSON en clair, ou Bible sous licence chiffrée.
pub(super) const BIBLE_EXTS: &[&str] = &[".json", crate::licensed::EXTENSION];

/// Code interne d'une bible (`bible_code` du fichier).
pub(super) fn bible_code(path: &Path) -> Option<String> {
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
pub(super) fn bible_files(dir: &Path) -> Vec<PathBuf> {
    let mut files = files_with_ext(dir, BIBLE_EXTS);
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
pub(super) fn bible_with_code(dir: &Path, code: &str, current: Option<&Path>) -> Option<PathBuf> {
    bible_files(dir)
        .into_iter()
        .filter(|path| Some(path.as_path()) != current)
        .find(|path| bible_code(path).is_some_and(|c| bible_slug(&c) == bible_slug(code)))
}

/// Code et nom d'une bible lus en une seule passe. Les fichiers bibliques sont
/// volumineux : les désérialiser séparément pour chaque champ doublait le coût
/// de `list_bibles_named` au démarrage.
pub(super) fn bible_content_name(path: &Path) -> Option<ContentName> {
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
    out.sort_by_key(|entry| entry.name.to_lowercase());
    out
}

fn is_code_hidden(code: &str, hidden: &BTreeSet<String>) -> bool {
    let canonical = format!("bible-{}", bible_slug(code));
    BIBLE_EXTS.iter().any(|ext| hidden.contains(&format!("{canonical}{ext}")))
}

pub(super) fn bible_files_named(dir: &Path) -> Vec<ContentName> {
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

#[cfg(test)]
mod tests {
    use std::fs;

    use super::*;
    use crate::licensed::{test_key, tests as licensed};
    use crate::storage::test_support::{test_dir, list_bibles_in};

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
}
