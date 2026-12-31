//! Contenus gérés dans les Réglages : liste, ajout, renommage et suppression.

use std::collections::BTreeSet;
use std::fs;
use std::path::{Path, PathBuf};

use serde::Serialize;
use tauri::AppHandle;

use super::*;
use crate::lang::msg;
use crate::library::check_personal;

pub(super) const IMAGE_EXTS: &[&str] = &[".jpg", ".jpeg", ".png", ".webp"];

/// Extensions des fichiers d'un type de contenu, qui est aussi le nom de son
/// dossier. Le Zefania XML passe par `zefania_candidate` et `import_zefania`.
pub(super) fn content_exts(kind: &str) -> Result<&'static [&'static str], String> {
    match kind {
        "songbooks" => Ok(&[".json"]),
        "bibles" => Ok(BIBLE_EXTS),
        "pdf" => Ok(&[".pdf"]),
        "images" => Ok(IMAGE_EXTS),
        _ => Err(msg!("Type de contenu invalide", "Invalid content type")),
    }
}

/// Chemin d'un PDF ou d'une image de l'utilisateur.
pub fn media_path(app: &AppHandle, kind: &str, filename: &str) -> Result<PathBuf, String> {
    if !matches!(kind, "pdf" | "images") {
        return Err(msg!("Type de contenu invalide", "Invalid content type"));
    }
    let name = sanitize_filename(filename).ok_or_else(|| msg!("Nom de fichier invalide", "Invalid file name"))?;
    if !has_ext(&name, content_exts(kind)?) {
        return Err(msg!("Extension de fichier non autorisée", "File extension not allowed"));
    }
    let path = content_dir(app, kind).join(name);
    if !path.exists() {
        return Err(msg!("Fichier introuvable", "File not found"));
    }
    Ok(path)
}

/// Extensions acceptées à l'ajout depuis la modale (format Verso, puis `.json`
/// historique). Pour les autres types, ce sont celles du dossier.
fn import_exts(kind: &str) -> Result<&'static [&'static str], String> {
    match kind {
        "songbooks" => Ok(&[".vsongs", ".json"]),
        "bibles" => Ok(&[".vbible", ".json"]),
        _ => content_exts(kind),
    }
}

/// Vérifie qu'un fichier officiel téléchargé est un recueil ou une Bible
/// lisible, non vide, et porte le code attendu d'après son nom. Une Bible sous
/// licence doit se déchiffrer avec la clé de ce build.
pub fn check_official_file(filename: &str, bytes: &[u8]) -> Result<(), String> {
    let invalid = |e: serde_json::Error| format!("Fichier illisible : {e}");
    let (expected, filled) = if filename.starts_with("songbook-") {
        let book: Songbook = serde_json::from_slice(bytes).map_err(invalid)?;
        let code = book.code().unwrap_or_default();
        (songbook_file_name(&code), !book.songs.is_empty())
    } else if crate::licensed::is_licensed_file(filename) {
        let bible = crate::licensed::decode(filename, bytes)?;
        (crate::licensed::file_name(&bible.bible_code), !bible.books.is_empty())
    } else {
        let bible: Bible = serde_json::from_slice(bytes).map_err(invalid)?;
        (bible_file_name(&bible.bible_code), !bible.books.is_empty())
    };
    if expected != filename {
        return Err("Le code du fichier n'est pas celui attendu".into());
    }
    if !filled {
        return Err("Fichier vide".into());
    }
    Ok(())
}

/// Vide les caches mémoire impactés par un changement de contenu, pour que les
/// listes reflètent l'ajout/suppression au prochain accès.
pub fn invalidate_caches(state: &AppState, kind: &str) {
    match kind {
        "songbooks" => invalidate_songs_cache(state),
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
    let exts = content_exts(kind)?;
    let hidden = crate::library::hidden_files(app);
    Ok(list_content_in(&content_dir(app, kind), kind, exts, &hidden, |path| {
        crate::library::installed_at(app, path)
    }))
}

pub(super) fn list_content_in(
    dir: &Path,
    kind: &str,
    exts: &[&str],
    hidden: &BTreeSet<String>,
    installed_at: impl Fn(&Path) -> Option<String>,
) -> Vec<ContentEntry> {
    let mut out: Vec<ContentEntry> = Vec::new();
    for path in files_with_ext(dir, exts) {
        let name = path_name(&path).to_string();
        let official = matches!(kind, "songbooks" | "bibles") && crate::library::is_official(&name);
        let visible = !(official && hidden.contains(&name));
        let installed_at = if official { installed_at(&path) } else { None };
        if kind == "songbooks" {
            let book = read_bytes(&path).ok().and_then(|b| parse_songbook(&b).ok());
            let code = book.as_ref().and_then(Songbook::code);
            let label = book.as_ref().and_then(Songbook::name).unwrap_or_else(|| name.clone());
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
            "bibles" => match bible_content_name(&path) {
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
    out.sort_by_key(|entry| entry.label.to_lowercase());
    out
}

/// Code et nom lisible d'un contenu, pour la résolution côté front (filtres,
/// en-têtes, boutons). `name` retombe sur `code` si aucun nom lisible.
#[derive(Debug, Clone, Serialize)]
pub struct ContentName {
    pub code: String,
    pub name: String,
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
    let exts = import_exts(kind)?;
    let src = Path::new(source);
    let orig = src
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or_else(|| msg!("Chemin source invalide", "Invalid source path"))?;
    if !has_ext(orig, exts) {
        return Err(msg!("Extension de fichier non autorisée", "File extension not allowed"));
    }

    let _guard = lock_content();
    match kind {
        "songbooks" => {
            let bytes = read_file(src)?;
            let writable = |file: &str| crate::library::check_writable(app, file);
            if let Some(existing) = import_songbook_into(&content_dir(app, kind), &bytes, replace, writable)? {
                return Ok(Some(existing));
            }
        }
        "bibles" => {
            let bytes = read_file(src)?;
            if let Some(existing) = import_bible_into(&content_dir(app, kind), &bytes, replace)? {
                return Ok(Some(existing));
            }
        }
        _ => {
            let name = sanitize_filename(orig).ok_or_else(|| msg!("Nom de fichier invalide", "Invalid file name"))?;
            copy_atomic(src, &content_dir(app, kind).join(&name))?;
        }
    }
    invalidate_caches(state, kind);
    Ok(None)
}

/// Installe le recueil au format Verso `bytes` dans `dir` (voir `import_content`).
/// Un code déjà pris désigne le recueil à remplacer, si `writable` l'autorise.
fn import_songbook_into(
    dir: &Path,
    bytes: &[u8],
    replace: bool,
    writable: impl Fn(&str) -> Result<(), String>,
) -> Result<Option<ContentName>, String> {
    check_format(bytes, SONGBOOK_FORMAT)?;
    let invalid = |e: String| msg!("Recueil invalide : {e}", "Invalid songbook: {e}");
    let mut book = parse_songbook(bytes).map_err(invalid)?;
    let code = book.code().unwrap_or_default();
    check_file_code("songbook_code", &code).map_err(invalid)?;
    // Nom canonique d'après le code contenu dans le fichier, cohérent avec les
    // recueils fournis.
    let canonical = songbook_file_name(&code);
    writable(&canonical)?;
    let dest = songbook_with_code(dir, &code, None).unwrap_or_else(|| dir.join(canonical));
    writable(path_name(&dest))?;
    // Copie avec la date d'ajout à Verso, sans l'en-tête du format.
    remove_header(&mut book.extra);
    book.songbook_code = Some(code.clone());
    book.songbook_added_at = Some(utc_stamp(std::time::SystemTime::now()));
    write_unless_taken(&dest, &to_json(&book)?, replace, &code, songbook_content_name)
}

/// Refuse un fichier dont le code ne peut pas nommer le contenu installé : deux
/// fichiers sans code s'écraseraient.
fn check_file_code(field: &str, code: &str) -> Result<(), String> {
    if is_valid_code(code) {
        return Ok(());
    }
    Err(msg!("le champ « {field} » doit contenir au moins une lettre ou un chiffre sans accent", "the “{field}” field must contain at least one unaccented letter or digit"))
}

/// Installe la Bible au format Verso `bytes` dans `dir` (voir `import_content`).
/// Un code déjà pris désigne la Bible à remplacer, si l'utilisateur en a le droit.
fn import_bible_into(dir: &Path, bytes: &[u8], replace: bool) -> Result<Option<ContentName>, String> {
    check_format(bytes, BIBLE_FORMAT)?;
    // Nom canonique d'après le code de Bible contenu dans le fichier ; le parse
    // valide aussi la structure (évite une traduction illisible).
    let mut bible = parse_bible(bytes)?;
    remove_header(&mut bible.extra);
    check_file_code("bible_code", &bible.bible_code).map_err(|e| msg!("Bible invalide : {e}", "Invalid Bible: {e}"))?;
    let dest = bible_with_code(dir, &bible.bible_code, None)
        .unwrap_or_else(|| dir.join(bible_file_name(&bible.bible_code)));
    check_personal(path_name(&dest))?;
    let json = to_json(&bible)?;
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

/// Règle commune aux codes de recueil et de Bible : au moins une lettre ou un
/// chiffre ASCII, pour que le nom de fichier `<type>-<slug>.json` ait un sens.
pub fn is_valid_code(code: &str) -> bool {
    code.trim().chars().any(|c| c.is_ascii_alphanumeric())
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
    let _guard = lock_content();
    let renamed = rename_content_in(&content_dir(app, kind), kind, &file, name, code)?;
    invalidate_caches(state, kind);
    Ok(renamed)
}

pub(super) fn rename_content_in(dir: &Path, kind: &str, file: &str, name: &str, code: &str) -> Result<String, String> {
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
    let bytes = read_file(&path)?;
    let (old_name, old_code, json) = if songbooks {
        let mut book = parse_songbook(&bytes).map_err(|e| msg!("Recueil invalide : {e}", "Invalid songbook: {e}"))?;
        let old_code = book.code().unwrap_or_default();
        let old_name = book.songbook_name.replace(name.to_string()).unwrap_or_default();
        book.songbook_code = Some(code.to_string());
        // Les chants qui répètent le code du recueil le suivent.
        for song in &mut book.songs {
            if song.songbook_code.as_deref() == Some(old_code.as_str()) {
                song.songbook_code = Some(code.to_string());
            }
        }
        (old_name, old_code, to_json(&book)?)
    } else {
        let mut bible = parse_bible(&bytes)?;
        let old_name = bible.bible_name.replace(name.to_string()).unwrap_or_default();
        let old_code = std::mem::replace(&mut bible.bible_code, code.to_string());
        (old_name, old_code, to_json(&bible)?)
    };

    // Seul ce qui change est comparé aux autres contenus : deux recueils de même
    // nom, ajoutés depuis des fichiers Verso, restent modifiables.
    let others: Vec<ContentName> = if songbooks {
        songbook_files(dir).iter().filter(|p| **p != path).filter_map(|p| songbook_content_name(p)).collect()
    } else {
        bible_files(dir).iter().filter(|p| **p != path).filter_map(|p| bible_content_name(p)).collect()
    };
    let taken = if songbooks {
        songbook_with_code(dir, code, Some(&path)).is_some()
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
        songbook_file_name(code)
    } else {
        bible_file_name(code)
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
    if let Err(e) = fs::remove_file(&path).map_err(io_text) {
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
    content_exts(kind)?;
    let name = sanitize_filename(filename).ok_or_else(|| msg!("Nom de fichier invalide", "Invalid file name"))?;
    if matches!(kind, "songbooks" | "bibles") {
        check_personal(&name)?;
    }
    let _guard = lock_content();
    delete_content_in(&content_dir(app, kind), &name)?;
    invalidate_caches(state, kind);
    Ok(())
}

fn delete_content_in(dir: &Path, name: &str) -> Result<(), String> {
    let path = dir.join(name);
    if !path.exists() {
        return Err(msg!("Fichier introuvable", "File not found"));
    }
    // Soft delete : on archive le fichier en .bak plutôt que de le supprimer,
    // pour pouvoir le restaurer en cas d'erreur.
    fs::rename(&path, dir.join(format!("{name}.bak")))
        .map_err(io_text)
        .map_err(|e| msg!("Suppression : {e}", "Delete error: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::licensed::{test_key, tests as licensed};
    use crate::storage::test_support::{manifest_path, test_dir};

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
        assert_eq!(songbook_content_name(&path).unwrap().code, "nc 2");
        assert_eq!(fs::read(dir.join("songbook-xyz.json")).unwrap(), other);
        fs::write(dir.join("songbook-a-b.json"), "cassé").unwrap();
        assert!(rename("songbook-nc-2.json", "Nos chants", "A B").is_err());
        assert!(path.exists());

        fs::remove_dir_all(dir).unwrap();
    }

    /// Fichiers `.vsongs` et `.vbible` tapés à la main : ce qui est accepté, ce qui
    /// est refusé, et pourquoi.
    #[test]
    fn hand_written_files_are_read_or_clearly_refused() {
        let dir = test_dir("hand-written");
        let songs = |text: &[u8]| import_songbook_into(&dir, text, false, check_personal);
        let bible = |text: &[u8]| import_bible_into(&dir, text, false);
        let utf16 = |text: &str| [0xFEFF].into_iter().chain(text.encode_utf16()).flat_map(u16::to_le_bytes).collect::<Vec<_>>();

        // BOM ou UTF-16 du Bloc-notes, champs inconnus, ancien tableau de chants.
        let book = |code: &str| format!(r#"{{"format":"verso-songbook","songbook_code":"{code}","tempo":1,"songs":[{{"title":"Été","key":"G","verses":[]}}]}}"#);
        assert!(songs(format!("\u{feff}{}", book("BOM")).as_bytes()).unwrap().is_none());
        assert!(songs(&utf16(&book("U16"))).unwrap().is_none());
        assert!(songs(br#"[{"title":"Un","songbook_code":"OLD","verses":[]}]"#).unwrap().is_none());
        for (file, title) in [("songbook-bom.json", "Été"), ("songbook-u16.json", "Été"), ("songbook-old.json", "Un")] {
            let value: serde_json::Value = serde_json::from_slice(&fs::read(dir.join(file)).unwrap()).unwrap();
            assert_eq!(value["songs"][0]["title"], title);
            assert!(value["songbook_added_at"].is_string() && value.get("format").is_none());
            assert!(file == "songbook-old.json" || (value["tempo"] == 1 && value["songs"][0]["key"] == "G"));
        }
        assert!(bible("\u{feff}{\"bible_code\":\"BOM\",\"books\":[]}".as_bytes()).unwrap().is_none());
        // Un en-tête d'un autre type reste vu derrière un BOM.
        assert!(bible(format!("\u{feff}{}", book("X")).as_bytes()).unwrap_err().contains("contains a songbook"));

        let before = fs::read_dir(&dir).unwrap().count();
        for (text, reason) in [
            ("", "malformed JSON (line 1"),
            ("{\"songbook_code\":\"A\",\n\"songs\":[}", "malformed JSON (line 2"),
            (r#"{"songbook_code":"A"}"#, "missing field “songs”"),
            (r#"{"songbook_code":"A","songs":[{"verses":[]}]}"#, "missing field “title”"),
            (r#"{"songbook_code":"A","songs":[{"title":"T","source_number":"1","verses":[]}]}"#, "unexpected value"),
            (r#"{"songs":[]}"#, "songbook_code"),
            (r#"{"songbook_code":"é","songs":[]}"#, "songbook_code"),
            (r#"{"songbook_code":"HEC","songs":[]}"#, "included with Verso"),
        ] {
            let error = songs(text.as_bytes()).unwrap_err();
            assert!(error.contains(reason), "{text} : {error}");
        }
        for (text, reason) in [
            ("[]", "unexpected value"),
            (r#"{"bible_code":"A"}"#, "missing field “books”"),
            (r#"{"bible_code":"","books":[]}"#, "bible_code"),
            (r#"{"bible_code":"lsg","books":[]}"#, "included with Verso"),
        ] {
            let error = bible(text.as_bytes()).unwrap_err();
            assert!(error.contains(reason), "{text} : {error}");
        }
        assert_eq!(fs::read_dir(&dir).unwrap().count(), before, "rien n'est écrit");
        fs::remove_dir_all(dir).unwrap();
    }

    /// Un recueil déposé sous un autre nom de fichier garde son code pour lui.
    #[test]
    fn a_songbook_code_is_taken_whatever_its_file() {
        let dir = test_dir("songbook-code");
        let old = dir.join("songbook-mon-fichier.json");
        fs::write(&old, r#"{"songbook_code":"A B","songbook_name":"Ancien","songs":[]}"#).unwrap();
        fs::write(dir.join("songbook-c.json"), r#"{"songbook_code":"C","songbook_name":"C","songs":[]}"#).unwrap();
        let new = r#"{"songbook_code":"a-b","songbook_name":"Nouveau","songs":[]}"#.as_bytes();

        let found = import_songbook_into(&dir, new, false, check_personal).unwrap().unwrap();
        assert_eq!((found.code.as_str(), found.name.as_str()), ("A B", "Ancien"));
        let error = rename_content_in(&dir, "songbooks", "songbook-c.json", "C", "a_b").unwrap_err();
        assert!(error.contains("already uses"), "{error}");
        assert!(import_songbook_into(&dir, new, true, check_personal).unwrap().is_none());
        assert_eq!(songbook_content_name(&old).unwrap().name, "Nouveau");
        assert_eq!(songbook_files(&dir).len(), 2);
        fs::remove_dir_all(dir).unwrap();
    }

    /// Un contenu supprimé sort des listes, sa copie `.bak` reste.
    #[test]
    fn deleted_content_is_kept_aside() {
        let dir = test_dir("delete");
        fs::write(dir.join("B.JPG"), "1").unwrap();
        fs::write(dir.join("a.png"), "2").unwrap();
        let list = || -> Vec<String> {
            list_content_in(&dir, "images", IMAGE_EXTS, &BTreeSet::new(), |_| None).into_iter().map(|e| e.label).collect()
        };
        assert_eq!(list(), ["a.png", "B.JPG"]);
        delete_content_in(&dir, "B.JPG").unwrap();
        assert_eq!(list(), ["a.png"]);
        assert_eq!(fs::read(dir.join("B.JPG.bak")).unwrap(), b"1");
        assert!(delete_content_in(&dir, "B.JPG").unwrap_err().contains("not found"));
        fs::remove_dir_all(dir).unwrap();
    }

    /// Renommer puis exporter garde les champs que Verso ne connaît pas.
    #[test]
    fn renaming_keeps_unknown_fields() {
        let dir = test_dir("rename-fields");
        for (kind, file, json, code) in [
            ("songbooks", "songbook-a.json", r#"{"songbook_code":"A","langue":"fr","songs":[{"title":"T","key":"G","verses":[{"type":"verse","text":"x","note":1}]}]}"#, "songbook_code"),
            ("bibles", "bible-a.json", r#"{"bible_code":"A","langue":"fr","books":[{"name":"Jean","abbr":"Jn","chapters":[["x"]]}]}"#, "bible_code"),
        ] {
            fs::write(dir.join(file), json).unwrap();
            let renamed = rename_content_in(&dir, kind, file, "Nom", "B").unwrap();
            let after: serde_json::Value = serde_json::from_slice(&fs::read(dir.join(renamed)).unwrap()).unwrap();
            assert_eq!((after[code].as_str(), after["langue"].as_str()), (Some("B"), Some("fr")));
            assert_eq!(after["songs"][0]["key"], if kind == "songbooks" { "G".into() } else { serde_json::Value::Null });
            assert_eq!(after["books"][0]["abbr"], if kind == "bibles" { "Jn".into() } else { serde_json::Value::Null });
        }
        fs::remove_dir_all(dir).unwrap();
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
}
