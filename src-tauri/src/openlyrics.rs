//! Passerelle OpenLyrics (format 0.9, https://docs.openlyrics.org) : lecture de
//! fichiers `.xml` (un chant par fichier, éventuellement réunis dans une archive
//! `.zip`) vers le modèle de Verso, et écriture d'un recueil en archive `.zip`
//! d'un fichier OpenLyrics par chant. Le JSON de Verso reste le format interne :
//! ce module ne touche à aucun fichier de l'app, `storage` s'en charge.
//!
//! Règles (validées avec l'utilisateur) :
//! - un seul recueil de destination, première langue seulement ;
//! - `<verseOrder>` suivi à l'import (une section répétée est recopiée, comme
//!   dans les recueils existants) ; sans `<verseOrder>`, ordre du fichier ;
//! - numéro (`source_number`) repris de `<songbook entry>` seulement si c'est un
//!   entier libre ; sinon chant sans numéro ;
//! - accords, commentaires et propriétés non gérées (thèmes, tonalité…) retirés ;
//! - à l'export, `<verseOrder>` est écrit et une section répétée ne l'est qu'une fois.

use std::collections::{HashMap, HashSet};
use std::fs;
use std::io::{Cursor, Read, Write};
use std::path::Path;

use roxmltree::Node;

use crate::lang::msg;
use crate::storage::{io_text, Extra, Song, Verse};

const NS: &str = "http://openlyrics.info/namespace/2009/song";

/// Taille maximale lue pour un fichier OpenLyrics (un chant pèse quelques Ko) :
/// protège contre une archive piégée qui se décompresserait à l'infini.
const MAX_XML_BYTES: u64 = 8 * 1024 * 1024;

/// Taille maximale de tous les fichiers d'un import, une fois décompressés (des
/// dizaines de milliers de chants) : ils tiennent ensemble en mémoire.
const MAX_TOTAL_BYTES: u64 = 256 * 1024 * 1024;

/// Chant lu dans un fichier OpenLyrics, avant rattachement au recueil.
#[derive(Debug, Clone)]
pub struct ParsedSong {
    pub title: String,
    pub authors: Vec<String>,
    pub copyright: Option<String>,
    pub ccli: Option<u64>,
    /// `<songbook name entry>` dans l'ordre du fichier.
    pub songbooks: Vec<(String, Option<String>)>,
    /// Sections déjà ordonnées (verseOrder suivi), première langue seulement.
    pub verses: Vec<Verse>,
}

/// Fichier source à analyser : nom (pour le tri) et contenu brut.
pub struct SourceDoc {
    pub name: String,
    pub bytes: Vec<u8>,
}

/// Résultat d'une conversion : chants prêts à écrire et fichiers ignorés
/// (XML illisible ou qui n'est pas un chant OpenLyrics).
pub struct Converted {
    pub songs: Vec<Song>,
    pub ignored: usize,
}

// ─── Lecture ────────────────────────────────────────────────────────────────

fn is_el(n: &Node, name: &str) -> bool {
    n.is_element()
        && n.tag_name().name() == name
        && matches!(n.tag_name().namespace(), None | Some(NS))
}

fn child<'a, 'i>(n: Node<'a, 'i>, name: &str) -> Option<Node<'a, 'i>> {
    n.children().find(|c| is_el(c, name))
}

fn children<'a, 'i>(n: Node<'a, 'i>, name: &'a str) -> impl Iterator<Item = Node<'a, 'i>> + 'a {
    n.children().filter(move |c| is_el(c, name))
}

/// Réduit chaque suite de blancs XML à une espace. Les espaces insécables
/// (« Jésus ! ») sont gardées : elles évitent un signe seul en début de ligne.
pub(crate) fn normalize(s: &str) -> String {
    let words: Vec<&str> = s.split(|c: char| c.is_ascii_whitespace()).filter(|w| !w.is_empty()).collect();
    words.join(" ").trim().to_string()
}

/// Texte d'un élément simple (titre, auteur…), espaces normalisés.
fn plain_text(n: Node) -> String {
    let raw: String = n
        .descendants()
        .filter(|d| d.is_text())
        .filter_map(|d| d.text())
        .collect();
    normalize(&raw)
}

fn non_empty(s: String) -> Option<String> {
    if s.is_empty() {
        None
    } else {
        Some(s)
    }
}

/// Caractères Windows-1252 des octets 0x80 à 0x9F (œ, apostrophe courbe…) ;
/// les cases non définies gardent la valeur Latin-1.
const CP1252_HIGH: [char; 32] = [
    '€', '\u{81}', '‚', 'ƒ', '„', '…', '†', '‡', 'ˆ', '‰', 'Š', '‹', 'Œ', '\u{8D}', 'Ž',
    '\u{8F}', '\u{90}', '‘', '’', '“', '”', '•', '–', '—', '˜', '™', 'š', '›', 'œ', '\u{9D}',
    'ž', 'Ÿ',
];

/// Décode un fichier XML : UTF-8 (BOM toléré) ou UTF-16 avec BOM ; à défaut
/// Latin-1, lu comme Windows-1252 (sa variante courante dans les fichiers français).
pub(crate) fn decode(bytes: &[u8]) -> String {
    decode_unicode(bytes).unwrap_or_else(|| {
        bytes
            .iter()
            .map(|&b| match b {
                0x80..=0x9F => CP1252_HIGH[(b - 0x80) as usize],
                _ => b as char,
            })
            .collect()
    })
}

/// Décode un fichier UTF-8 (BOM toléré) ou UTF-16 avec BOM.
pub(crate) fn decode_unicode(bytes: &[u8]) -> Option<String> {
    if let Some(rest) = bytes.strip_prefix(&[0xEF, 0xBB, 0xBF]) {
        return String::from_utf8(rest.to_vec()).ok();
    }
    let utf16 = |rest: &[u8], le: bool| {
        let units: Vec<u16> = rest
            .chunks_exact(2)
            .map(|c| if le { u16::from_le_bytes([c[0], c[1]]) } else { u16::from_be_bytes([c[0], c[1]]) })
            .collect();
        String::from_utf16(&units).ok()
    };
    if let Some(rest) = bytes.strip_prefix(&[0xFF, 0xFE]) {
        return utf16(rest, true);
    }
    if let Some(rest) = bytes.strip_prefix(&[0xFE, 0xFF]) {
        return utf16(rest, false);
    }
    String::from_utf8(bytes.to_vec()).ok()
}

/// Parcourt les descendants de `n` dans l'ordre du document ; `visit` dit s'il
/// faut entrer dans l'élément. Sans récursion : un fichier aux balises très
/// imbriquées déborderait la pile, ce qui arrête l'app.
pub(crate) fn walk<'a, 'i>(n: Node<'a, 'i>, mut visit: impl FnMut(Node<'a, 'i>) -> bool) {
    let mut next = n.first_child();
    while let Some(c) = next {
        let inside = if visit(c) { c.first_child() } else { None };
        next = inside.or_else(|| {
            let mut up = c;
            while up != n {
                if let Some(sibling) = up.next_sibling() {
                    return Some(sibling);
                }
                up = up.parent()?;
            }
            None
        });
    }
}

/// Ajoute le texte d'un nœud `<lines>` au tampon. Les sauts de ligne sont donnés
/// par `<br/>` ; les accords (`<chord>`, qui peuvent envelopper des paroles en
/// 0.9) et les balises de mise en forme (`<tag>`) sont traversés pour garder les
/// paroles, les `<comment>` sont retirés.
fn collect_lines(n: Node, has_br: bool, buf: &mut String) {
    walk(n, |c| {
        if c.is_text() {
            let t = c.text().unwrap_or("");
            if has_br {
                // Avec des <br/>, un retour à la ligne brut et l'indentation qui
                // le suit ne sont que de la mise en page du fichier (XML
                // indenté) : ils valent une espace. Les suites d'espaces sans
                // retour à la ligne (alignement voulu) sont gardées.
                buf.push_str(&collapse_newline_runs(t));
            } else {
                buf.extend(t.chars().filter(|&ch| ch != '\r'));
            }
        } else if c.is_element() {
            match c.tag_name().name() {
                "br" => buf.push('\n'),
                "comment" => return false,
                _ => {}
            }
        }
        true
    });
}

/// Remplace chaque suite de blancs contenant un retour à la ligne par une
/// seule espace ; les autres caractères sont gardés tels quels.
fn collapse_newline_runs(t: &str) -> String {
    let mut out = String::with_capacity(t.len());
    let mut run = String::new();
    for ch in t.chars() {
        if ch.is_whitespace() {
            run.push(ch);
            continue;
        }
        if !run.is_empty() {
            if run.contains(['\n', '\r']) {
                out.push(' ');
            } else {
                out.push_str(&run);
            }
            run.clear();
        }
        out.push(ch);
    }
    if run.contains(['\n', '\r']) {
        out.push(' ');
    } else {
        out.push_str(&run);
    }
    out
}

/// Texte d'un `<lines>` : une ligne par `<br/>`. Un fichier sans aucun `<br/>`
/// qui passe à la ligne dans le texte (export non conforme) garde ses lignes.
fn lines_text(lines: Node) -> String {
    let has_br = lines.descendants().any(|d| d.is_element() && d.tag_name().name() == "br");
    let mut buf = String::new();
    collect_lines(lines, has_br, &mut buf);
    buf.split('\n')
        .map(str::trim)
        .filter(|l| !l.is_empty())
        .map(str::to_string)
        .collect::<Vec<_>>()
        .join("\n")
}

/// Type et numéro Verso d'un nom de section OpenLyrics (`v1`, `c`, `p2`, `e`…).
/// Les noms libres de la version 0.8 (`chorus`, `bridge`…) sont rattachés par
/// leur initiale ; une initiale inconnue donne `other`.
pub fn verse_kind(name: &str) -> (&'static str, Option<i64>) {
    let lower = name.trim().to_lowercase();
    let mut chars = lower.chars();
    let vtype = match chars.next() {
        Some('v') => "verse",
        Some('c') => "chorus",
        Some('p') => "prechorus",
        Some('b') => "bridge",
        Some('i') => "intro",
        Some('e') => "outro",
        Some('m') => "middle",
        Some('s') => "solo",
        _ => "other",
    };
    let number = if vtype == "verse" {
        let digits: String = chars.take_while(|c| c.is_ascii_digit()).collect();
        digits.parse::<i64>().ok().filter(|n| *n > 0)
    } else {
        None
    };
    (vtype, number)
}

/// Lit un chant OpenLyrics. Erreur si le XML est illisible ou si ce n'est pas
/// un chant (racine `<song>`, un titre et au moins une section non vide).
pub fn parse_song(xml: &str) -> Result<ParsedSong, String> {
    let opts = roxmltree::ParsingOptions { allow_dtd: true, ..Default::default() };
    let doc = roxmltree::Document::parse_with_options(xml, opts).map_err(|e| msg!("XML illisible : {e}", "Unreadable XML: {e}"))?;
    let root = doc.root_element();
    if !is_el(&root, "song") {
        return Err(msg!("Ce n'est pas un chant OpenLyrics.", "This is not an OpenLyrics song."));
    }
    let props = child(root, "properties");

    let title = props
        .and_then(|p| child(p, "titles"))
        .into_iter()
        .flat_map(|t| children(t, "title"))
        .map(plain_text)
        .find(|t| !t.is_empty())
        .ok_or_else(|| msg!("Chant sans titre.", "The song has no title."))?;

    let mut authors: Vec<String> = Vec::new();
    for a in props
        .and_then(|p| child(p, "authors"))
        .into_iter()
        .flat_map(|a| children(a, "author"))
    {
        let name = plain_text(a);
        if !name.is_empty() && !authors.contains(&name) {
            authors.push(name);
        }
    }

    let copyright = props.and_then(|p| child(p, "copyright")).map(plain_text).and_then(non_empty);
    let ccli = props
        .and_then(|p| child(p, "ccliNo"))
        .map(plain_text)
        .and_then(|s| s.parse::<u64>().ok())
        .filter(|n| *n > 0);

    let songbooks = props
        .and_then(|p| child(p, "songbooks"))
        .into_iter()
        .flat_map(|s| children(s, "songbook"))
        .filter_map(|s| {
            let name = s.attribute("name")?.trim().to_string();
            let entry = s.attribute("entry").map(|e| e.trim().to_string());
            Some((name, entry))
        })
        .collect();

    let order: Vec<String> = props
        .and_then(|p| child(p, "verseOrder"))
        .map(plain_text)
        .map(|s| s.split_whitespace().map(|t| t.to_lowercase()).collect())
        .unwrap_or_default();

    // Sections de la première langue rencontrée (lang + translit du premier
    // <verse>) : un fichier multilingue répète chaque section par langue.
    let all: Vec<Node> = child(root, "lyrics")
        .into_iter()
        .flat_map(|l| children(l, "verse"))
        .collect();
    let first_lang = all.first().map(|v| (v.attribute("lang"), v.attribute("translit")));
    let mut sections: Vec<(String, Verse)> = Vec::new();
    for v in all {
        if Some((v.attribute("lang"), v.attribute("translit"))) != first_lang {
            continue;
        }
        let text = children(v, "lines")
            .map(lines_text)
            .filter(|t| !t.is_empty())
            .collect::<Vec<_>>()
            .join("\n");
        if text.is_empty() {
            continue;
        }
        let name = v.attribute("name").unwrap_or("").trim().to_lowercase();
        let (vtype, number) = verse_kind(&name);
        sections.push((name, Verse { vtype: vtype.to_string(), number, text, extra: Extra::new() }));
    }
    if sections.is_empty() {
        return Err(msg!("Chant sans paroles.", "The song has no lyrics."));
    }

    let verses = apply_order(&sections, &order);
    Ok(ParsedSong { title, authors, copyright, ccli, songbooks, verses })
}

/// Applique `<verseOrder>` : chaque nom cité ajoute la section correspondante,
/// répétitions comprises. Un nom sans section exacte reprend ses parties
/// (`v1` → `v1a`, `v1b`) ; un nom inconnu (instrument…) est ignoré. Sans ordre
/// exploitable, l'ordre du fichier est gardé tel quel.
fn apply_order(sections: &[(String, Verse)], order: &[String]) -> Vec<Verse> {
    let mut out: Vec<Verse> = Vec::new();
    for token in order {
        let exact: Vec<&Verse> = sections.iter().filter(|(n, _)| n == token).map(|(_, v)| v).collect();
        if !exact.is_empty() {
            out.extend(exact.into_iter().cloned());
            continue;
        }
        out.extend(
            sections
                .iter()
                .filter(|(n, _)| {
                    n.strip_prefix(token.as_str())
                        .map(|rest| rest.len() == 1 && rest.chars().all(|c| c.is_ascii_lowercase()))
                        .unwrap_or(false)
                })
                .map(|(_, v)| v.clone()),
        );
    }
    if out.is_empty() {
        sections.iter().map(|(_, v)| v.clone()).collect()
    } else {
        out
    }
}

/// Numéro libre d'une entrée de recueil : entier positif sans autre caractère.
fn entry_number(entry: Option<&str>) -> Option<i64> {
    let e = entry?.trim();
    if e.is_empty() || !e.chars().all(|c| c.is_ascii_digit()) {
        return None;
    }
    e.parse::<i64>().ok().filter(|n| *n > 0)
}

/// Convertit les fichiers lus en chants du recueil `code`. Le numéro vient du
/// `<songbook>` portant le nom du recueil de destination, sinon du premier ; un
/// numéro déjà pris par un chant précédent de l'import est abandonné.
pub fn convert(docs: Vec<SourceDoc>, book_name: &str, code: &str) -> Converted {
    let mut docs = docs;
    docs.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    let wanted = book_name.trim().to_lowercase();
    let mut used: HashSet<i64> = HashSet::new();
    let mut songs: Vec<Song> = Vec::new();
    let mut ignored = 0;
    for doc in docs {
        let Ok(parsed) = parse_song(&decode(&doc.bytes)) else {
            ignored += 1;
            continue;
        };
        let book = parsed
            .songbooks
            .iter()
            .find(|(n, _)| n.to_lowercase() == wanted)
            .or_else(|| parsed.songbooks.first());
        let number = entry_number(book.and_then(|(_, e)| e.as_deref())).filter(|n| used.insert(*n));
        songs.push(Song {
            id: 0,
            title: parsed.title,
            author: non_empty(parsed.authors.join(", ")),
            copyright: parsed.copyright,
            ccli: parsed.ccli,
            songbook_code: Some(code.to_string()),
            source_number: number,
            verses: parsed.verses,
            file: String::new(),
            extra: Extra::new(),
        });
    }
    // Chants numérotés d'abord, dans l'ordre des numéros ; les autres ensuite,
    // dans l'ordre des fichiers (tri stable).
    songs.sort_by_key(|s| (s.source_number.is_none(), s.source_number));
    Converted { songs, ignored }
}

/// Lit les fichiers choisis : `.zip` (toutes les entrées `.xml`, sous-dossiers
/// compris) ou fichier XML direct.
pub fn read_sources(paths: &[String]) -> Result<Vec<SourceDoc>, String> {
    let mut left = MAX_TOTAL_BYTES;
    let mut out = Vec::new();
    for p in paths {
        let path = Path::new(p);
        let display = path.file_name().and_then(|n| n.to_str()).unwrap_or(p).to_string();
        let is_zip = display.to_lowercase().ends_with(".zip");
        let file = fs::File::open(path).map_err(io_text).map_err(|e| msg!("Lecture de {display} : {e}", "Cannot read {display}: {e}"))?;
        if is_zip {
            read_zip(file, &display, &mut left, &mut out)?;
        } else {
            let mut bytes = Vec::new();
            file.take(MAX_XML_BYTES)
                .read_to_end(&mut bytes)
                .map_err(io_text)
                .map_err(|e| msg!("Lecture de {display} : {e}", "Cannot read {display}: {e}"))?;
            spend(&mut left, bytes.len())?;
            out.push(SourceDoc { name: p.clone(), bytes });
        }
    }
    Ok(out)
}

/// Décompte `read` octets de ce que l'import peut encore lire.
fn spend(left: &mut u64, read: usize) -> Result<(), String> {
    *left = left.checked_sub(read as u64).ok_or_else(|| {
        msg!("Les fichiers sont trop volumineux une fois décompressés.", "The files are too large once uncompressed.")
    })?;
    Ok(())
}

/// Ajoute à `out` les fichiers `.xml` d'une archive. Les autres (images, notes…)
/// ne sont pas ouverts ; un XML chiffré ou abîmé est rendu vide, donc compté
/// comme ignoré à la conversion, sans faire échouer les autres.
fn read_zip<R: Read + std::io::Seek>(
    reader: R,
    display: &str,
    left: &mut u64,
    out: &mut Vec<SourceDoc>,
) -> Result<(), String> {
    let mut archive =
        zip::ZipArchive::new(reader).map_err(|_| {
            msg!("{display} n'est pas une archive .zip valable, ou elle est incomplète.", "{display} is not a valid .zip archive, or it is incomplete.")
        })?;
    for i in 0..archive.len() {
        let name = archive.name_for_index(i).unwrap_or_default().to_string();
        let hidden = name
            .split(['/', '\\'])
            .any(|part| (part.starts_with('.') && part != "." && part != "..") || part == "__MACOSX");
        if hidden || !name.to_lowercase().ends_with(".xml") {
            continue;
        }
        let mut bytes = Vec::new();
        let read = archive.by_index(i).map(|entry| entry.take(MAX_XML_BYTES).read_to_end(&mut bytes));
        if !matches!(read, Ok(Ok(_))) {
            bytes.clear();
        }
        spend(left, bytes.len())?;
        out.push(SourceDoc { name: format!("{display}/{name}"), bytes });
    }
    Ok(())
}

// ─── Écriture ───────────────────────────────────────────────────────────────

pub(crate) fn esc(s: &str) -> String {
    let mut o = String::with_capacity(s.len());
    for c in s.chars() {
        match c {
            '&' => o.push_str("&amp;"),
            '<' => o.push_str("&lt;"),
            '>' => o.push_str("&gt;"),
            '"' => o.push_str("&quot;"),
            // Caractères de contrôle interdits en XML 1.0 (hors tab/LF/CR).
            c if (c as u32) < 0x20 && !matches!(c, '\t' | '\n' | '\r') => {}
            '\u{FFFE}' | '\u{FFFF}' => {}
            c => o.push(c),
        }
    }
    o
}

/// Initiale OpenLyrics d'un type Verso. `middle` et `solo` n'existent en 0.9
/// que comme noms de parties instrumentales (`<instrument>`, sans paroles) : le
/// schéma les refuse pour `<verse>`, ils sont donc écrits en `o` (other).
fn type_prefix(vtype: &str) -> char {
    match crate::storage::canonical_vtype(vtype) {
        "verse" => 'v',
        "chorus" => 'c',
        "prechorus" => 'p',
        "bridge" => 'b',
        "intro" => 'i',
        "outro" => 'e',
        _ => 'o',
    }
}

/// Noms OpenLyrics des sections d'un chant : une section identique (même type,
/// même numéro de strophe, même texte) réutilise le nom de la première. Les
/// strophes gardent leur numéro (`v1`, `v2`…) ; plusieurs textes sous un même
/// numéro en deviennent les parties (`v1a`, `v1b`), et une strophe sans numéro
/// prend le premier libre. Pour les autres types, une seule section distincte
/// s'écrit sans numéro (`c`), plusieurs sont numérotées (`c1`, `c2`),
/// conformément au motif du schéma 0.9.
fn section_names(verses: &[Verse]) -> (Vec<String>, Vec<(String, usize)>) {
    let key = |v: &Verse| {
        let p = type_prefix(&v.vtype);
        let n = v.number.filter(|n| p == 'v' && *n > 0);
        (p, n, v.text.clone())
    };
    // Sections distinctes par initiale, dans l'ordre d'apparition.
    let mut distinct: Vec<((char, Option<i64>, String), usize)> = Vec::new();
    for (i, v) in verses.iter().enumerate() {
        let k = key(v);
        if !distinct.iter().any(|(d, _)| *d == k) {
            distinct.push((k, i));
        }
    }
    let mut per_prefix: HashMap<char, usize> = HashMap::new();
    let mut per_number: HashMap<i64, usize> = HashMap::new();
    for ((p, n, _), _) in &distinct {
        *per_prefix.entry(*p).or_default() += 1;
        if let Some(n) = n {
            *per_number.entry(*n).or_default() += 1;
        }
    }
    let mut next_free = 0;
    let mut parts: HashMap<i64, u8> = HashMap::new();
    let mut counters: HashMap<char, i64> = HashMap::new();
    let mut names: HashMap<(char, Option<i64>, String), String> = HashMap::new();
    let mut unique: Vec<(String, usize)> = Vec::new();
    for (k, first) in &distinct {
        let (p, n, _) = k;
        let part = n.map(|n| parts.entry(n).or_default());
        let name = if *p == 'v' {
            match (*n, part) {
                (Some(n), _) if per_number[&n] == 1 => format!("v{n}"),
                (Some(n), Some(part)) if *part < 26 => {
                    *part += 1;
                    format!("v{n}{}", (b'a' + *part - 1) as char)
                }
                _ => {
                    next_free += 1;
                    while per_number.contains_key(&next_free) {
                        next_free += 1;
                    }
                    format!("v{next_free}")
                }
            }
        } else if per_prefix[p] == 1 {
            p.to_string()
        } else {
            let c = counters.entry(*p).or_default();
            *c += 1;
            format!("{p}{c}")
        };
        names.insert(k.clone(), name.clone());
        unique.push((name, *first));
    }
    let order = verses.iter().map(|v| names[&key(v)].clone()).collect();
    (order, unique)
}

/// Écrit un chant au format OpenLyrics 0.9. `generator` renseigne `createdIn`
/// et `modifiedIn` (« Verso 0.7.0 »), `modified` la date `xs:dateTime`.
pub fn song_to_xml(song: &Song, book_name: &str, generator: &str, modified: &str) -> String {
    let (order, unique) = section_names(&song.verses);
    let mut x = String::new();
    x.push_str("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n");
    x.push_str(&format!(
        "<song xmlns=\"{NS}\" version=\"0.9\" createdIn=\"{g}\" modifiedIn=\"{g}\" modifiedDate=\"{m}\">\n",
        g = esc(generator),
        m = esc(modified)
    ));
    x.push_str("  <properties>\n");
    x.push_str(&format!("    <titles>\n      <title>{}</title>\n    </titles>\n", esc(song.title.trim())));
    if let Some(a) = song.author.as_deref().map(str::trim).filter(|a| !a.is_empty()) {
        x.push_str(&format!("    <authors>\n      <author>{}</author>\n    </authors>\n", esc(a)));
    }
    if let Some(c) = song.copyright.as_deref().map(str::trim).filter(|c| !c.is_empty()) {
        x.push_str(&format!("    <copyright>{}</copyright>\n", esc(c)));
    }
    if let Some(n) = song.ccli.filter(|n| *n > 0) {
        x.push_str(&format!("    <ccliNo>{n}</ccliNo>\n"));
    }
    x.push_str(&format!("    <verseOrder>{}</verseOrder>\n", order.join(" ")));
    let entry = song
        .source_number
        .map(|n| format!(" entry=\"{n}\""))
        .unwrap_or_default();
    x.push_str(&format!(
        "    <songbooks>\n      <songbook name=\"{}\"{entry}/>\n    </songbooks>\n",
        esc(book_name.trim())
    ));
    x.push_str("  </properties>\n  <lyrics>\n");
    for (name, i) in unique {
        let lines: Vec<String> = song.verses[i]
            .text
            .lines()
            .map(str::trim)
            .filter(|l| !l.is_empty())
            .map(esc)
            .collect();
        x.push_str(&format!(
            "    <verse name=\"{name}\">\n      <lines>{}</lines>\n    </verse>\n",
            lines.join("<br/>")
        ));
    }
    x.push_str("  </lyrics>\n</song>\n");
    x
}

/// Vrai pour un nom que Windows réserve à un périphérique.
fn is_reserved(name: &str) -> bool {
    let stem = name.split('.').next().unwrap_or_default().trim().to_ascii_uppercase();
    match stem.as_str() {
        "CON" | "PRN" | "AUX" | "NUL" => true,
        s => ["COM", "LPT"].iter().any(|p| {
            s.strip_prefix(p).is_some_and(|n| matches!(n.as_bytes(), [b'1'..=b'9']))
        }),
    }
}

/// Nom de fichier d'un chant dans l'archive (« 27 - Gloire à ton nom.xml »),
/// sans caractère interdit sous Windows ou macOS, unique dans l'archive.
fn entry_filename(song: &Song, used: &mut HashSet<String>) -> String {
    let title: String = song
        .title
        .chars()
        .map(|c| if c.is_control() || r#"/\:*?"<>|"#.contains(c) { ' ' } else { c })
        .collect();
    let mut title = title.split_whitespace().collect::<Vec<_>>().join(" ");
    title = title.trim_matches(['.', ' ']).chars().take(100).collect();
    if title.is_empty() {
        title = "Song".into();
    }
    let base = match song.source_number {
        Some(n) => format!("{n} - {title}"),
        // Windows réserve ces noms, quelle que soit l'extension (« Con.xml »).
        None if is_reserved(&title) => format!("_{title}"),
        None => title,
    };
    let mut name = format!("{base}.xml");
    let mut i = 2;
    while !used.insert(name.to_lowercase()) {
        name = format!("{base} ({i}).xml");
        i += 1;
    }
    name
}

/// Archive `.zip` d'un fichier OpenLyrics par chant, construite en mémoire.
pub fn songbook_zip(songs: &[Song], book_name: &str, generator: &str, modified: &str) -> Result<Vec<u8>, String> {
    let mut zip = zip::ZipWriter::new(Cursor::new(Vec::new()));
    let opts = zip::write::SimpleFileOptions::default()
        .compression_method(zip::CompressionMethod::Deflated);
    let mut used = HashSet::new();
    for song in songs {
        let name = entry_filename(song, &mut used);
        zip.start_file(name, opts).map_err(|e| msg!("Archive : {e}", "Archive error: {e}"))?;
        zip.write_all(song_to_xml(song, book_name, generator, modified).as_bytes())
            .map_err(|e| msg!("Archive : {e}", "Archive error: {e}"))?;
    }
    let cursor = zip.finish().map_err(|e| msg!("Archive : {e}", "Archive error: {e}"))?;
    Ok(cursor.into_inner())
}

#[cfg(test)]
mod tests {
    use super::*;

    const AMAZING: &str = r#"<?xml version="1.0" encoding="UTF-8"?>
<song xmlns="http://openlyrics.info/namespace/2009/song" version="0.9">
  <properties>
    <titles>
      <title>Gloire à ton nom</title>
      <title lang="en">Glory to your name</title>
    </titles>
    <authors>
      <author type="words">Jean Martin</author>
      <author type="music">Paul Durand</author>
      <author type="music">Jean Martin</author>
    </authors>
    <copyright>2001 Éditions &amp; Co</copyright>
    <ccliNo>4639462</ccliNo>
    <verseOrder>v1 c v2 c</verseOrder>
    <songbooks>
      <songbook name="Autre recueil" entry="12"/>
      <songbook name="Sur les ailes de la foi" entry="27"/>
    </songbooks>
    <themes><theme>Louange</theme></themes>
    <key>G</key>
  </properties>
  <lyrics>
    <verse name="v1">
      <lines>
        <chord root="G"/>Première ligne<br/>
        <chord root="D">deuxi</chord>ème ligne
      </lines>
    </verse>
    <verse name="c">
      <lines>Refrain un<br/>Refrain <comment>bis</comment>deux</lines>
    </verse>
    <verse name="v2">
      <lines>Seconde strophe</lines>
      <lines part="men">suite</lines>
    </verse>
  </lyrics>
</song>"#;

    #[test]
    fn parses_fields_and_follows_verse_order() {
        let s = parse_song(AMAZING).unwrap();
        assert_eq!(s.title, "Gloire à ton nom");
        assert_eq!(s.authors, vec!["Jean Martin", "Paul Durand"]);
        assert_eq!(s.copyright.as_deref(), Some("2001 Éditions & Co"));
        assert_eq!(s.ccli, Some(4639462));
        let kinds: Vec<(&str, Option<i64>)> = s.verses.iter().map(|v| (v.vtype.as_str(), v.number)).collect();
        assert_eq!(
            kinds,
            vec![("verse", Some(1)), ("chorus", None), ("verse", Some(2)), ("chorus", None)]
        );
        assert_eq!(s.verses[0].text, "Première ligne\ndeuxième ligne");
        assert_eq!(s.verses[1].text, "Refrain un\nRefrain deux");
        assert_eq!(s.verses[2].text, "Seconde strophe\nsuite");
        assert_eq!(s.verses[3].text, s.verses[1].text);
    }

    #[test]
    fn without_verse_order_keeps_file_order_once() {
        let xml = r#"<song xmlns="http://openlyrics.info/namespace/2009/song" version="0.9">
          <properties><titles><title>T</title></titles></properties>
          <lyrics>
            <verse name="c"><lines>R</lines></verse>
            <verse name="v1"><lines>A</lines></verse>
            <verse name="o"><lines>O</lines></verse>
            <verse name="e"><lines>E</lines></verse>
            <verse name="p1"><lines>P</lines></verse>
          </lyrics></song>"#;
        let s = parse_song(xml).unwrap();
        let types: Vec<&str> = s.verses.iter().map(|v| v.vtype.as_str()).collect();
        assert_eq!(types, vec!["chorus", "verse", "other", "outro", "prechorus"]);
    }

    #[test]
    fn verse_order_parts_and_unknown_names() {
        let xml = r#"<song xmlns="http://openlyrics.info/namespace/2009/song" version="0.9">
          <properties><titles><title>T</title></titles><verseOrder>i1 v1 m1 c</verseOrder></properties>
          <lyrics>
            <verse name="v1a"><lines>A</lines></verse>
            <verse name="v1b"><lines>B</lines></verse>
            <verse name="c"><lines>R</lines></verse>
          </lyrics></song>"#;
        let s = parse_song(xml).unwrap();
        let texts: Vec<&str> = s.verses.iter().map(|v| v.text.as_str()).collect();
        assert_eq!(texts, vec!["A", "B", "R"]);
    }

    #[test]
    fn keeps_first_language_only() {
        let xml = r#"<song xmlns="http://openlyrics.info/namespace/2009/song" version="0.9">
          <properties><titles><title>T</title></titles></properties>
          <lyrics>
            <verse name="v1" lang="fr"><lines>Un</lines></verse>
            <verse name="v1" lang="en"><lines>One</lines></verse>
            <verse name="v2" lang="fr"><lines>Deux</lines></verse>
          </lyrics></song>"#;
        let s = parse_song(xml).unwrap();
        let texts: Vec<&str> = s.verses.iter().map(|v| v.text.as_str()).collect();
        assert_eq!(texts, vec!["Un", "Deux"]);
    }

    /// `verseOrder` vide ou sans section connue : ordre du fichier. Sections
    /// répétées, sans nom ou en double : toutes gardées.
    #[test]
    fn odd_orders_and_names() {
        let texts = |order: &str, verses: &[(&str, &str)]| -> Vec<String> {
            let verses: String = verses.iter().map(|(attrs, text)| format!("<verse {attrs}><lines>{text}</lines></verse>")).collect();
            let xml = format!(
                "<song><properties><titles><title/><title>T</title></titles>{order}</properties><lyrics><instrument name=\"i\"/>{verses}</lyrics></song>"
            );
            parse_song(&xml).unwrap().verses.into_iter().map(|v| v.text).collect()
        };
        let two = [("name='v1'", "A"), ("name='c'", "R")];
        for order in ["", "<verseOrder/>", "<verseOrder> \n </verseOrder>", "<verseOrder>x9 intro</verseOrder>"] {
            assert_eq!(texts(order, &two), ["A", "R"], "{order}");
        }
        assert_eq!(texts("<verseOrder>C V1 c\n c zz</verseOrder>", &two), ["R", "A", "R", "R"]);
        assert_eq!(texts("", &[("name='v1'", "A"), ("", "B"), ("name='v1'", "C"), ("name='v2'", "<comment>x</comment>")]), ["A", "B", "C"]);
        assert_eq!(texts("", &[("name='v1' lang='he'", "A"), ("name='v1' lang='he' translit='fr'", "B")]), ["A"]);
        // Accords 0.8 et 0.9, espaces voulues, entités.
        assert_eq!(texts("", &[("name='v1'", "<chord name='D'/>Dieu <chord root='G'>est</chord>  &amp; l&#224;<br/>\n   <tag name='b'>fin</tag>")]), ["Dieu est  & là\nfin"]);
    }

    #[test]
    fn namespaces() {
        let ok = r#"<o:song xmlns:o="http://openlyrics.info/namespace/2009/song"><o:properties><o:titles><o:title>T</o:title></o:titles></o:properties>
            <o:lyrics><o:verse name="v1"><o:lines>a<o:br/>b</o:lines></o:verse></o:lyrics></o:song>"#;
        assert_eq!(parse_song(ok).unwrap().verses[0].text, "a\nb");
        let other = ok.replace("openlyrics.info", "exemple.org");
        assert!(parse_song(&other).unwrap_err().contains("not an OpenLyrics song"));
    }

    #[test]
    fn lines_without_br_keep_raw_line_breaks() {
        let xml = "<song xmlns=\"http://openlyrics.info/namespace/2009/song\" version=\"0.9\">\
          <properties><titles><title>T</title></titles></properties>\
          <lyrics><verse name=\"v1\"><lines>\n  Ligne un\n  Ligne deux\n</lines></verse></lyrics></song>";
        assert_eq!(parse_song(xml).unwrap().verses[0].text, "Ligne un\nLigne deux");
    }

    #[test]
    fn deeply_nested_tags_do_not_overflow_the_stack() {
        let n = 200_000;
        let xml = format!(
            r#"<song><properties><titles><title>T</title></titles></properties>
              <lyrics><verse name="v1"><lines>a{}b{}c<br/>d</lines></verse></lyrics></song>"#,
            "<tag>".repeat(n),
            "</tag>".repeat(n)
        );
        assert_eq!(parse_song(&xml).unwrap().verses[0].text, "abc\nd");
    }

    #[test]
    fn rejects_non_songs() {
        assert!(parse_song("<notes/>").is_err());
        assert!(parse_song("<song><properties").is_err());
        assert!(parse_song(r#"<song xmlns="http://openlyrics.info/namespace/2009/song"><properties><titles><title>T</title></titles></properties><lyrics/></song>"#).is_err());
    }

    fn doc(name: &str, title: &str, books: &str) -> SourceDoc {
        let xml = format!(
            r#"<song xmlns="http://openlyrics.info/namespace/2009/song" version="0.9">
              <properties><titles><title>{title}</title></titles><songbooks>{books}</songbooks></properties>
              <lyrics><verse name="v1"><lines>x</lines></verse></lyrics></song>"#
        );
        SourceDoc { name: name.into(), bytes: xml.into_bytes() }
    }

    #[test]
    fn numbers_only_free_integers() {
        let docs = vec![
            doc("a.xml", "A", r#"<songbook name="ALF" entry="27"/>"#),
            doc("b.xml", "B", r#"<songbook name="ALF" entry="27"/>"#),
            doc("c.xml", "C", r#"<songbook name="ALF" entry="153b"/>"#),
            doc("d.xml", "D", r#"<songbook name="ALF"/>"#),
            doc("e.xml", "E", r#"<songbook name="Autre" entry="3"/><songbook name="alf" entry="4"/>"#),
            SourceDoc { name: "f.xml".into(), bytes: b"<oops".to_vec() },
            SourceDoc { name: "g.xml".into(), bytes: b"<notes/>".to_vec() },
        ];
        let out = convert(docs, "ALF", "ALF");
        assert_eq!(out.ignored, 2);
        let got: Vec<(&str, Option<i64>)> =
            out.songs.iter().map(|s| (s.title.as_str(), s.source_number)).collect();
        assert_eq!(
            got,
            vec![("E", Some(4)), ("A", Some(27)), ("B", None), ("C", None), ("D", None)]
        );
        assert!(out.songs.iter().all(|s| s.songbook_code.as_deref() == Some("ALF")));
    }

    #[test]
    fn latin1_utf16_and_doctype_are_accepted() {
        let xml = r#"<?xml version="1.0" encoding="ISO-8859-1"?><!DOCTYPE song [<!ENTITY nb "&#160;">]>
            <song><properties><titles><title>Été&nb;!</title></titles></properties>
            <lyrics><verse name="v1"><lines><![CDATA[<b> & ]]>c&#339;ur</lines></verse></lyrics></song>"#;
        let latin1: Vec<u8> = xml.chars().map(|c| c as u32 as u8).collect();
        let utf16 = [0xFEFF].into_iter().chain(xml.encode_utf16()).flat_map(u16::to_be_bytes).collect();
        for bytes in [xml.as_bytes().to_vec(), latin1, utf16] {
            let out = convert(vec![SourceDoc { name: "a.xml".into(), bytes }], "X", "X");
            assert_eq!(out.songs[0].title, "Été\u{a0}!");
            assert_eq!(out.songs[0].verses[0].text, "<b> & cœur");
        }
    }

    fn verse(t: &str, n: Option<i64>, text: &str) -> Verse {
        Verse { vtype: t.into(), number: n, text: text.into(), extra: Extra::new() }
    }

    #[test]
    fn export_writes_repeated_sections_once_and_round_trips() {
        let song = Song {
            id: 0,
            title: "Gloire <à> ton nom".into(),
            author: Some("Jean Martin, Paul Durand".into()),
            copyright: Some("2001 Éditions & Co".into()),
            ccli: Some(4639462),
            songbook_code: Some("ALF".into()),
            source_number: Some(27),
            verses: vec![
                verse("verse", Some(1), "Un\ndeux"),
                verse("chorus", None, "Refrain"),
                verse("verse", Some(2), "Trois"),
                verse("chorus", None, "Refrain"),
                verse("middle", None, "Milieu"),
                verse("outro", None, "Fin"),
            ],
            file: String::new(),
            extra: Extra::new(),
        };
        let xml = song_to_xml(&song, "Sur les ailes de la foi", "Verso 0.7.0", "2026-11-26T15:20:00+01:00");
        assert!(xml.contains("<verseOrder>v1 c v2 c o e</verseOrder>"));
        assert_eq!(xml.matches("<verse name=").count(), 5);
        assert!(xml.contains(r#"<songbook name="Sur les ailes de la foi" entry="27"/>"#));
        assert!(xml.contains("<lines>Un<br/>deux</lines>"));

        let back = parse_song(&xml).unwrap();
        assert_eq!(back.title, song.title);
        assert_eq!(back.authors, vec!["Jean Martin, Paul Durand"]);
        assert_eq!(back.copyright, song.copyright);
        assert_eq!(back.ccli, song.ccli);
        assert_eq!(back.songbooks, vec![("Sur les ailes de la foi".to_string(), Some("27".to_string()))]);
        let texts: Vec<&str> = back.verses.iter().map(|v| v.text.as_str()).collect();
        assert_eq!(texts, vec!["Un\ndeux", "Refrain", "Trois", "Refrain", "Milieu", "Fin"]);
        assert_eq!(back.verses[4].vtype, "other");
    }

    #[test]
    fn export_numbers_distinct_sections_of_one_type() {
        let verses = vec![
            verse("chorus", None, "R1"),
            verse("verse", None, "A"),
            verse("chorus", None, "R2"),
            verse("verse", Some(1), "B"),
        ];
        let (order, unique) = section_names(&verses);
        assert_eq!(order, vec!["c1", "v2", "c2", "v1"]);
        assert_eq!(unique.len(), 4);
    }

    /// Une strophe garde son numéro, même si un autre texte porte le même.
    #[test]
    fn export_keeps_verse_numbers() {
        let mut song = Song {
            id: 0,
            title: "T\u{ffff}".into(),
            author: None,
            copyright: None,
            ccli: None,
            songbook_code: None,
            source_number: None,
            verses: vec![
                verse("verse", Some(1), "A"),
                verse("verse", Some(1), "B"),
                verse("verse", Some(2), "C\u{1}"),
                verse("verse", Some(0), "D"),
                verse("verse", Some(1), "A"),
            ],
            file: String::new(),
            extra: Extra::new(),
        };
        let (order, _) = section_names(&song.verses);
        assert_eq!(order, ["v1a", "v1b", "v2", "v3", "v1a"]);
        let back = parse_song(&song_to_xml(&song, "", "Verso", "")).unwrap();
        assert_eq!(back.title, "T");
        let got: Vec<_> = back.verses.iter().map(|v| (v.number, v.text.as_str())).collect();
        assert_eq!(got, [(Some(1), "A"), (Some(1), "B"), (Some(2), "C"), (Some(3), "D"), (Some(1), "A")]);

        // Au-delà de 26 textes sous un même numéro, les noms restent distincts.
        song.verses = (0..40).map(|i| verse("verse", Some(1), &format!("t{i}"))).collect();
        let (order, unique) = section_names(&song.verses);
        assert_eq!((order.iter().collect::<HashSet<_>>().len(), unique.len()), (40, 40));
    }

    #[test]
    fn archive_names_are_valid_on_windows() {
        let mut used = HashSet::new();
        let mut name = |title: &str, number| {
            let song = Song { title: title.into(), source_number: number, ..empty_song() };
            entry_filename(&song, &mut used)
        };
        assert_eq!(name("Con", None), "_Con.xml");
        assert_eq!(name("aux. armes", None), "_aux. armes.xml");
        assert_eq!(name("LPT1", None), "_LPT1.xml");
        assert_eq!(name("Con", Some(3)), "3 - Con.xml");
        assert_eq!(name("Conduis-moi", None), "Conduis-moi.xml");
        assert_eq!(name("conduis-MOI", None), "conduis-MOI (2).xml");
        assert_eq!(name("a/b\\c:d*e?\"<>|\u{7}", None), "a b c d e.xml");
        assert_eq!(name(" ... ", None), "Song.xml");
        assert_eq!(name(&"é".repeat(300), None).chars().count(), 104);
    }

    fn empty_song() -> Song {
        serde_json::from_str(r#"{"title":"","verses":[]}"#).unwrap()
    }

    #[test]
    fn zip_round_trip_through_reader() {
        let song = |t: &str, n: Option<i64>| Song {
            id: 0,
            title: t.into(),
            author: None,
            copyright: None,
            ccli: None,
            songbook_code: Some("ALF".into()),
            source_number: n,
            verses: vec![verse("verse", Some(1), "x")],
            file: String::new(),
            extra: Extra::new(),
        };
        let songs = vec![song("A/B", Some(1)), song("A/B", Some(1)), song("C", None)];
        let bytes = songbook_zip(&songs, "ALF", "Verso", "2026-11-26T15:20:00Z").unwrap();
        let mut docs = Vec::new();
        read_zip(Cursor::new(bytes), "x.zip", &mut MAX_TOTAL_BYTES.clone(), &mut docs).unwrap();
        let mut names: Vec<&str> = docs.iter().map(|d| d.name.as_str()).collect();
        names.sort();
        assert_eq!(names, vec!["x.zip/1 - A B (2).xml", "x.zip/1 - A B.xml", "x.zip/C.xml"]);
        let out = convert(docs, "ALF", "ALF");
        assert_eq!(out.ignored, 0);
        assert_eq!(out.songs.len(), 3);
    }

    fn zip_of(files: &[(&str, &[u8])]) -> Vec<u8> {
        let mut zip = zip::ZipWriter::new(Cursor::new(Vec::new()));
        for (name, bytes) in files {
            zip.start_file(*name, zip::write::SimpleFileOptions::default()).unwrap();
            zip.write_all(bytes).unwrap();
        }
        zip.finish().unwrap().into_inner()
    }

    /// Position de l'en-tête central de chaque fichier de l'archive.
    fn central_headers(zip: &[u8]) -> Vec<usize> {
        (0..zip.len() - 4).filter(|&i| &zip[i..i + 4] == b"PK\x01\x02").collect()
    }

    fn read_all(zip: Vec<u8>, max_total: u64) -> Result<Vec<(String, bool)>, String> {
        let mut docs = Vec::new();
        read_zip(Cursor::new(zip), "x.zip", &mut max_total.clone(), &mut docs)?;
        Ok(docs.into_iter().map(|d| (d.name, d.bytes.is_empty())).collect())
    }

    #[test]
    fn zip_reads_every_xml_and_skips_stray_files() {
        let zip = zip_of(&[
            ("a/b/un.xml", b"x"),
            ("./deux.XML", b"x"),
            ("a/../trois.xml", b"x"),
            ("__MACOSX/a/._un.xml", b"x"),
            (".cache/quatre.xml", b"x"),
            ("a/._cinq.xml", b"x"),
            ("dossier.xml/", b""),
            ("note.txt", b"x"),
        ]);
        let mut names: Vec<_> = read_all(zip, 100).unwrap().into_iter().filter(|(_, empty)| !empty).map(|(n, _)| n).collect();
        names.sort();
        assert_eq!(names, ["x.zip/./deux.XML", "x.zip/a/../trois.xml", "x.zip/a/b/un.xml"]);
        assert!(read_all(zip_of(&[]), 100).unwrap().is_empty());
        for broken in [&b""[..], b"pas un zip"] {
            assert!(read_all(broken.to_vec(), 100).unwrap_err().contains("x.zip"));
        }
        let whole = zip_of(&[("un.xml", b"x")]);
        assert!(read_all(whole[..whole.len() - 30].to_vec(), 100).is_err());
    }

    /// Un fichier que l'archive ne sait pas rendre ne bloque pas les autres.
    #[test]
    fn unreadable_zip_entries_do_not_block_the_others() {
        // Méthode de compression inconnue, sur un fichier qui n'est pas un chant.
        let mut zip = zip_of(&[("note.txt", b"x"), ("un.xml", b"x")]);
        let header = central_headers(&zip)[0];
        zip[8] = 12;
        zip[header + 10] = 12;
        assert_eq!(read_all(zip, 100).unwrap(), [("x.zip/un.xml".to_string(), false)]);

        // Chant chiffré : compté parmi les fichiers ignorés.
        let mut zip = zip_of(&[("un.xml", b"x"), ("deux.xml", b"x")]);
        let header = central_headers(&zip)[0];
        zip[6] |= 1;
        zip[header + 8] |= 1;
        assert_eq!(read_all(zip, 100).unwrap(), [("x.zip/un.xml".to_string(), true), ("x.zip/deux.xml".to_string(), false)]);
    }

    #[test]
    fn oversized_archives_are_refused() {
        let spaces = vec![b' '; 60];
        let zip = zip_of(&[("un.xml", &spaces), ("deux.xml", &spaces)]);
        assert!(read_all(zip.clone(), 120).is_ok());
        assert!(read_all(zip, 119).unwrap_err().contains("too large"));

        // Un seul chant démesuré est tronqué, donc ignoré.
        let huge = vec![b' '; MAX_XML_BYTES as usize + 1];
        let mut docs = Vec::new();
        read_zip(Cursor::new(zip_of(&[("un.xml", &huge)])), "x.zip", &mut MAX_TOTAL_BYTES.clone(), &mut docs).unwrap();
        assert_eq!(docs[0].bytes.len() as u64, MAX_XML_BYTES);
        assert_eq!(convert(docs, "X", "X").ignored, 1);

        // Entités imbriquées (« billion laughs ») : refusées sans être développées.
        let entities: String = (0..9).map(|i| format!("<!ENTITY e{} \"{}\">", i + 1, format!("&e{i};").repeat(10))).collect();
        let bomb = format!("<!DOCTYPE song [<!ENTITY e0 \"ha\">{entities}]><song><properties><titles><title>&e9;</title></titles></properties></song>");
        assert!(parse_song(&bomb).unwrap_err().contains("Unreadable XML"));
    }

    fn manifest_path(rel: &str) -> std::path::PathBuf {
        Path::new(env!("CARGO_MANIFEST_DIR")).join(rel)
    }

    #[test]
    fn example_file_matches_the_documented_mapping() {
        let xml = fs::read_to_string(manifest_path("../examples/openlyrics-abc.xml")).unwrap();
        let out = convert(vec![SourceDoc { name: "x.xml".into(), bytes: xml.into_bytes() }], "Mon recueil", "ABC");
        let s = &out.songs[0];
        assert_eq!(s.source_number, Some(1));
        assert_eq!(s.ccli, Some(1234567));
        assert_eq!(s.copyright.as_deref(), Some("© 2001 Éditeur (facultatif)"));
        let types: Vec<&str> = s.verses.iter().map(|v| v.vtype.as_str()).collect();
        assert_eq!(types, vec!["verse", "chorus", "verse", "chorus", "bridge"]);
    }

    /// Export puis réimport de recueils réels (l'exemple documenté, et les
    /// recueils empaquetés quand le sous-module est présent) : titres, numéros,
    /// auteurs et suite des sections (type + texte) sont conservés.
    #[test]
    fn songbooks_round_trip_through_openlyrics() {
        let mut files = vec![manifest_path("../examples/songbook-abc.vsongs")];
        files.extend(crate::storage::songbook_files(&manifest_path("resources/songbooks")));
        for file in files {
            let book: crate::storage::Songbook =
                serde_json::from_slice(&fs::read(&file).unwrap()).unwrap();
            let name = book.songbook_name.clone().unwrap_or_default();
            let songs: Vec<Song> = book
                .songs
                .into_iter()
                .map(|mut s| {
                    for v in &mut s.verses {
                        v.vtype = crate::storage::canonical_vtype(&v.vtype).to_string();
                    }
                    s
                })
                .collect();
            let zip = songbook_zip(&songs, &name, "Verso", "2026-11-26T15:20:00Z").unwrap();
            let mut docs = Vec::new();
            read_zip(Cursor::new(zip), "x.zip", &mut MAX_TOTAL_BYTES.clone(), &mut docs).unwrap();
            let back = convert(docs, &name, "X");
            assert_eq!(back.ignored, 0, "{}", file.display());
            assert_eq!(back.songs.len(), songs.len(), "{}", file.display());
            let sig = |s: &Song| {
                let verses: Vec<(String, Option<i64>, String)> = s
                    .verses
                    .iter()
                    .map(|v| (v.vtype.clone(), v.number.filter(|_| v.vtype == "verse"), v.text.lines().map(str::trim).filter(|l| !l.is_empty()).collect::<Vec<_>>().join("\n")))
                    .collect();
                (s.source_number, s.title.trim().to_string(), s.author.clone().filter(|a| !a.trim().is_empty()), verses)
            };
            let mut want: Vec<_> = songs.iter().map(sig).collect();
            let mut got: Vec<_> = back.songs.iter().map(sig).collect();
            want.sort();
            got.sort();
            for (w, g) in want.iter().zip(&got) {
                assert_eq!(w, g, "{}", file.display());
            }
        }
    }
}
