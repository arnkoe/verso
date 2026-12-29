//! Chiffre une Bible JSON en Bible sous licence `bible-<slug>.vblic`, avec la clé
//! de la variable d'environnement `VERSO_BIBLE_KEY` (64 chiffres hexadécimaux,
//! par exemple produits par `openssl rand -hex 32`).
//!
//! `cargo run --example encode_bible -- <bible.json> <dossier de sortie>`
//!
//! Un exemple, et non un binaire : Tauri empaquette les binaires du projet.

use std::path::Path;
use std::process::ExitCode;

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let [source, dest_dir] = args.as_slice() else {
        eprintln!("Usage : encode_bible <bible.json> <dossier de sortie>");
        return ExitCode::FAILURE;
    };
    match verso_lib::encode_licensed_bible(Path::new(source), Path::new(dest_dir)) {
        Ok(path) => {
            println!("{}", path.display());
            ExitCode::SUCCESS
        }
        Err(error) => {
            eprintln!("{error}");
            ExitCode::FAILURE
        }
    }
}
