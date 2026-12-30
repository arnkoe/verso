//! Réglages choisis par l'utilisateur (`settings.json`).

use std::fs;
use std::path::{Path, PathBuf};

use tauri::AppHandle;

use super::*;
use crate::lang::msg;

type Settings = serde_json::Map<String, serde_json::Value>;

/// Réglages que l'interface peut enregistrer dans `settings.json`.
const SETTING_KEYS: &[&str] = &[
    "projection_screen",
    "default_bible",
    "language",
    "projection_align",
    "projection_valign",
    "projection_font",
    "operator_theme",
    "projection_theme",
];

fn settings_path(app: &AppHandle) -> PathBuf {
    data_dir(app).join("settings.json")
}

/// Fichier absent ou illisible comme JSON : réglages vides, que l'interface
/// complète avec sa copie locale. Une erreur de lecture est remontée, pour ne
/// pas remplacer un fichier valide mais momentanément inaccessible.
fn read_settings_file(path: &Path) -> Result<Settings, String> {
    match fs::read(path) {
        Ok(bytes) => Ok(from_user_json(&bytes).unwrap_or_default()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(Settings::new()),
        Err(e) => Err(msg!("Lecture des réglages : {e}", "Settings read error: {e}")),
    }
}

/// Fusionne `changes` dans le fichier, sans toucher aux autres réglages.
fn merge_settings_file(path: &Path, changes: Settings) -> Result<(), String> {
    if let Some(key) = changes.keys().find(|k| !SETTING_KEYS.contains(&k.as_str())) {
        return Err(msg!("Réglage inconnu : {key}", "Unknown setting: {key}"));
    }
    let mut settings = read_settings_file(path)?;
    settings.extend(changes);
    let json = serde_json::to_vec_pretty(&settings).map_err(|e| e.to_string())?;
    write_atomic(path, &json)
}

pub fn read_settings(app: &AppHandle, state: &AppState) -> Result<Settings, String> {
    let _guard = state.settings.lock().map_err(|e| e.to_string())?;
    read_settings_file(&settings_path(app))
}

pub fn save_settings(app: &AppHandle, state: &AppState, changes: Settings) -> Result<(), String> {
    let _guard = state.settings.lock().map_err(|e| e.to_string())?;
    merge_settings_file(&settings_path(app), changes)
}

#[cfg(test)]
mod tests {
    use std::time::{SystemTime, UNIX_EPOCH};

    use super::*;

    #[test]
    fn settings_are_merged_and_survive_a_damaged_file() {
        let nonce = SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_nanos();
        let dir = std::env::temp_dir().join(format!("verso-settings-{nonce}"));
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("settings.json");
        let change = |v: serde_json::Value| v.as_object().unwrap().clone();

        assert!(read_settings_file(&path).unwrap().is_empty());
        merge_settings_file(&path, change(serde_json::json!({ "default_bible": "LSG" }))).unwrap();
        merge_settings_file(&path, change(serde_json::json!({ "language": "fr" }))).unwrap();
        let settings = read_settings_file(&path).unwrap();
        assert_eq!(settings["default_bible"], "LSG");
        assert_eq!(settings["language"], "fr");

        let layout = serde_json::json!({ "projection_align": "center", "projection_valign": "center" });
        merge_settings_file(&path, change(layout)).unwrap();
        let settings = read_settings_file(&path).unwrap();
        assert_eq!(settings["projection_align"], "center");
        assert_eq!(settings["projection_valign"], "center");
        assert_eq!(settings["language"], "fr");

        assert!(merge_settings_file(&path, change(serde_json::json!({ "autre": 1 }))).is_err());
        assert_eq!(read_settings_file(&path).unwrap(), settings);

        fs::write(&path, b"{ \"language\": ").unwrap();
        assert!(read_settings_file(&path).unwrap().is_empty());
        merge_settings_file(&path, change(serde_json::json!({ "language": "en" }))).unwrap();
        assert_eq!(read_settings_file(&path).unwrap()["language"], "en");

        fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn odd_files_never_block_the_settings() {
        let dir = test_support::test_dir("settings-odd");
        let path = dir.join("settings.json");
        let english = serde_json::json!({ "language": "en" });
        for text in ["", "null", "[]", "3", "\"fr\"", "{\"language\":}"] {
            fs::write(&path, text).unwrap();
            assert!(read_settings_file(&path).unwrap().is_empty(), "{text}");
            merge_settings_file(&path, english.as_object().unwrap().clone()).unwrap();
            assert_eq!(read_settings_file(&path).unwrap()["language"], "en", "{text}");
        }
        // Réglage d'une autre version, valeur inattendue : gardés tels quels.
        fs::write(&path, r#"{"ancien":[1],"projection_align":7,"projection_screen":null}"#).unwrap();
        merge_settings_file(&path, english.as_object().unwrap().clone()).unwrap();
        let settings = read_settings_file(&path).unwrap();
        assert_eq!(settings["ancien"], serde_json::json!([1]));
        assert_eq!(settings["projection_align"], 7);
        assert!(settings["projection_screen"].is_null());
        // Bloc-notes de Windows : BOM, puis UTF-16.
        let text = "\u{feff}{\"language\":\"fr\"}";
        let utf16: Vec<u8> = text.encode_utf16().flat_map(u16::to_le_bytes).collect();
        for bytes in [text.as_bytes(), &utf16] {
            fs::write(&path, bytes).unwrap();
            assert_eq!(read_settings_file(&path).unwrap()["language"], "fr");
        }
        // Fichier présent mais illisible : erreur, sans rien remplacer.
        fs::remove_file(&path).unwrap();
        fs::create_dir(&path).unwrap();
        assert!(read_settings_file(&path).is_err());
        assert!(merge_settings_file(&path, english.as_object().unwrap().clone()).is_err());
        fs::remove_dir_all(dir).unwrap();
    }

    /// Les huit réglages enregistrés en même temps par plusieurs fenêtres.
    #[test]
    fn simultaneous_changes_are_all_kept() {
        let dir = test_support::test_dir("settings-race");
        let path = dir.join("settings.json");
        let state = AppState::default();
        std::thread::scope(|scope| {
            for key in SETTING_KEYS {
                let (path, state) = (&path, &state);
                scope.spawn(move || {
                    for i in 0..20 {
                        let _guard = state.settings.lock().unwrap();
                        merge_settings_file(path, Settings::from_iter([(key.to_string(), i.into())])).unwrap();
                    }
                });
            }
        });
        let settings = read_settings_file(&path).unwrap();
        assert!(SETTING_KEYS.iter().all(|key| settings[*key] == 19), "{settings:?}");
        fs::remove_dir_all(dir).unwrap();
    }
}
