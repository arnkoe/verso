//! Échange de fichiers : format Verso, OpenLyrics et Zefania XML.

use std::fs;
use std::path::Path;

use serde::{Deserialize, Serialize};
use tauri::AppHandle;

use super::*;
use crate::lang::msg;
use crate::library::check_personal;

// ─── Format Verso (fichiers d'échange) ──────────────────────────────────────
//
// Les recueils et les Bibles s'échangent dans des fichiers `.vsongs` et
// `.vbible` : le JSON des fichiers installés, précédé d'un en-tête `format` /
// `format_version`. Les fichiers installés dans le dossier de données restent
// des `.json` sans en-tête. L'en-tête est facultatif à l'ajout (les anciens
// `.json` restent acceptés) ; un en-tête d'un autre type ou d'une version plus
// récente est refusé.

pub(super) const SONGBOOK_FORMAT: &str = "verso-songbook";

pub(super) const BIBLE_FORMAT: &str = "verso-bible";

const FORMAT_VERSION: u64 = 1;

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
pub(super) fn check_format(bytes: &[u8], expected: &str) -> Result<(), String> {
    let Ok(header) = serde_json::from_slice::<FormatHeader>(&json_bytes(bytes)) else {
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

/// Retire l'en-tête, qu'un fichier déposé à la main dans le dossier peut garder.
pub(super) fn remove_header(extra: &mut Extra) {
    extra.remove("format");
    extra.remove("format_version");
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
        book.songbook_code = book.code();
    }
    book.songbook_added_at = None;
    remove_header(&mut book.extra);
    with_format_header(SONGBOOK_FORMAT, &book)
}

/// Fichier `.vbible` d'une Bible installée (`bytes` : son JSON).
fn bible_export_bytes(bytes: &[u8]) -> Result<Vec<u8>, String> {
    let mut bible = parse_bible(bytes)?;
    remove_header(&mut bible.extra);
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
    read_file(&path)
}

/// Exporte un recueil ou une Bible installés (nom de fichier du dossier) au
/// format Verso, au chemin `dest` choisi par l'utilisateur.
pub fn export_content(app: &AppHandle, kind: &str, filename: &str, dest: &str) -> Result<(), String> {
    content_exts(kind)?;
    export_content_in(&content_dir(app, kind), kind, filename, dest)
}

fn export_content_in(dir: &Path, kind: &str, filename: &str, dest: &str) -> Result<(), String> {
    let out = match kind {
        "songbooks" => {
            let name = sanitize_filename(filename)
                .filter(|name| name.to_lowercase().ends_with(".json"))
                .ok_or_else(|| msg!("Nom de fichier invalide", "Invalid file name"))?;
            let bytes = read_file(&dir.join(name))?;
            songbook_export_bytes(&bytes)?
        }
        "bibles" => bible_export_bytes(&read_exportable_bible(dir, filename)?)?,
        _ => return Err(msg!("Type de contenu invalide", "Invalid content type")),
    };
    fs::write(dest, out).map_err(io_text).map_err(|e| msg!("Écriture : {e}", "Write error: {e}"))
}

/// Bible lisible trouvée dans un fichier Zefania, proposée à l'utilisateur
/// avant l'import.
#[derive(Debug, Clone, Serialize)]
pub struct ZefaniaCandidate {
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
        .map_err(io_text)
        .map_err(|e| msg!("Lecture de {label} : {e}", "Cannot read {label}: {e}"))?;
    Ok((label, bytes))
}

/// Nom et code proposés pour la Bible Zefania du fichier `.xml` `source`.
pub fn zefania_candidate(source: &str) -> Result<ZefaniaCandidate, String> {
    let (label, bytes) = read_zefania_xml(source)?;
    let (bible, identifier) = crate::zefania::parse_full(&bytes, &label)?;
    Ok(ZefaniaCandidate {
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
    let _guard = lock_content();
    import_zefania_into(&bibles_dir(app), source, name, code)?;
    invalidate_caches(state, "bibles");
    Ok(())
}

pub(super) fn import_zefania_into(dir: &Path, source: &str, name: &str, code: &str) -> Result<(), String> {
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
    let path = dir.join(bible_file_name(code));
    check_personal(path_name(&path))?;
    if path.exists() {
        return Err(msg!("Le fichier {} existe déjà.", "The file {} already exists.", path.display()));
    }
    let (label, bytes) = read_zefania_xml(source)?;
    let (mut bible, _) = crate::zefania::parse_full(&bytes, &label)?;
    bible.bible_code = code.to_string();
    bible.bible_name = Some(name.to_string());
    let json = to_json(&bible)?;
    write_atomic(&path, &json)
}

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
    let _guard = lock_content();
    let writable = |file: &str| crate::library::check_writable(app, file);
    let result = import_openlyrics_into(&songbooks_dir(app), sources, name, code, writable)?;
    invalidate_caches(state, "songbooks");
    Ok(result)
}

fn import_openlyrics_into(
    dir: &Path,
    sources: &[String],
    name: &str,
    code: &str,
    writable: impl Fn(&str) -> Result<(), String>,
) -> Result<OpenLyricsImport, String> {
    let name = name.trim();
    let code = code.trim();
    if name.is_empty() || code.is_empty() {
        return Err(msg!("Nom et code du recueil requis.", "The songbook needs a name and a code."));
    }
    if !is_valid_code(code) {
        return Err(msg!("Le code doit contenir au moins une lettre ou un chiffre sans accent.", "The code must contain at least one unaccented letter or digit."));
    }
    if songbook_with_code(dir, code, None).is_some() {
        return Err(msg!("Un recueil porte déjà le code {code}.", "A songbook already uses the code {code}."));
    }
    if list_songbooks_in(dir).iter().any(|book| book.name.to_lowercase() == name.to_lowercase()) {
        return Err(msg!("Un recueil porte déjà le nom « {name} ».", "A songbook is already named “{name}”."));
    }
    let fname = songbook_file_name(code);
    writable(&fname)?;
    let path = dir.join(fname);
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
            extra: Extra::new(),
        };
        let json = to_json(&book)?;
        write_atomic(&path, &json)?;
    }
    Ok(OpenLyricsImport { imported, ignored: converted.ignored })
}

/// Exporte un recueil (nom de fichier du dossier `songbooks/`) en archive
/// `.zip` d'un fichier OpenLyrics par chant, au chemin `dest` choisi par
/// l'utilisateur. Renvoie le nombre de chants exportés.
pub fn export_openlyrics(app: &AppHandle, filename: &str, dest: &str) -> Result<usize, String> {
    let generator = format!("Verso {}", app.package_info().version);
    export_openlyrics_in(&songbooks_dir(app), filename, dest, &generator)
}

fn export_openlyrics_in(dir: &Path, filename: &str, dest: &str, generator: &str) -> Result<usize, String> {
    let fname = sanitize_filename(filename).ok_or_else(|| msg!("Nom de fichier invalide", "Invalid file name"))?;
    if !fname.starts_with("songbook-") || !fname.ends_with(".json") {
        return Err(msg!("Ce n'est pas un recueil.", "This is not a songbook."));
    }
    let bytes = read_file(&dir.join(&fname))?;
    let mut book = parse_songbook(&bytes).map_err(|e| msg!("Recueil invalide : {e}", "Invalid songbook: {e}"))?;
    let name = book.name().unwrap_or_default();
    for s in &mut book.songs {
        for v in &mut s.verses {
            v.vtype = canonical_vtype(&v.vtype).to_string();
        }
    }
    let modified = chrono::Local::now().to_rfc3339_opts(chrono::SecondsFormat::Secs, false);
    let zip = crate::openlyrics::songbook_zip(&book.songs, &name, generator, &modified)?;
    fs::write(dest, zip).map_err(io_text).map_err(|e| msg!("Écriture : {e}", "Write error: {e}"))?;
    Ok(book.songs.len())
}

/// Exporte une Bible en un fichier Zefania XML (`.xml`).
pub fn export_zefania(app: &AppHandle, filename: &str, dest: &str) -> Result<(), String> {
    export_zefania_in(&bibles_dir(app), filename, dest)
}

fn export_zefania_in(dir: &Path, filename: &str, dest: &str) -> Result<(), String> {
    let bytes = read_exportable_bible(dir, filename)?;
    let bible = parse_bible(&bytes)?;
    fs::write(dest, crate::zefania::to_xml(&bible)).map_err(io_text).map_err(|e| msg!("Écriture : {e}", "Write error: {e}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::licensed::{test_key, tests as licensed};
    use crate::storage::test_support::{manifest_path, test_dir};

    /// L'exemple documenté porte l'en-tête du format Verso et s'ajoute tel quel.
    #[test]
    fn examples_carry_the_verso_format_header() {
        // Sous Windows, git peut livrer les exemples avec des fins de ligne CRLF.
        let read = |rel: &str| -> Vec<u8> {
            fs::read(manifest_path(rel)).unwrap().into_iter().filter(|b| *b != b'\r').collect()
        };
        let songs = read("../examples/songbook-abc.vsongs");
        let bible = read("../examples/bible-abc.vbible");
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

    /// Export puis ajout au format Verso, sur les exemples et les contenus fournis
    /// (sous un autre code) : seule la date d'ajout change.
    #[test]
    fn verso_files_round_trip() {
        let dir = test_dir("verso-round-trip");
        let bibles = ["drb", "drr", "lsg"].map(|c| (format!("resources/bibles/bible-{c}.json"), true));
        let songbooks = ["hec", "ref"].map(|c| (format!("resources/songbooks/songbook-{c}.json"), false));
        let examples = [("../examples/bible-abc.vbible".to_string(), true), ("../examples/songbook-abc.vsongs".to_string(), false)];
        for (file, is_bible) in bibles.into_iter().chain(songbooks).chain(examples) {
            // Un champ inconnu et un en-tête resté dans le dossier.
            let mut before: serde_json::Value = serde_json::from_slice(&fs::read(manifest_path(&file)).unwrap()).unwrap();
            let kind = if is_bible { "bibles" } else { "songbooks" };
            let field = if is_bible { "bible_code" } else { "songbook_code" };
            before[field] = "COPIE".into();
            before["langue"] = "fr".into();
            before["format_version"] = 1.into();
            let name = if is_bible { "bible-copie.json" } else { "songbook-copie.json" };
            fs::write(dir.join(name), before.to_string()).unwrap();
            let out = dir.join("export.txt");
            export_content_in(&dir, kind, name, out.to_str().unwrap()).unwrap();
            let text = fs::read_to_string(&out).unwrap();
            assert_eq!(text.matches("\"format_version\"").count(), 1, "{file}");

            let mut after: serde_json::Value = serde_json::from_str(&text).unwrap();
            for value in [&mut before, &mut after] {
                let value = value.as_object_mut().unwrap();
                for key in ["format", "format_version", "songbook_added_at"] {
                    value.remove(key);
                }
                // `author` et `source_number` absents s'écrivent `null`.
                for song in value.get_mut("songs").and_then(|s| s.as_array_mut()).into_iter().flatten() {
                    song.as_object_mut().unwrap().retain(|_, v| !v.is_null());
                }
            }
            assert!(before == after, "{file}");
            fs::remove_file(dir.join(name)).unwrap();
        }
        fs::remove_dir_all(dir).unwrap();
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

    /// Export d'un recueil en `.zip`, puis import dans un nouveau recueil.
    #[test]
    fn openlyrics_import_creates_one_new_songbook() {
        let (dir, out) = (test_dir("ol-dir"), test_dir("ol-out"));
        fs::copy(manifest_path("../examples/songbook-abc.vsongs"), dir.join("songbook-abc.json")).unwrap();
        let zip = out.join("Recueil.ZIP").to_str().unwrap().to_string();
        let count = export_openlyrics_in(&dir, "songbook-abc.json", &zip, "Verso").unwrap();
        for bad in ["bible-abc.json", "songbook-abc.vsongs", "", "../songbook-absent.json"] {
            assert!(export_openlyrics_in(&dir, bad, &zip, "Verso").is_err(), "{bad}");
        }
        let stray = out.join("note.txt").to_str().unwrap().to_string();
        fs::write(&stray, "pas un chant").unwrap();

        let sources = [zip, stray.clone()];
        let import = |sources: &[String], name: &str, code: &str| import_openlyrics_into(&dir, sources, name, code, check_personal);
        for (name, code, reason) in [
            ("", "N", "needs a name"), ("N", " ", "needs a name"), ("N", "é", "unaccented"), ("N", "abc", "already uses"),
            ("N", "A.B.C", "already uses"), ("mon RECUEIL", "N", "already named"), ("N", "HEC", "included with Verso"),
        ] {
            let error = import(&sources, name, code).unwrap_err();
            assert!(error.contains(reason), "{name} / {code} : {error}");
        }
        assert!(import(&[out.join("absent.zip").to_str().unwrap().into()], "N", "N").unwrap_err().contains("not found"));
        let none = import(&[stray], "N", "N").unwrap();
        assert_eq!((none.imported, none.ignored), (0, 1));
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 1, "rien n'est écrit");

        let done = import(&sources, " Nouveau ", " N 1 ").unwrap();
        assert_eq!((done.imported, done.ignored), (count, 1));
        let read = |file: &str| parse_songbook(&fs::read(dir.join(file)).unwrap()).unwrap();
        let (old, new) = (read("songbook-abc.json"), read("songbook-n-1.json"));
        assert_eq!((new.songbook_code.as_deref(), new.songbook_name.as_deref()), (Some("N 1"), Some("Nouveau")));
        assert!(new.songbook_added_at.is_some());
        let sig = |book: &Songbook| -> Vec<_> {
            book.songs.iter().map(|s| (s.title.clone(), s.source_number, s.ccli, s.copyright.clone(), s.verses.iter().map(|v| (v.number, v.text.clone())).collect::<Vec<_>>())).collect()
        };
        assert_eq!(sig(&old), sig(&new));
        fs::remove_dir_all(dir).unwrap();
        fs::remove_dir_all(out).unwrap();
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
