//! Bibles sous licence : traductions protégées, fournies avec l'accord de leur
//! ayant droit. Leur texte n'est jamais écrit en clair sur le disque, verset
//! projeté compris ; il n'est déchiffré qu'en mémoire, à la lecture.
//!
//! Fichier `bible-<slug>.vblic`, au nom canonique imposé par le code de la Bible :
//!
//! ```text
//! "VBLIC" | version (1 octet) | identifiant de clé (4 octets) | nonce (12 octets)
//!         | texte chiffré | tag (16 octets)
//! ```
//!
//! Le contenu clair est le JSON `Bible` habituel, compressé (zlib), puis chiffré
//! en ChaCha20-Poly1305. Tout ce qui précède le texte est authentifié. Le statut
//! « sous licence » vient de ce format, jamais d'un champ du JSON. Le crédit
//! `bible_copyright`, imposé par les ayants droit, est obligatoire.
//!
//! La clé (32 octets, 64 chiffres hexadécimaux) est lue à la compilation dans
//! `VERSO_BIBLE_KEY`. Sans clé, ou avec une autre clé que celle du fichier, ces
//! Bibles sont absentes des listes. La clé se trouve forcément dans le binaire :
//! ce format empêche la copie du fichier et sa lecture par un autre logiciel,
//! pas l'extraction par une personne qui analyse l'application.
//!
//! Changer de clé reste possible, mais les versions installées ne lisent un fichier
//! mis à jour que s'il est chiffré avec la leur. L'identifiant de clé, tiré de son
//! empreinte, permettra à une version future de choisir entre plusieurs clés. Une
//! version qui ne connaît pas la clé d'un fichier en ligne l'ignore sans erreur et
//! garde celui qu'elle a (`has_unknown_key`).

use std::fs;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};

use flate2::{read::ZlibDecoder, write::ZlibEncoder, Compression};
use ring::aead::{Aad, LessSafeKey, Nonce, UnboundKey, CHACHA20_POLY1305, NONCE_LEN};
use ring::digest::{digest, SHA256};
use ring::rand::{SecureRandom, SystemRandom};

use crate::lang::msg;
use crate::storage::{self, Bible};

pub const EXTENSION: &str = ".vblic";

/// Variable d'environnement de la clé, à la compilation de l'app comme à
/// l'exécution de l'outil d'encodage (`option_env!` exige un littéral).
const KEY_VAR: &str = "VERSO_BIBLE_KEY";

const MAGIC: &[u8; 6] = b"VBLIC\x01";
const KEY_ID_LEN: usize = 4;
const HEADER_LEN: usize = MAGIC.len() + KEY_ID_LEN + NONCE_LEN;

type Key = [u8; 32];

/// Clé du build. Une variable vide (secret CI absent) vaut absence de clé ; une
/// valeur mal formée arrête la compilation, pour ne pas publier une version
/// sans ses Bibles.
const BUILD_KEY: Option<Key> = match option_env!("VERSO_BIBLE_KEY") {
    None => None,
    Some(hex) if hex.is_empty() => None,
    Some(hex) => match parse_key(hex) {
        Some(key) => Some(key),
        None => panic!("VERSO_BIBLE_KEY doit contenir 64 chiffres hexadécimaux"),
    },
};

const fn parse_key(hex: &str) -> Option<Key> {
    let hex = hex.as_bytes();
    let mut key = [0u8; 32];
    if hex.len() != 2 * key.len() {
        return None;
    }
    let mut i = 0;
    while i < hex.len() {
        let digit = match hex[i] {
            c @ b'0'..=b'9' => c - b'0',
            c @ b'a'..=b'f' => c - b'a' + 10,
            c @ b'A'..=b'F' => c - b'A' + 10,
            _ => return None,
        };
        key[i / 2] = key[i / 2] << 4 | digit;
        i += 1;
    }
    Some(key)
}

#[cfg(not(test))]
fn key() -> Option<Key> {
    BUILD_KEY
}

/// Les tests choisissent leur clé (`test_key::set`), quelle que soit celle du
/// build.
#[cfg(test)]
fn key() -> Option<Key> {
    test_key::get().unwrap_or(BUILD_KEY)
}

#[cfg(test)]
pub mod test_key {
    use super::Key;
    use std::cell::Cell;

    thread_local!(static KEY: Cell<Option<Option<Key>>> = const { Cell::new(None) });

    /// Fixe la clé du test en cours (`None` : build sans clé).
    pub fn set(key: Option<Key>) {
        KEY.set(Some(key));
    }

    pub fn get() -> Option<Option<Key>> {
        KEY.get()
    }
}

/// Vrai si ce build peut lire des Bibles sous licence.
pub fn has_key() -> bool {
    key().is_some()
}

/// Vrai si ce nom de fichier est celui d'une Bible sous licence. La casse est
/// ignorée, comme sur les systèmes de fichiers de macOS et de Windows.
pub fn is_licensed_file(filename: &str) -> bool {
    filename.to_ascii_lowercase().ends_with(EXTENSION)
}

/// Nom de fichier imposé à la Bible sous licence de code `code`.
pub fn file_name(code: &str) -> String {
    format!("bible-{}{EXTENSION}", storage::bible_slug(code))
}

/// Déchiffre en mémoire la Bible sous licence `path`.
pub fn read(path: &Path) -> Result<Bible, String> {
    let bytes = storage::read_bytes(path).map_err(|e| msg!("Lecture : {e}", "Read error: {e}"))?;
    decode(path.file_name().and_then(|n| n.to_str()).unwrap_or_default(), &bytes)
}

/// Déchiffre le contenu du fichier `filename`, installé ou téléchargé. Un fichier
/// renommé est refusé : son nom doit correspondre au code de la Bible. Une Bible
/// sans crédit l'est aussi : elle serait projetée sans la mention obligatoire.
pub fn decode(filename: &str, bytes: &[u8]) -> Result<Bible, String> {
    let key = key().ok_or_else(|| msg!("Bible sous licence indisponible dans cette version de Verso.", "This licensed Bible is not available in this version of Verso."))?;
    let bible = decrypt(bytes, &key)?;
    if filename != file_name(&bible.bible_code) {
        return Err(unreadable());
    }
    check_credit(&bible)?;
    Ok(bible)
}

fn check_credit(bible: &Bible) -> Result<(), String> {
    match bible.bible_copyright.as_deref() {
        Some(credit) if !credit.trim().is_empty() => Ok(()),
        _ => Err(msg!("Bible sous licence sans mention de copyright (champ « bible_copyright »).", "This licensed Bible has no copyright notice (\"bible_copyright\" field).")),
    }
}

/// Vrai si ce fichier annonce une autre clé que celle de ce build. Un fichier
/// tronqué ou d'un autre format n'en annonce aucune : c'est une erreur.
pub fn has_unknown_key(bytes: &[u8]) -> bool {
    key().is_some_and(|key| {
        bytes.len() >= HEADER_LEN
            && bytes.starts_with(MAGIC)
            && bytes[MAGIC.len()..][..KEY_ID_LEN] != key_id(&key)
    })
}

/// Fichier altéré, tronqué ou d'un autre format.
fn unreadable() -> String {
    msg!("Bible sous licence illisible.", "This licensed Bible cannot be read.")
}

/// Début de l'empreinte SHA-256 de la clé, qui ne permet pas de la retrouver.
fn key_id(key: &Key) -> [u8; KEY_ID_LEN] {
    let mut id = [0; KEY_ID_LEN];
    id.copy_from_slice(&digest(&SHA256, key).as_ref()[..KEY_ID_LEN]);
    id
}

fn cipher(key: &Key) -> Result<LessSafeKey, String> {
    UnboundKey::new(&CHACHA20_POLY1305, key).map(LessSafeKey::new).map_err(|_| unreadable())
}

fn decrypt(bytes: &[u8], key: &Key) -> Result<Bible, String> {
    if bytes.len() < HEADER_LEN || !bytes.starts_with(MAGIC) {
        return Err(unreadable());
    }
    let (header, sealed) = bytes.split_at(HEADER_LEN);
    let (id, nonce) = header[MAGIC.len()..].split_at(KEY_ID_LEN);
    if id != key_id(key) {
        return Err(msg!("Bible sous licence chiffrée avec une autre clé.", "This licensed Bible is encrypted with another key."));
    }
    let nonce = Nonce::try_assume_unique_for_key(nonce).map_err(|_| unreadable())?;
    let mut sealed = sealed.to_vec();
    let packed = cipher(key)?
        .open_in_place(nonce, Aad::from(header), &mut sealed)
        .map_err(|_| unreadable())?;
    let mut json = Vec::new();
    ZlibDecoder::new(&*packed).read_to_end(&mut json).map_err(|_| unreadable())?;
    serde_json::from_slice(&json).map_err(|_| unreadable())
}

/// Le nonce est tiré au hasard : deux encodages d'une même Bible diffèrent.
fn encrypt(bible: &Bible, key: &Key) -> Result<Vec<u8>, String> {
    let json = serde_json::to_vec(bible).map_err(|e| msg!("Sérialisation : {e}", "Serialization error: {e}"))?;
    let mut encoder = ZlibEncoder::new(Vec::new(), Compression::best());
    let mut sealed = encoder
        .write_all(&json)
        .and_then(|()| encoder.finish())
        .map_err(|e| msg!("Compression : {e}", "Compression error: {e}"))?;

    let failed = |_| msg!("Chiffrement impossible.", "Encryption failed.");
    let mut nonce = [0u8; NONCE_LEN];
    SystemRandom::new().fill(&mut nonce).map_err(failed)?;
    let mut out = [MAGIC.as_slice(), &key_id(key), &nonce].concat();
    cipher(key)?
        .seal_in_place_append_tag(Nonce::assume_unique_for_key(nonce), Aad::from(&out), &mut sealed)
        .map_err(failed)?;
    out.append(&mut sealed);
    Ok(out)
}

/// Chiffre la Bible JSON `source` dans `dest_dir`, avec la clé de
/// l'environnement, et renvoie le fichier créé. Sert à l'outil
/// `examples/encode_bible.rs`, pas à l'app.
pub fn encode_file(source: &Path, dest_dir: &Path) -> Result<PathBuf, String> {
    let key = std::env::var(KEY_VAR)
        .ok()
        .and_then(|hex| parse_key(&hex))
        .ok_or_else(|| msg!("{KEY_VAR} doit contenir 64 chiffres hexadécimaux.", "{KEY_VAR} must contain 64 hexadecimal digits."))?;
    encode_file_with(source, dest_dir, &key)
}

fn encode_file_with(source: &Path, dest_dir: &Path, key: &Key) -> Result<PathBuf, String> {
    let bytes = fs::read(source).map_err(|e| msg!("Lecture : {e}", "Read error: {e}"))?;
    let bible: Bible = serde_json::from_slice(&bytes).map_err(|e| msg!("Bible invalide : {e}", "Invalid Bible: {e}"))?;
    if !storage::is_valid_code(&bible.bible_code) || bible.books.is_empty() {
        return Err(msg!("Bible sans code ou sans livre.", "This Bible has no code or no book."));
    }
    check_credit(&bible)?;
    let dest = dest_dir.join(file_name(&bible.bible_code));
    storage::write_atomic(&dest, &encrypt(&bible, key)?)?;
    Ok(dest)
}

#[cfg(test)]
pub mod tests {
    use super::*;

    pub const KEY: Key = [7; 32];

    /// Fausse Bible : versets inventés.
    pub const FIXTURE: &str = r#"{"bible_code":"FAC","bible_name":"Bible factice",
        "bible_copyright":"Texte factice de démonstration",
        "books":[{"name":"Jean","chapters":[["Premier verset inventé.","Deuxième verset inventé."]]}]}"#;

    /// Chiffre `json` avec `KEY` dans `dir`. La source en clair est effacée.
    pub fn install(dir: &Path, json: &str) -> PathBuf {
        let source = dir.join("source.json");
        fs::write(&source, json).unwrap();
        let dest = encode_file_with(&source, dir, &KEY).unwrap();
        fs::remove_file(source).unwrap();
        dest
    }

    /// Chiffre `json` avec `KEY`, sans les contrôles de l'outil d'encodage.
    pub fn seal(json: &str) -> Vec<u8> {
        encrypt(&serde_json::from_str(json).unwrap(), &KEY).unwrap()
    }

    /// `FIXTURE` sans crédit : champ absent, nul, vide ou fait d'espaces.
    pub fn without_credit() -> [String; 4] {
        let field = r#""bible_copyright":"Texte factice de démonstration","#;
        assert!(FIXTURE.contains(field));
        ["", r#""bible_copyright":null,"#, r#""bible_copyright":"","#, r#""bible_copyright":" \t\n\u00a0","#]
            .map(|other| FIXTURE.replace(field, other))
    }

    fn fixture() -> Bible {
        serde_json::from_str(FIXTURE).unwrap()
    }

    #[test]
    fn encryption_round_trips_and_hides_the_text() {
        let sealed = encrypt(&fixture(), &KEY).unwrap();
        assert!(sealed.starts_with(MAGIC));
        // Ni le JSON, ni sa forme compressée.
        assert!(!sealed.windows(6).any(|w| w == b"verset" || w == b"bible_"));
        assert!(ZlibDecoder::new(&sealed[HEADER_LEN..]).read_to_end(&mut Vec::new()).is_err());

        let bible = decrypt(&sealed, &KEY).unwrap();
        assert_eq!(serde_json::to_value(&bible).unwrap(), serde_json::to_value(fixture()).unwrap());
        assert_ne!(sealed, encrypt(&fixture(), &KEY).unwrap(), "le nonce ne se répète pas");
    }

    #[test]
    fn altered_file_or_wrong_key_is_refused() {
        let sealed = encrypt(&fixture(), &KEY).unwrap();
        assert!(decrypt(&sealed, &[8; 32]).unwrap_err().contains("another key"));
        // L'identifiant n'est qu'une indication : la clé elle-même est vérifiée.
        let mut relabelled = sealed.clone();
        relabelled[MAGIC.len()..][..KEY_ID_LEN].copy_from_slice(&key_id(&[8; 32]));
        assert!(decrypt(&relabelled, &[8; 32]).is_err());
        // Chaque octet est vérifié : en-tête, nonce, texte et tag.
        for i in 0..sealed.len() {
            let mut altered = sealed.clone();
            altered[i] ^= 1;
            assert!(decrypt(&altered, &KEY).is_err(), "octet {i}");
        }
        for len in 0..sealed.len() {
            assert!(decrypt(&sealed[..len], &KEY).is_err(), "tronqué à {len}");
        }
        assert!(decrypt(FIXTURE.as_bytes(), &KEY).is_err(), "JSON en clair renommé");
    }

    #[test]
    fn bible_without_credit_is_not_encoded() {
        let dir = std::env::temp_dir().join(format!("verso-licensed-credit-{}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        let source = dir.join("source.json");
        for json in without_credit() {
            fs::write(&source, &json).unwrap();
            assert!(encode_file_with(&source, &dir, &KEY).unwrap_err().contains("copyright"), "{json}");
        }
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 1, "aucun fichier chiffré créé");
        fs::write(&source, FIXTURE).unwrap();
        assert_eq!(encode_file_with(&source, &dir, &KEY).unwrap(), dir.join("bible-fac.vblic"));
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn key_is_64_hexadecimal_digits() {
        assert_eq!(parse_key(&"0a".repeat(32)), Some([10; 32]));
        assert_eq!(parse_key(&"FF".repeat(32)), Some([255; 32]));
        assert_eq!(parse_key(&"0a".repeat(31)), None);
        assert_eq!(parse_key(&"zz".repeat(32)), None);
        assert_eq!(parse_key(&format!("{}\n", "0a".repeat(32))), None);
    }

    /// La clé compilée est bien celle de l'environnement du build.
    #[test]
    fn build_key_follows_the_environment() {
        let expected = option_env!("VERSO_BIBLE_KEY").and_then(parse_key);
        assert_eq!(BUILD_KEY, expected);
    }

    #[test]
    fn licensed_files_are_recognised_by_their_extension() {
        assert!(is_licensed_file("bible-bds.vblic") && is_licensed_file("BIBLE-BDS.VBLIC"));
        assert!(!is_licensed_file("bible-bds.json") && !is_licensed_file("bible-bds.vbible"));
        assert_eq!(file_name("BDS"), "bible-bds.vblic");
    }
}
