//! Dernier état projeté (`projection_state.json`).

use std::fs;
use std::path::{Path, PathBuf};

use tauri::AppHandle;

use super::*;

fn projection_state_path(app: &AppHandle) -> PathBuf {
    data_dir(app).join("projection_state.json")
}

pub fn read_projection_state(app: &AppHandle, state: &AppState) -> serde_json::Value {
    if let Some(current) = state.projection.lock().unwrap().as_ref() {
        return current.clone();
    }
    read_projection_state_in(&projection_state_path(app))
}

/// Fichier absent, illisible ou d'une autre forme : aucun état à reprendre.
fn read_projection_state_in(path: &Path) -> serde_json::Value {
    fs::read(path)
        .ok()
        .and_then(|b| serde_json::from_slice(&b).ok())
        .filter(serde_json::Value::is_object)
        .unwrap_or(serde_json::Value::Null)
}

/// Garde l'état en mémoire, pour une fenêtre de projection ouverte plus tard.
pub fn remember_projection_state(state: &AppState, payload: &serde_json::Value) {
    *state.projection.lock().unwrap() = Some(payload.clone());
}

/// Garde l'état sur le disque, pour le lancement suivant. Le texte d'une Bible sous
/// licence n'y va jamais : l'écran est alors vide au lancement suivant.
pub fn save_projection_state(app: &AppHandle, payload: &serde_json::Value) -> Result<(), String> {
    save_projection_state_in(&projection_state_path(app), &bibles_dir(app), payload)
}

fn save_projection_state_in(path: &Path, bibles_dir: &Path, payload: &serde_json::Value) -> Result<(), String> {
    let blank = serde_json::json!({ "type": "blank" });
    let saved = if shows_licensed_bible(bibles_dir, payload) { &blank } else { payload };
    let json = serde_json::to_vec(saved).map_err(|e| format!("Sérialisation état : {e}"))?;
    write_atomic(path, &json)
}

/// Vrai si l'état contient un verset d'une Bible sous licence, à l'écran ou masqué
/// par l'opérateur (`previous`). La présence du fichier chiffré suffit : le
/// déchiffrer à chaque verset ralentirait la projection.
pub(super) fn shows_licensed_bible(bibles_dir: &Path, payload: &serde_json::Value) -> bool {
    [payload, &payload["previous"]].into_iter().any(|shown| {
        shown["bibleCode"]
            .as_str()
            .is_some_and(|code| bibles_dir.join(crate::licensed::file_name(code)).exists())
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::licensed::tests as licensed;
    use crate::storage::test_support::test_dir;

    /// Le verset projeté d'une Bible sous licence n'est jamais écrit, même masqué
    /// par l'opérateur, et l'enregistrement efface le verset précédent.
    #[test]
    fn projected_licensed_text_is_not_saved() {
        let dir = test_dir("licensed-projection");
        licensed::install(&dir, licensed::FIXTURE);
        let path = dir.join("projection_state.json");
        let saved = |state: &serde_json::Value| -> serde_json::Value {
            save_projection_state_in(&path, &dir, state).unwrap();
            serde_json::from_slice(&fs::read(&path).unwrap()).unwrap()
        };
        let verse = |code: &str| serde_json::json!({ "type": "bible", "bibleCode": code, "text": "Un verset" });
        let hidden = |code: &str| serde_json::json!({ "type": "blank", "previous": verse(code) });

        for free in [verse("LSG"), hidden("LSG"), serde_json::json!({ "type": "image", "filename": "a.png" })] {
            assert_eq!(saved(&free), free);
        }
        for licensed in [verse("FAC"), hidden("FAC")] {
            saved(&verse("LSG"));
            assert_eq!(saved(&licensed), serde_json::json!({ "type": "blank" }));
        }
        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn odd_files_give_no_state() {
        let dir = test_dir("projection-odd");
        let path = dir.join("projection_state.json");
        assert!(read_projection_state_in(&path).is_null());
        for text in ["", "{", "null", "3", "\"blank\"", "[{}]"] {
            fs::write(&path, text).unwrap();
            assert!(read_projection_state_in(&path).is_null(), "{text}");
        }
        // Champs inconnus d'une autre version : rendus tels quels à l'interface.
        let state = serde_json::json!({ "type": "song", "futur": { "a": [1] } });
        save_projection_state_in(&path, &dir, &state).unwrap();
        assert_eq!(read_projection_state_in(&path), state);
        fs::remove_dir_all(dir).unwrap();
    }

    /// `set_projection_state` garde l'état en mémoire, l'envoie, puis l'enregistre,
    /// une commande après l'autre : le fichier finit sur le dernier état envoyé, et
    /// la mémoire l'a même si l'enregistrement échoue.
    #[test]
    fn the_last_state_sent_is_the_one_saved() {
        let dir = test_dir("projection-order");
        let path = dir.join("projection_state.json");
        let state = AppState::default();
        let verse = |n: usize| serde_json::json!({ "type": "song", "active": n });
        for n in 0..200 {
            remember_projection_state(&state, &verse(n));
            save_projection_state_in(&path, &dir, &verse(n)).unwrap();
        }
        assert_eq!(read_projection_state_in(&path), verse(199));
        assert_eq!(state.projection.lock().unwrap().as_ref(), Some(&verse(199)));

        remember_projection_state(&state, &verse(200));
        assert!(save_projection_state_in(&dir.join("absent/x.json"), &dir, &verse(200)).is_err());
        assert_eq!(state.projection.lock().unwrap().as_ref(), Some(&verse(200)));
        assert_eq!(read_projection_state_in(&path), verse(199));
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 1);
        fs::remove_dir_all(dir).unwrap();
    }
}
