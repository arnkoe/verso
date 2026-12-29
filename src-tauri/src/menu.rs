//! Menu natif de l'application, fenêtre Raccourcis et langue des titres natifs.

use std::cell::RefCell;

use tauri::menu::{
    IsMenuItem, Menu, MenuEvent, MenuItem, MenuItemKind, PredefinedMenuItem, Submenu,
    HELP_SUBMENU_ID, WINDOW_SUBMENU_ID,
};
use tauri::window::Color;
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder, Wry};

use crate::lang;

const MENU_SETTINGS: &str = "settings";
const MENU_SHORTCUTS: &str = "shortcuts";
#[cfg(target_os = "macos")]
const MENU_ABOUT: &str = "about-verso";
const MENU_ABOUT_HELP: &str = "about-verso-help";
const MENU_REPORT_PROBLEM: &str = "report-problem";
const MENU_SUGGEST_IDEA: &str = "suggest-idea";

/// Fond de la fenêtre Raccourcis en sombre (`--sidebar`).
const UTILITY_DARK_BG: Color = Color(0x1b, 0x1f, 0x24, 0xff);

/// Libellé en français, puis en anglais.
type Label = (&'static str, &'static str);

const ABOUT: Label = ("À propos de Verso", "About Verso");
const SHORTCUTS: Label = ("Raccourcis clavier", "Keyboard Shortcuts");
const CLOSE_WINDOW: Label = ("Fermer la fenêtre", "Close Window");

#[cfg(target_os = "macos")]
const QUIT: Label = ("Quitter Verso", "Quit Verso");
#[cfg(target_os = "windows")]
const QUIT: Label = ("Quitter Verso", "Exit Verso");
#[cfg(target_os = "macos")]
const MAXIMIZE: Label = ("Zoom", "Zoom");
#[cfg(not(target_os = "macos"))]
const MAXIMIZE: Label = ("Agrandir", "Maximize");

fn in_language((french, english): Label) -> &'static str {
    if lang::french() { french } else { english }
}

/// Chaque élément du menu avec ses libellés. Le menu garde ses éléments quand la
/// langue change : le remplacer par `set_menu` le retirerait un instant de toutes
/// les fenêtres sous Windows, projection comprise.
struct MenuLabels(Vec<(MenuItemKind<Wry>, Label)>);

/// Crée les éléments du menu en retenant leurs libellés.
struct MenuBuilder<'a> {
    app: &'a AppHandle,
    labels: RefCell<Vec<(MenuItemKind<Wry>, Label)>>,
}

impl MenuBuilder<'_> {
    fn item(&self, id: &str, label: Label, accelerator: Option<&str>) -> tauri::Result<MenuItem<Wry>> {
        let item = MenuItem::with_id(self.app, id, in_language(label), true, accelerator)?;
        self.labels.borrow_mut().push((MenuItemKind::MenuItem(item.clone()), label));
        Ok(item)
    }

    /// Commande du système, qui garde son raccourci et son comportement natifs.
    fn system(
        &self,
        create: fn(&AppHandle, Option<&str>) -> tauri::Result<PredefinedMenuItem<Wry>>,
        label: Label,
    ) -> tauri::Result<PredefinedMenuItem<Wry>> {
        let item = create(self.app, Some(in_language(label)))?;
        self.labels.borrow_mut().push((MenuItemKind::Predefined(item.clone()), label));
        Ok(item)
    }

    fn separator(&self) -> tauri::Result<PredefinedMenuItem<Wry>> {
        PredefinedMenuItem::separator(self.app)
    }

    fn submenu(&self, id: &str, label: Label, items: &[&dyn IsMenuItem<Wry>]) -> tauri::Result<Submenu<Wry>> {
        let submenu = Submenu::with_id_and_items(self.app, id, in_language(label), true, items)?;
        self.labels.borrow_mut().push((MenuItemKind::Submenu(submenu.clone()), label));
        Ok(submenu)
    }
}

pub fn build(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let b = MenuBuilder { app, labels: RefCell::default() };
    // Dans le menu Verso sur macOS, Fichier sur Windows, Aide ailleurs.
    let settings = b.item(MENU_SETTINGS, ("Réglages…", "Settings…"), Some("CmdOrCtrl+,"))?;

    #[cfg(target_os = "macos")]
    let app_menu = b.submenu(
        "verso-app-menu",
        ("Verso", "Verso"),
        &[
            &b.item(MENU_ABOUT, ABOUT, None)?,
            &b.separator()?,
            &settings,
            &b.separator()?,
            &b.system(PredefinedMenuItem::services, ("Services", "Services"))?,
            &b.separator()?,
            &b.system(PredefinedMenuItem::hide, ("Masquer Verso", "Hide Verso"))?,
            &b.system(PredefinedMenuItem::hide_others, ("Masquer les autres", "Hide Others"))?,
            &b.system(PredefinedMenuItem::show_all, ("Tout afficher", "Show All"))?,
            &b.separator()?,
            &b.system(PredefinedMenuItem::quit, QUIT)?,
        ],
    )?;

    #[cfg(any(target_os = "macos", target_os = "windows"))]
    let file_menu = b.submenu(
        "verso-file-menu",
        ("Fichier", "File"),
        &[
            #[cfg(target_os = "windows")]
            &settings,
            #[cfg(target_os = "windows")]
            &b.separator()?,
            &b.system(PredefinedMenuItem::close_window, CLOSE_WINDOW)?,
            #[cfg(target_os = "windows")]
            &b.system(PredefinedMenuItem::quit, QUIT)?,
        ],
    )?;

    let edit_menu = b.submenu(
        "verso-edit-menu",
        ("Édition", "Edit"),
        &[
            &b.system(PredefinedMenuItem::undo, ("Annuler", "Undo"))?,
            &b.system(PredefinedMenuItem::redo, ("Rétablir", "Redo"))?,
            &b.separator()?,
            &b.system(PredefinedMenuItem::cut, ("Couper", "Cut"))?,
            &b.system(PredefinedMenuItem::copy, ("Copier", "Copy"))?,
            &b.system(PredefinedMenuItem::paste, ("Coller", "Paste"))?,
            &b.system(PredefinedMenuItem::select_all, ("Tout sélectionner", "Select All"))?,
        ],
    )?;

    #[cfg(target_os = "macos")]
    let view_menu = b.submenu(
        "verso-view-menu",
        ("Présentation", "View"),
        &[&b.system(PredefinedMenuItem::fullscreen, ("Activer le mode plein écran", "Enter Full Screen"))?],
    )?;

    let window_menu = b.submenu(
        WINDOW_SUBMENU_ID,
        ("Fenêtre", "Window"),
        &[
            &b.system(PredefinedMenuItem::minimize, ("Réduire", "Minimize"))?,
            &b.system(PredefinedMenuItem::maximize, MAXIMIZE)?,
            &b.separator()?,
            &b.system(PredefinedMenuItem::close_window, CLOSE_WINDOW)?,
        ],
    )?;

    let help_menu = b.submenu(
        HELP_SUBMENU_ID,
        ("Aide", "Help"),
        &[
            #[cfg(not(any(target_os = "macos", target_os = "windows")))]
            &settings,
            #[cfg(not(any(target_os = "macos", target_os = "windows")))]
            &b.separator()?,
            &b.item(MENU_SHORTCUTS, SHORTCUTS, None)?,
            &b.separator()?,
            &b.item(MENU_REPORT_PROBLEM, ("Signaler un problème…", "Report a Problem…"), None)?,
            &b.item(MENU_SUGGEST_IDEA, ("Suggérer une idée…", "Suggest an Idea…"), None)?,
            &b.separator()?,
            &b.item(MENU_ABOUT_HELP, ABOUT, None)?,
        ],
    )?;

    app.manage(MenuLabels(b.labels.into_inner()));
    Menu::with_items(
        app,
        &[
            #[cfg(target_os = "macos")]
            &app_menu,
            #[cfg(any(target_os = "macos", target_os = "windows"))]
            &file_menu,
            &edit_menu,
            #[cfg(target_os = "macos")]
            &view_menu,
            &window_menu,
            &help_menu,
        ],
    )
}

pub fn on_event(app: &AppHandle, event: MenuEvent) {
    let _ = match event.id().as_ref() {
        MENU_SETTINGS => open_operator_modal(app, "open-settings"),
        MENU_SHORTCUTS => open_shortcuts_window(app),
        #[cfg(target_os = "macos")]
        MENU_ABOUT => open_operator_modal(app, "open-about"),
        MENU_ABOUT_HELP => open_operator_modal(app, "open-about"),
        MENU_REPORT_PROBLEM => open_operator_modal(app, "open-feedback-bug"),
        MENU_SUGGEST_IDEA => open_operator_modal(app, "open-feedback-idea"),
        _ => Ok(()),
    };
}

/// Aligne le menu natif et le titre de la fenêtre Raccourcis sur la langue choisie
/// dans l'interface web.
#[tauri::command]
pub fn set_menu_language(app: AppHandle, lang: String) -> Result<(), String> {
    lang::set_french(lang == "fr");
    apply_language(&app, &lang).map_err(|e| e.to_string())
}

fn apply_language(app: &AppHandle, lang: &str) -> tauri::Result<()> {
    for (item, label) in &app.state::<MenuLabels>().0 {
        let text = in_language(*label);
        match item {
            MenuItemKind::MenuItem(item) => item.set_text(text)?,
            MenuItemKind::Predefined(item) => item.set_text(text)?,
            MenuItemKind::Submenu(submenu) => submenu.set_text(text)?,
            _ => {}
        }
    }
    if let Some(window) = app.get_webview_window("shortcuts") {
        window.set_title(in_language(SHORTCUTS))?;
    }
    app.emit("language-changed", lang)
}

/// Construit au plus une fois la fenêtre Raccourcis. La page dédiée ne charge
/// aucun des contenus lourds de l'opérateur.
fn ensure_shortcuts_window(
    app: &AppHandle,
    visible: bool,
) -> tauri::Result<tauri::WebviewWindow> {
    if let Some(window) = app.get_webview_window("shortcuts") {
        return Ok(window);
    }

    let builder = WebviewWindowBuilder::new(
        app,
        "shortcuts",
        WebviewUrl::App("utility.html".into()),
    )
    .title(in_language(SHORTCUTS))
    .inner_size(620.0, 720.0)
    .min_inner_size(540.0, 480.0)
    .visible(visible)
    .focused(visible)
    .center();
    let builder = if crate::is_dark(app, "operator_theme") {
        builder.background_color(UTILITY_DARK_BG)
    } else {
        builder
    };
    builder.build()
}

/// Préchauffe la fenêtre Raccourcis en arrière-plan après le chargement de
/// l'opérateur.
#[tauri::command]
pub fn warm_shortcuts_window(app: AppHandle) -> Result<(), String> {
    // Sous Windows, une WebView2 construite invisible puis réaffichée peut
    // rester blanche. On la crée donc seulement au moment où l'utilisateur
    // l'ouvre. Les autres plateformes conservent le préchauffage.
    #[cfg(target_os = "windows")]
    {
        let _ = app;
        Ok(())
    }
    #[cfg(not(target_os = "windows"))]
    {
        ensure_shortcuts_window(&app, false)
            .map(|_| ())
            .map_err(|e| e.to_string())
    }
}

/// Affiche la fenêtre Raccourcis déjà préchauffée, ou la construit au premier
/// usage si l'utilisateur ouvre le menu avant la fin du préchauffage.
fn open_shortcuts_window(app: &AppHandle) -> tauri::Result<()> {
    let window = ensure_shortcuts_window(app, true)?;
    window.emit("utility-opened", ())?;
    window.show()?;
    window.unminimize()?;
    window.set_focus()?;
    Ok(())
}

/// Ouvre les Réglages ou À propos, des modales de la fenêtre opérateur : celle-ci
/// passe au premier plan et sa page, prévenue par `event`, fait le reste (voir
/// settings.js et about.js).
fn open_operator_modal(app: &AppHandle, event: &str) -> tauri::Result<()> {
    if let Some(window) = app.get_webview_window("operator") {
        window.emit(event, ())?;
        window.unminimize()?;
        window.set_focus()?;
    }
    Ok(())
}
