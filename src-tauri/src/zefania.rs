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

use std::collections::HashSet;
use std::path::Path;

use roxmltree::{Document, Node, ParsingOptions};

use crate::lang::msg;
use crate::openlyrics::normalize;
use crate::storage::{Bible, BibleBook, Extra};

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
/// grammaticales, on retire notes, renvois, titres et introductions.
fn collect_verse(n: Node, buf: &mut String) {
    crate::openlyrics::walk(n, |c| {
        if c.is_text() {
            buf.push_str(c.text().unwrap_or(""));
        } else if name_is(&c, &["BR"]) {
            buf.push(' ');
        }
        !name_is(&c, &["NOTE", "XREF", "CAPTION", "PROLOG"])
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
    let text = crate::openlyrics::decode(bytes);
    let opts = ParsingOptions { allow_dtd: true, ..Default::default() };
    let doc = Document::parse_with_options(&text, opts).map_err(|e| {
        let row = e.pos().row;
        msg!("XML illisible, ligne {row} ({e}).", "Unreadable XML, line {row} ({e}).")
    })?;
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
    // Ailleurs, le `bname` départage ces livres ; à défaut, un rang : un livre se
    // lit par son nom, deux livres homonymes en cacheraient un.
    let mut seen = HashSet::new();
    let duplicated: HashSet<usize> = raw.iter().filter_map(|r| r.0).filter(|n| !seen.insert(*n)).collect();
    let by_position = !duplicated.is_empty() && raw.len() == 66;
    let mut books: Vec<BibleBook> = Vec::new();
    let mut names = HashSet::new();
    for (i, (bnumber, bname, chapters)) in raw.into_iter().enumerate() {
        let base = match bnumber {
            _ if by_position => book_name(Some(i + 1), bname, lang, i + 1),
            Some(n) if duplicated.contains(&n) => book_name(bnumber, bname, Lang::Other, i + 1),
            _ => book_name(bnumber, bname, lang, i + 1),
        };
        let mut name = base.clone();
        let mut rank = 2;
        while !names.insert(name.clone()) {
            name = format!("{base} ({rank})");
            rank += 1;
        }
        books.push(BibleBook { name, chapters, extra: Extra::new() });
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
        extra: Extra::new(),
    };
    Ok((bible, identifier))
}

// ─── Écriture ───────────────────────────────────────────────────────────────

/// Numéro Zefania (1 à 66) d'un livre d'après son nom dans une table.
fn table_number(name: &str, table: &[&str; 66]) -> Option<usize> {
    table.iter().position(|b| *b == name).map(|i| i + 1)
}

/// Écrit une Bible au format Zefania XML (zef2005), lisible par `parse_full`.
/// - langue : `FRE` ou `ENG` si tous les livres portent les noms de la table
///   française ou anglaise (l'import renomme les livres d'après elle) ; sinon
///   `UND` (indéterminée), qui fait garder les noms du fichier ;
/// - `bnumber` : rang du nom dans l'une des deux tables ; pour un autre nom, la
///   position du livre dans une Bible de 66 livres, sinon un numéro après 66, pour
///   ne pas le faire passer pour un autre ;
/// - versets vides (trous) omis, sauf le dernier d'un chapitre : l'import recrée
///   les autres par position.
pub fn to_xml(bible: &Bible) -> String {
    let all_in = |table: &[&str; 66]| bible.books.iter().all(|b| table_number(&b.name, table).is_some());
    let (language, table) = if all_in(&BOOKS_FR) {
        ("FRE", Some(&BOOKS_FR))
    } else if all_in(&BOOKS_EN) {
        ("ENG", Some(&BOOKS_EN))
    } else {
        ("UND", None)
    };
    let mut extra = 66;
    let mut book_number = |position: usize, name: &str| match table {
        Some(table) => table_number(name, table).unwrap_or(position),
        None if bible.books.len() == 66 => position,
        None => table_number(name, &BOOKS_FR).or_else(|| table_number(name, &BOOKS_EN)).unwrap_or_else(|| {
            extra += 1;
            extra
        }),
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
    o.push_str(&format!("    <language>{language}</language>\n"));
    if let Some(rights) = bible.bible_copyright.as_deref().filter(|s| !s.is_empty()) {
        o.push_str(&format!("    <rights>{}</rights>\n", esc(rights)));
    }
    o.push_str("  </INFORMATION>\n");
    for (i, book) in bible.books.iter().enumerate() {
        let bnumber = book_number(i + 1, &book.name);
        o.push_str(&format!("  <BIBLEBOOK bnumber=\"{bnumber}\" bname=\"{}\">\n", esc(&book.name)));
        for (c, verses) in book.chapters.iter().enumerate() {
            o.push_str(&format!("    <CHAPTER cnumber=\"{}\">\n", c + 1));
            for (v, text) in verses.iter().enumerate().filter(|(v, t)| !t.is_empty() || v + 1 == verses.len()) {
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
    fn non_breaking_spaces_are_kept() {
        let text = "Il dit\u{a0}: «\u{202f}Oui\u{202f}»";
        let xml = wrap("", &format!(r#"<BIBLEBOOK bnumber="1"><CHAPTER cnumber="1"><VERS vnumber="1"> {text}
            fin </VERS></CHAPTER></BIBLEBOOK>"#));
        assert_eq!(parse(xml.as_bytes(), "x.xml").unwrap().books[0].chapters[0][0], format!("{text} fin"));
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

    /// Un livre se lit par son nom : aucun ne doit en cacher un autre.
    #[test]
    fn duplicate_books_keep_distinct_names() {
        let book = |attrs: &str| format!(r#"<BIBLEBOOK {attrs}><CHAPTER cnumber="1"><VERS vnumber="1">t</VERS></CHAPTER></BIBLEBOOK>"#);
        let xml = wrap("", &[book(r#"bnumber="10" bname="1 Samuel""#), book(r#"bnumber="10" bname="2 Samuel""#),
            book(r#"bnumber="43""#), book(r#"bnumber="43""#), book(r#"bnumber="1" bname="Genesis""#)].concat());
        let names: Vec<_> = parse(xml.as_bytes(), "x.xml").unwrap().books.into_iter().map(|b| b.name).collect();
        assert_eq!(names, ["1 Samuel", "2 Samuel", "Jean", "Jean (2)", "Genèse"]);
    }

    #[test]
    fn odd_numbers_and_inner_titles() {
        let xml = wrap("", r#"<BIBLEBOOK bnumber="1"><PROLOG>p</PROLOG><CHAPTER cnumber="x"><CAPTION vref="1">Titre</CAPTION>
            <VERS vnumber="x">a<CAPTION>Titre</CAPTION> suite</VERS><VERS>b</VERS><VERS vnumber="0">c</VERS>
            <VERS vnumber="99999">perdu</VERS><VERS vnumber="5-6">e</VERS></CHAPTER><CHAPTER cnumber="99999"/></BIBLEBOOK>"#);
        let book = parse(xml.as_bytes(), "x.xml").unwrap().books.remove(0);
        assert_eq!(book.chapters, [["a suite", "b", "c", "", "e"]]);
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
        let mut expected: Bible = serde_json::from_slice(&json).unwrap();
        expected.extra.clear(); // en-tête du format Verso
        assert_eq!(serde_json::to_value(&from_xml).unwrap(), serde_json::to_value(&expected).unwrap());
    }

    #[test]
    fn export_round_trips_example() {
        let dir = Path::new(env!("CARGO_MANIFEST_DIR")).join("../examples");
        let json = std::fs::read(dir.join("bible-abc.vbible")).unwrap();
        let mut bible: Bible = serde_json::from_slice(&json).unwrap();
        bible.extra.clear(); // en-tête du format Verso
        let xml = to_xml(&bible);
        assert!(xml.contains("<language>FRE</language>"), "{xml}");
        let back = parse(xml.as_bytes(), "x.xml").unwrap();
        assert_eq!(serde_json::to_value(&back).unwrap(), serde_json::to_value(&bible).unwrap());
    }

    /// Bible d'une autre langue, incomplète ou avec des livres hors des 66 : noms,
    /// ordre et nombre de versets sont conservés.
    #[test]
    fn export_round_trips_other_book_names() {
        let german: Vec<String> = (1..=66).map(|n| format!("Buch {n}")).collect();
        let german: Vec<&str> = german.iter().map(String::as_str).collect();
        for names in [vec!["Matthäus", "Markus"], vec!["Néhémie", "Tobit", "Esther", "Judith"], vec!["Genèse", "Exodus"], german] {
            let books: Vec<_> = names.iter().map(|name| serde_json::json!({ "name": name, "chapters": [[], ["a", "", "b", ""]] })).collect();
            let bible: Bible = serde_json::from_value(serde_json::json!({ "bible_code": "X", "bible_name": "Test", "books": books })).unwrap();
            let xml = to_xml(&bible);
            let back = parse(xml.as_bytes(), "x.xml").unwrap();
            assert_eq!(serde_json::to_value(&back).unwrap(), serde_json::to_value(&bible).unwrap());
            if names.len() == 4 {
                let numbers: Vec<_> = xml.split("bnumber=\"").skip(1).map(|s| s.split('"').next().unwrap()).collect();
                assert_eq!(numbers, ["16", "67", "17", "68"]);
            }
        }
    }

    /// Bibles fournies avec Verso : export puis import à l'identique.
    #[test]
    fn provided_bibles_round_trip() {
        for code in ["drb", "drr", "lsg"] {
            let path = Path::new(env!("CARGO_MANIFEST_DIR")).join(format!("resources/bibles/bible-{code}.json"));
            let bible: Bible = serde_json::from_slice(&std::fs::read(path).unwrap()).unwrap();
            let back = parse(to_xml(&bible).as_bytes(), "x.xml").unwrap();
            assert!(serde_json::to_value(&back).unwrap() == serde_json::to_value(&bible).unwrap(), "{code}");
        }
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
                extra: Extra::new(),
            }],
            extra: Extra::new(),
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
