//! Écrans branchés, avec un nom lisible par l'utilisateur.

use serde::Serialize;
use tauri::{AppHandle, Manager};

use crate::lang::msg;

#[derive(Serialize, Clone)]
pub struct MonitorInfo {
    name: String,
    x: i32,
    y: i32,
    width: u32,
    height: u32,
    is_primary: bool,
    /// Vrai si l'écran est une dalle intégrée (laptop) sans nom de modèle
    /// exposé par l'OS : le front affiche alors « Écran intégré ».
    is_internal: bool,
}

/// macOS : map `model_number` -> nom lisible (marque/modèle) via NSScreen.
///
/// tao (le backend fenêtre de Tauri) ne nous transmet que la chaîne
/// "Monitor #<N>", où N = `CGDisplayModelNumber(displayID)` (cf. tao
/// platform_impl/macos/monitor.rs). Tauri jette le `CGDirectDisplayID`, donc on
/// ne peut pas joindre par l'ID. On recompose ici, pour chaque NSScreen, le même
/// N (NSScreen -> NSScreenNumber = displayID -> CGDisplayModelNumber) et on
/// l'associe au `localizedName`. La jointure utilise donc exactement la valeur
/// que tao a utilisée pour fabriquer la chaîne : elle ne peut pas diverger.
/// Doit s'exécuter sur le thread principal (NSScreen.screens l'exige).
#[cfg(target_os = "macos")]
fn macos_names_by_model(app: &AppHandle) -> std::collections::HashMap<u32, String> {
    use std::sync::mpsc;

    let (tx, rx) = mpsc::channel();
    // run_on_main_thread garantit l'accès UI thread-safe.
    let _ = app.run_on_main_thread(move || {
        use objc2_app_kit::NSScreen;
        use objc2_core_graphics::CGDisplayModelNumber;
        use objc2_foundation::{ns_string, MainThreadMarker, NSNumber};

        let mut map = std::collections::HashMap::new();
        // run_on_main_thread nous place bien sur le thread principal.
        let mtm = unsafe { MainThreadMarker::new_unchecked() };
        for screen in NSScreen::screens(mtm).iter() {
            let desc = screen.deviceDescription();
            let Some(obj) = desc.objectForKey(ns_string!("NSScreenNumber")) else {
                continue;
            };
            let Ok(num) = obj.downcast::<NSNumber>() else { continue };
            let display_id = num.unsignedIntValue();
            // Même calcul que tao pour reconstruire le "Monitor #<N>".
            let model = CGDisplayModelNumber(display_id);
            map.insert(model, screen.localizedName().to_string());
        }
        let _ = tx.send(map);
    });
    rx.recv().unwrap_or_default()
}

/// Extrait le model_number du nom tao ("Monitor #<N>").
#[cfg(target_os = "macos")]
fn parse_model_number(tao_name: &str) -> Option<u32> {
    tao_name.rsplit('#').next()?.trim().parse().ok()
}

/// Info écran résolue côté Windows pour un nom GDI donné.
#[cfg(target_os = "windows")]
#[derive(Default, Clone)]
struct WinMonitor {
    /// Nom lisible (marque/modèle issu de l'EDID), vide si indisponible.
    name: String,
    /// Vrai si la sortie est une dalle intégrée (laptop) : Windows ne fournit
    /// alors pas de `monitorFriendlyDeviceName`. Le front affiche « Écran
    /// intégré » plutôt que le repli numéroté.
    internal: bool,
}

/// Windows : map nom GDI ("\\.\DISPLAY<N>") -> info écran (nom lisible + interne).
///
/// tao renvoie sur Windows le nom GDI (`szDevice`, ex. "\\.\DISPLAY1"). Le nom
/// lisible (issu de l'EDID, ex. "DELL U2419H") n'est exposé que par l'API
/// DisplayConfig. On énumère les chemins d'affichage actifs ; pour chacun on
/// demande le nom source (`viewGdiDeviceName` == le `szDevice` de tao) puis le
/// nom cible (`monitorFriendlyDeviceName`), et on associe les deux. La jointure
/// se fait donc sur exactement la chaîne que tao a utilisée. Les dalles
/// intégrées (laptop) n'ont pas de nom convivial : on les repère via
/// `outputTechnology == INTERNAL` pour que le front affiche « Écran intégré ».
#[cfg(target_os = "windows")]
fn windows_names_by_gdi() -> std::collections::HashMap<String, WinMonitor> {
    use windows::Win32::Devices::Display::{
        DisplayConfigGetDeviceInfo, GetDisplayConfigBufferSizes, QueryDisplayConfig,
        DISPLAYCONFIG_DEVICE_INFO_GET_SOURCE_NAME, DISPLAYCONFIG_DEVICE_INFO_GET_TARGET_NAME,
        DISPLAYCONFIG_MODE_INFO, DISPLAYCONFIG_OUTPUT_TECHNOLOGY_INTERNAL, DISPLAYCONFIG_PATH_INFO,
        DISPLAYCONFIG_SOURCE_DEVICE_NAME, DISPLAYCONFIG_TARGET_DEVICE_NAME, QDC_ONLY_ACTIVE_PATHS,
    };
    use windows::Win32::Foundation::ERROR_SUCCESS;

    let mut map = std::collections::HashMap::new();

    let mut path_count: u32 = 0;
    let mut mode_count: u32 = 0;
    // SAFETY : appels FFI ; les pointeurs proviennent de vecteurs dimensionnés
    // par GetDisplayConfigBufferSizes juste avant.
    unsafe {
        if GetDisplayConfigBufferSizes(QDC_ONLY_ACTIVE_PATHS, &mut path_count, &mut mode_count)
            != ERROR_SUCCESS
        {
            return map;
        }

        let mut paths = vec![DISPLAYCONFIG_PATH_INFO::default(); path_count as usize];
        let mut modes = vec![DISPLAYCONFIG_MODE_INFO::default(); mode_count as usize];

        if QueryDisplayConfig(
            QDC_ONLY_ACTIVE_PATHS,
            &mut path_count,
            paths.as_mut_ptr(),
            &mut mode_count,
            modes.as_mut_ptr(),
            None,
        ) != ERROR_SUCCESS
        {
            return map;
        }

        for path in paths.iter().take(path_count as usize) {
            // Nom GDI de la source ("\\.\DISPLAY<N>").
            let mut source = DISPLAYCONFIG_SOURCE_DEVICE_NAME::default();
            source.header.r#type = DISPLAYCONFIG_DEVICE_INFO_GET_SOURCE_NAME;
            source.header.size = std::mem::size_of::<DISPLAYCONFIG_SOURCE_DEVICE_NAME>() as u32;
            source.header.adapterId = path.sourceInfo.adapterId;
            source.header.id = path.sourceInfo.id;
            if DisplayConfigGetDeviceInfo(&mut source.header) != ERROR_SUCCESS.0 as i32 {
                continue;
            }
            let gdi = wchar_to_string(&source.viewGdiDeviceName);
            let gdi = gdi.trim().to_string();
            if gdi.is_empty() {
                continue;
            }

            // Nom lisible de la cible (marque/modèle issus de l'EDID).
            let mut target = DISPLAYCONFIG_TARGET_DEVICE_NAME::default();
            target.header.r#type = DISPLAYCONFIG_DEVICE_INFO_GET_TARGET_NAME;
            target.header.size = std::mem::size_of::<DISPLAYCONFIG_TARGET_DEVICE_NAME>() as u32;
            target.header.adapterId = path.targetInfo.adapterId;
            target.header.id = path.targetInfo.id;
            if DisplayConfigGetDeviceInfo(&mut target.header) != ERROR_SUCCESS.0 as i32 {
                continue;
            }
            let friendly = wchar_to_string(&target.monitorFriendlyDeviceName);
            let friendly = friendly.trim().to_string();
            let internal = target.outputTechnology == DISPLAYCONFIG_OUTPUT_TECHNOLOGY_INTERNAL;
            map.insert(
                gdi,
                WinMonitor {
                    name: friendly,
                    internal,
                },
            );
        }
    }

    map
}

/// Convertit un tableau wchar terminé par NUL en String.
#[cfg(target_os = "windows")]
fn wchar_to_string(buf: &[u16]) -> String {
    let len = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
    String::from_utf16_lossy(&buf[..len])
}

/// Liste les écrans disponibles.
#[tauri::command]
pub fn list_monitors(app: AppHandle) -> Result<Vec<MonitorInfo>, String> {
    let win = app
        .get_webview_window("operator")
        .ok_or_else(|| msg!("Fenêtre opérateur introuvable", "Operator window not found"))?;
    let monitors = win.available_monitors().map_err(|e| e.to_string())?;
    let primary = win.primary_monitor().map_err(|e| e.to_string())?;
    let primary_pos = primary.as_ref().map(|m| *m.position());

    #[cfg(target_os = "macos")]
    let names = macos_names_by_model(&app);

    #[cfg(target_os = "windows")]
    let names = windows_names_by_gdi();

    Ok(monitors
        .into_iter()
        .map(|m| {
            let pos = m.position();
            let size = m.size();
            let is_primary = primary_pos == Some(*pos);
            // Sans nom, l'interface numérote l'écran dans sa langue.
            let raw = m.name().cloned().unwrap_or_default();

            // Sur macOS, remplace "Monitor #<N>" par le nom lisible si trouvé.
            #[cfg(target_os = "macos")]
            let (name, is_internal) = (
                parse_model_number(&raw)
                    .and_then(|n| names.get(&n).cloned())
                    .filter(|s| !s.is_empty())
                    .unwrap_or(raw),
                false,
            );
            // Sur Windows, remplace le nom GDI ("\\.\DISPLAY<N>") par le nom
            // lisible (marque/modèle) si trouvé. Sinon, on renvoie une chaîne
            // vide plutôt que le nom GDI brut : le front affiche alors « Écran
            // intégré » (dalle laptop) ou le repli numéroté « Écran N ».
            #[cfg(target_os = "windows")]
            let (name, is_internal) = {
                let matched = names.get(raw.trim()).cloned().unwrap_or_default();
                (matched.name, matched.internal)
            };
            #[cfg(not(any(target_os = "macos", target_os = "windows")))]
            let (name, is_internal) = (raw, false);

            MonitorInfo {
                name,
                x: pos.x,
                y: pos.y,
                width: size.width,
                height: size.height,
                is_primary,
                is_internal,
            }
        })
        .collect())
}
