//! Import et export de Bibles au format Zefania XML (schéma zef2005), le format
//! d'échange le plus répandu dans les logiciels de projection libres. Le JSON de
//! Verso reste le format interne : ce module convertit un fichier en `Bible` et
//! une `Bible` en fichier, sans toucher au disque (`storage` s'en charge).
//!
//! Règles :
//! - détection par le contenu (racine `XMLBIBLE` ou `x`), pas par l'extension ;
//! - noms d'éléments et d'attributs insensibles à la casse, DTD tolérée ;
//! - placement positionnel : chapitre `cnumber` à l'index `cnumber-1`, verset
//!   `vnumber` à l'index `vnumber-1`, trous comblés par des vides. Jamais de
//!   renumérotation (la versification française compte les titres de Psaumes) ;
//! - une plage `e` met le texte sur le premier verset et des vides ensuite ; un
//!   `vnumber` en double est concaténé ;
//! - texte des versets : `GRAM`, `STYLE`, `SUP` gardés, `BR` → espace, `NOTE` et
//!   `XREF` retirés ;
//! - noms des livres 1 à 66 tirés d'une table (français par défaut, anglais pour
//!   une langue `en…`), car la recherche par référence s'appuie sur eux.

use std::path::Path;

use roxmltree::{Document, Node, ParsingOptions};

use crate::lang::msg;
use crate::storage::{Bible, BibleBook};

/// Taille maximale lue pour un fichier Zefania : une Bible complète annotée
/// (numéros Strong) pèse quelques dizaines de Mo.
pub const MAX_XML_BYTES: u64 = 64 * 1024 * 1024;

/// Plus grand numéro de chapitre ou de verset accepté (Psaume 119 : 176
/// versets) : un numéro aberrant ne doit pas allouer des millions de cases.
const MAX_NUMBER: usize = 1000;

/// Noms des 66 livres, identiques à ceux de `resources/bibles/bible-lsg.json`.
const BOOKS_FR: [&str; 66] = [
    "Genèse", "Exode", "Lévitique", "Nombres", "Deutéronome", "Josué", "Juges", "Ruth",
    "1 Samuel", "2 Samuel", "1 Rois", "2 Rois", "1 Chroniques", "2 Chroniques", "Esdras",
    "Néhémie", "Esther", "Job", "Psaumes", "Proverbes", "Ecclésiaste", "Cantique", "Ésaïe",
    "Jérémie", "Lamentations", "Ézéchiel", "Daniel", "Osée", "Joël", "Amos", "Abdias", "Jonas",
    "Michée", "Nahoum", "Habacuc", "Sophonie", "Aggée", "Zacharie", "Malachie", "Matthieu",
    "Marc", "Luc", "Jean", "Actes", "Romains", "1 Corinthiens", "2 Corinthiens", "Galates",
    "Éphésiens", "Philippiens", "Colossiens", "1 Thessaloniciens", "2 Thessaloniciens",
    "1 Timothée", "2 Timothée", "Tite", "Philémon", "Hébreux", "Jacques", "1 Pierre",
    "2 Pierre", "1 Jean", "2 Jean", "3 Jean", "Jude", "Apocalypse",
];

const BOOKS_EN: [&str; 66] = [
    "Genesis", "Exodus", "Leviticus", "Numbers", "Deuteronomy", "Joshua", "Judges", "Ruth",
    "1 Samuel", "2 Samuel", "1 Kings", "2 Kings", "1 Chronicles", "2 Chronicles", "Ezra",
    "Nehemiah", "Esther", "Job", "Psalms", "Proverbs", "Ecclesiastes", "Song of Solomon",
    "Isaiah", "Jeremiah", "Lamentations", "Ezekiel", "Daniel", "Hosea", "Joel", "Amos",
    "Obadiah", "Jonah", "Micah", "Nahum", "Habakkuk", "Zephaniah", "Haggai", "Zechariah",
    "Malachi", "Matthew", "Mark", "Luke", "John", "Acts", "Romans", "1 Corinthians",
    "2 Corinthians", "Galatians", "Ephesians", "Philippians", "Colossians",
    "1 Thessalonians", "2 Thessalonians", "1 Timothy", "2 Timothy", "Titus", "Philemon",
    "Hebrews", "James", "1 Peter", "2 Peter", "1 John", "2 John", "3 John", "Jude",
    "Revelation",
];

#[derive(Clone, Copy, PartialEq)]
enum Lang {
    French,
    English,
    Other,
}

fn lang_of(raw: Option<&str>) -> Lang {
    let l = raw.unwrap_or("").trim().to_lowercase();
    if l.is_empty() || l.starts_with("fr") {
        Lang::French
    } else if l.starts_with("en") {
        Lang::English
    } else {
        Lang::Other
    }
}

// ─── Décodage ───────────────────────────────────────────────────────────────

/// Caractères Windows-1252 des octets 0x80 à 0x9F (œ, apostrophe courbe…) ;
/// les cases non définies gardent la valeur Latin-1.
const CP1252_HIGH: [char; 32] = [
    '€', '\u{81}', '‚', 'ƒ', '„', '…', '†', '‡', 'ˆ', '‰', 'Š', '‹', 'Œ', '\u{8D}', 'Ž',
    '\u{8F}', '\u{90}', '‘', '’', '“', '”', '•', '–', '—', '˜', '™', 'š', '›', 'œ', '\u{9D}',
    'ž', 'Ÿ',
];

/// UTF-8 (BOM toléré) ou UTF-16 avec BOM ; à défaut Latin-1, lu comme
/// Windows-1252 (sa variante courante dans les fichiers français).
fn decode(bytes: &[u8]) -> String {
    crate::openlyrics::decode(bytes).unwrap_or_else(|| {
        bytes
            .iter()
            .map(|&b| match b {
                0x80..=0x9F => CP1252_HIGH[(b - 0x80) as usize],
                _ => b as char,
            })
            .collect()
    })
}

// ─── Lecture ────────────────────────────────────────────────────────────────

fn name_is(n: &Node, names: &[&str]) -> bool {
    n.is_element() && names.iter().any(|x| n.tag_name().name().eq_ignore_ascii_case(x))
}

fn attr<'a>(n: &Node<'a, '_>, names: &[&str]) -> Option<&'a str> {
    names.iter().find_map(|x| {
        n.attributes()
            .find(|a| a.name().eq_ignore_ascii_case(x))
            .map(|a| a.value())
    })
}

/// Entier en tête d'un attribut (`"12"`, `" 3a"` → 3) ; `None` si absent, nul ou
/// sans chiffre.
fn number(raw: Option<&str>) -> Option<usize> {
    let digits: String = raw?.trim().chars().take_while(|c| c.is_ascii_digit()).collect();
    digits.parse().ok().filter(|&n| n > 0)
}

fn normalize(s: &str) -> String {
    s.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn non_empty(s: String) -> Option<String> {
    if s.is_empty() {
        None
    } else {
        Some(s)
    }
}

fn plain_text(n: Node) -> String {
    let raw: String = n.descendants().filter(|d| d.is_text()).filter_map(|d| d.text()).collect();
    normalize(&raw)
}

/// Texte d'un verset : on traverse la mise en forme et les annotations
/// grammaticales, on retire notes et renvois.
fn collect_verse(n: Node, buf: &mut String) {
    crate::openlyrics::walk(n, |c| {
        if c.is_text() {
            buf.push_str(c.text().unwrap_or(""));
        } else if name_is(&c, &["BR"]) {
            buf.push(' ');
        }
        !name_is(&c, &["NOTE", "XREF"])
    });
}

/// Place `text` au verset `v` (1-based) d'un chapitre, en comblant les trous ;
/// un verset déjà rempli est complété.
fn put_verse(chapter: &mut Vec<String>, v: usize, text: String) {
    if chapter.len() < v {
        chapter.resize(v, String::new());
    }
    let slot = &mut chapter[v - 1];
    if slot.is_empty() {
        *slot = text;
    } else if !text.is_empty() {
        slot.push(' ');
        slot.push_str(&text);
    }
}

fn parse_book(book: Node) -> Vec<Vec<String>> {
    let mut chapters: Vec<Vec<String>> = Vec::new();
    let mut last_c = 0;
    for ch in book.children().filter(|c| name_is(c, &["CHAPTER", "C"])) {
        let c = number(attr(&ch, &["cnumber"])).unwrap_or(last_c + 1);
        if c > MAX_NUMBER {
            continue;
        }
        last_c = c;
        if chapters.len() < c {
            chapters.resize(c, Vec::new());
        }
        let verses = &mut chapters[c - 1];
        let mut last_v = 0;
        for vn in ch.children().filter(|c| name_is(c, &["VERS", "V"])) {
            let v = number(attr(&vn, &["vnumber", "v"])).unwrap_or(last_v + 1);
            if v > MAX_NUMBER {
                continue;
            }
            let mut raw = String::new();
            collect_verse(vn, &mut raw);
            put_verse(verses, v, normalize(&raw));
            // Plage « 5-7 » : les versets suivants existent, vides.
            let end = number(attr(&vn, &["e"])).filter(|&e| e > v && e <= MAX_NUMBER).unwrap_or(v);
            if verses.len() < end {
                verses.resize(end, String::new());
            }
            last_v = end;
        }
    }
    chapters
}

fn book_name(bnumber: Option<usize>, bname: Option<&str>, lang: Lang, position: usize) -> String {
    let bname = bname.map(normalize).filter(|s| !s.is_empty());
    match bnumber {
        Some(n @ 1..=66) => match lang {
            Lang::French => BOOKS_FR[n - 1].to_string(),
            Lang::English => BOOKS_EN[n - 1].to_string(),
            Lang::Other => bname.unwrap_or_else(|| BOOKS_FR[n - 1].to_string()),
        },
        other => bname.unwrap_or_else(|| {
            let n = other.unwrap_or(position);
            if lang == Lang::English {
                format!("Book {n}")
            } else {
                format!("Livre {n}")
            }
        }),
    }
}

fn is_public_domain(rights: &str) -> bool {
    let r = rights.to_lowercase();
    r.contains("public domain") || r.contains("domaine public")
}

/// Premier candidat utilisable comme code (au moins une lettre ou un chiffre
/// ASCII, pour donner un nom de fichier `bible-<slug>.json` parlant).
fn pick_code(candidates: &[Option<String>]) -> Option<String> {
    candidates
        .iter()
        .flatten()
        .find(|c| c.chars().any(|ch| ch.is_ascii_alphanumeric()))
        .cloned()
}

/// Convertit un fichier Zefania XML en `Bible`. `source_name` (nom ou chemin du
/// fichier) sert de code quand le fichier n'en donne aucun. Renvoie aussi
/// `<identifier>` tel quel, pour proposer un code à l'import.
pub fn parse_full(bytes: &[u8], source_name: &str) -> Result<(Bible, Option<String>), String> {
    if bytes.is_empty() {
        return Err(msg!("Fichier vide ou illisible.", "Empty or unreadable file."));
    }
    if bytes.len() as u64 >= MAX_XML_BYTES {
        return Err(msg!("Fichier trop volumineux.", "The file is too large."));
    }
    let text = decode(bytes);
    let opts = ParsingOptions { allow_dtd: true, ..Default::default() };
    let doc = Document::parse_with_options(&text, opts).map_err(|e| msg!("XML illisible : {e}", "Unreadable XML: {e}"))?;
    let root = doc.root_element();
    if !name_is(&root, &["XMLBIBLE", "X"]) {
        return Err(msg!(
            "Ce fichier n'est pas une Bible au format Zefania XML (élément racine <{}>).",
            "This file is not a Bible in Zefania XML format (root element <{}>).",
            root.tag_name().name()
        ));
    }

    let info = root.children().find(|c| name_is(c, &["INFORMATION"]));
    let field = |name: &str| {
        info.and_then(|i| i.children().find(|c| name_is(c, &[name])))
            .map(plain_text)
            .and_then(non_empty)
    };
    let biblename = attr(&root, &["biblename"]).map(normalize).and_then(non_empty);
    let lang = lang_of(field("language").as_deref());

    let mut raw = Vec::new();
    for b in root.children().filter(|c| name_is(c, &["BIBLEBOOK", "B"])) {
        let chapters = parse_book(b);
        if chapters.iter().all(|c| c.iter().all(String::is_empty)) {
            continue;
        }
        raw.push((number(attr(&b, &["bnumber"])), attr(&b, &["bname"]), chapters));
    }
    // Des fichiers diffusés en ligne portent des `bnumber` en double (Ostervald
    // 1877 de Zefania-Sharp : 1 Samuel et Malachie y sont numérotés 10 et 40).
    // Sur une Bible de 66 livres, l'ordre du document fait alors foi.
    let mut seen = std::collections::HashSet::new();
    let duplicated = raw.iter().filter_map(|r| r.0).any(|n| !seen.insert(n));
    let by_position = duplicated && raw.len() == 66;
    let mut books = Vec::new();
    for (i, (bnumber, bname, chapters)) in raw.into_iter().enumerate() {
        let bnumber = if by_position { Some(i + 1) } else { bnumber };
        let name = book_name(bnumber, bname, lang, i + 1);
        books.push(BibleBook { name, chapters });
    }
    if books.is_empty() {
        return Err(msg!("Aucun verset trouvé dans ce fichier Zefania.", "No verse found in this Zefania file."));
    }

    let stem = Path::new(source_name)
        .file_stem()
        .and_then(|s| s.to_str())
        .map(normalize)
        .and_then(non_empty);
    let identifier = field("identifier");
    let bible_code = pick_code(&[identifier.clone(), biblename.clone(), stem])
        .ok_or_else(|| msg!("Impossible de déduire un code pour cette Bible.", "Cannot work out a code for this Bible."))?;
    let bible = Bible {
        bible_code,
        bible_name: field("title").or(biblename),
        bible_copyright: field("rights").filter(|r| !is_public_domain(r)),
        books,
    };
    Ok((bible, identifier))
}

// ─── Écriture ───────────────────────────────────────────────────────────────

/// Numéro Zefania (1 à 66) d'un livre d'après son nom dans une table.
fn table_number(name: &str, table: &[&str; 66]) -> Option<usize> {
    table.iter().position(|b| *b == name).map(|i| i + 1)
}

/// Écrit une Bible au format Zefania XML (zef2005), lisible par `parse_full`.
/// - langue : `FRE` ou `ENG` seulement si tous les livres portent les noms de
///   la table française ou anglaise (l'import renomme les livres d'après elle) ;
/// - `bnumber` : rang du nom dans cette table, à défaut la position du livre ;
/// - versets vides (trous) omis : l'import les recrée par position.
pub fn to_xml(bible: &Bible) -> String {
    let all_in = |table: &[&str; 66]| bible.books.iter().all(|b| table_number(&b.name, table).is_some());
    let (language, table) = if all_in(&BOOKS_FR) {
        (Some("FRE"), Some(&BOOKS_FR))
    } else if all_in(&BOOKS_EN) {
        (Some("ENG"), Some(&BOOKS_EN))
    } else {
        (None, None)
    };
    let esc = crate::openlyrics::esc;
    let name = bible.bible_name.as_deref().filter(|s| !s.is_empty()).unwrap_or(&bible.bible_code);
    let mut o = String::from("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n");
    o.push_str(&format!(
        "<XMLBIBLE xmlns:xsi=\"http://www.w3.org/2001/XMLSchema-instance\" \
         xsi:noNamespaceSchemaLocation=\"zef2005.xsd\" biblename=\"{}\" type=\"x-bible\" \
         status=\"v\" version=\"1\">\n  <INFORMATION>\n",
        esc(name)
    ));
    if let Some(title) = bible.bible_name.as_deref().filter(|s| !s.is_empty()) {
        o.push_str(&format!("    <title>{}</title>\n", esc(title)));
    }
    o.push_str(&format!("    <identifier>{}</identifier>\n", esc(&bible.bible_code)));
    if let Some(lang) = language {
        o.push_str(&format!("    <language>{lang}</language>\n"));
    }
    if let Some(rights) = bible.bible_copyright.as_deref().filter(|s| !s.is_empty()) {
        o.push_str(&format!("    <rights>{}</rights>\n", esc(rights)));
    }
    o.push_str("  </INFORMATION>\n");
    for (i, book) in bible.books.iter().enumerate() {
        let bnumber = table.and_then(|t| table_number(&book.name, t)).unwrap_or(i + 1);
        o.push_str(&format!("  <BIBLEBOOK bnumber=\"{bnumber}\" bname=\"{}\">\n", esc(&book.name)));
        for (c, verses) in book.chapters.iter().enumerate() {
            o.push_str(&format!("    <CHAPTER cnumber=\"{}\">\n", c + 1));
            for (v, text) in verses.iter().enumerate().filter(|(_, t)| !t.is_empty()) {
                o.push_str(&format!("      <VERS vnumber=\"{}\">{}</VERS>\n", v + 1, esc(text)));
            }
            o.push_str("    </CHAPTER>\n");
        }
        o.push_str("  </BIBLEBOOK>\n");
    }
    o.push_str("</XMLBIBLE>\n");
    o
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse(bytes: &[u8], source_name: &str) -> Result<Bible, String> {
        parse_full(bytes, source_name).map(|(bible, _)| bible)
    }

    fn wrap(info: &str, books: &str) -> String {
        format!(
            r#"<?xml version="1.0" encoding="utf-8"?>
<XMLBIBLE xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" biblename="Test Bible">
<INFORMATION>{info}</INFORMATION>
{books}
</XMLBIBLE>"#
        )
    }

    #[test]
    fn long_form_with_metadata() {
        let xml = wrap(
            "<title>Ma Bible</title><identifier>MB</identifier><language>FRE</language>\
             <rights>© Éditeur, CC BY-NC-ND 4.0</rights>",
            r#"<BIBLEBOOK bnumber="1" bname="Genesis"><CHAPTER cnumber="1">
                 <VERS vnumber="1">Au commencement,
                   Dieu créa.</VERS><VERS vnumber="2">La terre.</VERS>
               </CHAPTER></BIBLEBOOK>"#,
        );
        let b = parse(xml.as_bytes(), "x.xml").unwrap();
        assert_eq!(b.bible_code, "MB");
        assert_eq!(b.bible_name.as_deref(), Some("Ma Bible"));
        assert_eq!(b.bible_copyright.as_deref(), Some("© Éditeur, CC BY-NC-ND 4.0"));
        assert_eq!(b.books[0].name, "Genèse");
        assert_eq!(b.books[0].chapters, vec![vec!["Au commencement, Dieu créa.", "La terre."]]);
    }

    #[test]
    fn short_form_and_case_insensitive_names() {
        let xml = r#"<x biblename="Courte"><information><Rights>Public Domain</Rights></information>
            <b bnumber="43"><c cnumber="1"><v v="1">Au commencement était la Parole.</v></c></b></x>"#;
        let b = parse(xml.as_bytes(), "/tmp/courte.xml").unwrap();
        assert_eq!(b.bible_code, "Courte");
        assert_eq!(b.bible_name.as_deref(), Some("Courte"));
        assert_eq!(b.bible_copyright, None);
        assert_eq!(b.books[0].name, "Jean");
        assert_eq!(b.books[0].chapters[0], vec!["Au commencement était la Parole."]);
    }

    #[test]
    fn range_gaps_and_duplicates_stay_positional() {
        let xml = wrap(
            "",
            r#"<BIBLEBOOK bnumber="19"><CHAPTER cnumber="3">
                 <VERS vnumber="1">Titre.</VERS>
                 <VERS vnumber="2" e="4">Plage.</VERS>
                 <VERS vnumber="7">Sept.</VERS>
                 <VERS vnumber="7">Suite.</VERS>
               </CHAPTER></BIBLEBOOK>"#,
        );
        let b = parse(xml.as_bytes(), "psaumes.xml").unwrap();
        let ch = &b.books[0].chapters;
        assert_eq!(ch.len(), 3);
        assert!(ch[0].is_empty() && ch[1].is_empty());
        assert_eq!(ch[2], vec!["Titre.", "Plage.", "", "", "", "", "Sept. Suite."]);
        assert_eq!(b.bible_code, "Test Bible");
        assert_eq!(b.books[0].name, "Psaumes");
    }

    #[test]
    fn notes_and_xrefs_removed_gram_style_kept() {
        let xml = wrap(
            "",
            r#"<BIBLEBOOK bnumber="1"><CHAPTER cnumber="1"><VERS vnumber="1"><GRAM str="7225">Au
                 <GRAM str="1">commencement</GRAM></GRAM><NOTE type="x-studynote">note</NOTE>,
                 <STYLE css="font-style:italic">Dieu</STYLE><BR/>créa<SUP>a</SUP><XREF fscope="Jn 1:1"/>.
               </VERS></CHAPTER></BIBLEBOOK>"#,
        );
        let b = parse(xml.as_bytes(), "x.xml").unwrap();
        assert_eq!(b.books[0].chapters[0][0], "Au commencement, Dieu créaa.");
    }

    #[test]
    fn deeply_nested_tags_do_not_overflow_the_stack() {
        let n = 200_000;
        let verse = format!(r#"<VERS vnumber="1">a{}b{}c</VERS>"#, "<GRAM>".repeat(n), "</GRAM>".repeat(n));
        let xml = wrap("", &format!(r#"<BIBLEBOOK bnumber="1"><CHAPTER cnumber="1">{verse}</CHAPTER></BIBLEBOOK>"#));
        assert_eq!(parse(xml.as_bytes(), "x.xml").unwrap().books[0].chapters[0][0], "abc");
    }

    #[test]
    fn book_names_follow_language() {
        let books = r#"<BIBLEBOOK bnumber="40" bname="Matthäus"><CHAPTER cnumber="1"><VERS vnumber="1">t</VERS></CHAPTER></BIBLEBOOK>
            <BIBLEBOOK bnumber="70" bname="Tobit"><CHAPTER cnumber="1"><VERS vnumber="1">t</VERS></CHAPTER></BIBLEBOOK>
            <BIBLEBOOK bnumber="71"><CHAPTER cnumber="1"><VERS vnumber="1">t</VERS></CHAPTER></BIBLEBOOK>"#;
        let names = |lang: &str| -> Vec<String> {
            let xml = wrap(&format!("<language>{lang}</language>"), books);
            parse(xml.as_bytes(), "x.xml").unwrap().books.into_iter().map(|b| b.name).collect()
        };
        assert_eq!(names(""), vec!["Matthieu", "Tobit", "Livre 71"]);
        assert_eq!(names("ENG"), vec!["Matthew", "Tobit", "Book 71"]);
        assert_eq!(names("GER"), vec!["Matthäus", "Tobit", "Livre 71"]);
    }

    #[test]
    fn duplicate_bnumbers_on_66_books_follow_document_order() {
        // Comme l'Ostervald 1877 de Zefania-Sharp : 1 Samuel numéroté 10 comme
        // 2 Samuel, Malachie numéroté 40 comme Matthieu.
        let books: String = (1..=66)
            .map(|i| {
                let n = match i { 9 => 10, 39 => 40, n => n };
                format!(r#"<BIBLEBOOK bnumber="{n}"><CHAPTER cnumber="1"><VERS vnumber="1">t</VERS></CHAPTER></BIBLEBOOK>"#)
            })
            .collect();
        let b = parse(wrap("<language>FRE</language>", &books).as_bytes(), "x.xml").unwrap();
        let names: Vec<_> = b.books.iter().map(|x| x.name.as_str()).collect();
        assert_eq!(names[8], "1 Samuel");
        assert_eq!(names[9], "2 Samuel");
        assert_eq!(names[38], "Malachie");
        assert_eq!(names[39], "Matthieu");
        assert_eq!(names[65], "Apocalypse");
    }

    #[test]
    fn latin1_and_dtd_are_accepted() {
        let mut bytes = b"<?xml version=\"1.0\" encoding=\"ISO-8859-1\"?>\n\
            <!DOCTYPE XMLBIBLE [<!ENTITY ndash \"-\">]>\n\
            <XMLBIBLE><BIBLEBOOK bnumber=\"2\"><CHAPTER cnumber=\"1\"><VERS vnumber=\"1\">"
            .to_vec();
        bytes.extend_from_slice(b"Voici les noms des fils d'Isra\xEBl, c\x9Cur &ndash; fin.");
        bytes.extend_from_slice(b"</VERS></CHAPTER></BIBLEBOOK></XMLBIBLE>");
        let b = parse(&bytes, "exode.xml").unwrap();
        assert_eq!(b.books[0].chapters[0][0], "Voici les noms des fils d'Israël, cœur - fin.");
        assert_eq!(b.bible_code, "exode");
    }

    #[test]
    fn utf16_with_bom() {
        let xml = r#"<XMLBIBLE biblename="U16"><BIBLEBOOK bnumber="1"><CHAPTER cnumber="1"><VERS vnumber="1">Genèse</VERS></CHAPTER></BIBLEBOOK></XMLBIBLE>"#;
        let mut bytes = vec![0xFF, 0xFE];
        for u in xml.encode_utf16() {
            bytes.extend_from_slice(&u.to_le_bytes());
        }
        assert_eq!(parse(&bytes, "x.xml").unwrap().books[0].chapters[0][0], "Genèse");
    }

    #[test]
    fn rejects_other_roots_and_empty_bibles() {
        let err = parse(b"<song><title>t</title></song>", "x.xml").unwrap_err();
        assert!(err.contains("Zefania"), "{err}");
        assert!(parse(b"pas du xml", "x.xml").unwrap_err().contains("Unreadable XML"));
        assert!(parse(b"<XMLBIBLE biblename=\"A\"/>", "x.xml").unwrap_err().contains("No verse"));
    }

    #[test]
    fn example_file_matches_bible_example() {
        let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("../examples");
        let xml = std::fs::read(dir.join("zefania-abc.xml")).unwrap();
        let json = std::fs::read(dir.join("bible-abc.vbible")).unwrap();
        let from_xml = parse(&xml, "zefania-abc.xml").unwrap();
        let expected: Bible = serde_json::from_slice(&json).unwrap();
        assert_eq!(serde_json::to_value(&from_xml).unwrap(), serde_json::to_value(&expected).unwrap());
    }

    #[test]
    fn export_round_trips_example() {
        let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("../examples");
        let json = std::fs::read(dir.join("bible-abc.vbible")).unwrap();
        let bible: Bible = serde_json::from_slice(&json).unwrap();
        let xml = to_xml(&bible);
        assert!(xml.contains("<language>FRE</language>"), "{xml}");
        let back = parse(xml.as_bytes(), "x.xml").unwrap();
        assert_eq!(serde_json::to_value(&back).unwrap(), serde_json::to_value(&bible).unwrap());
    }

    #[test]
    fn export_escapes_and_keeps_gaps() {
        let bible = Bible {
            bible_code: "T&C".into(),
            bible_name: Some("Bible \"A & B\"".into()),
            bible_copyright: None,
            books: vec![BibleBook {
                name: "Jean".into(),
                chapters: vec![vec!["a < b".into(), String::new(), "c".into()]],
            }],
        };
        let xml = to_xml(&bible);
        assert!(xml.contains("bnumber=\"43\""), "{xml}");
        assert!(!xml.contains("<rights>"), "{xml}");
        let back = parse(xml.as_bytes(), "x.xml").unwrap();
        assert_eq!(back.bible_code, "T&C");
        assert_eq!(back.bible_name.as_deref(), Some("Bible \"A & B\""));
        assert_eq!(back.books[0].chapters[0], vec!["a < b", "", "c"]);
    }
}
