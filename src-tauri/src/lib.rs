mod lang;
mod library;
mod licensed;
mod menu;
mod monitors;
mod openlyrics;
mod storage;
mod sync;
mod zefania;

use serde::Serialize;
use tauri::window::Color;
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindowBuilder};

use lang::msg;
use storage::{AppState, Song, SongSummary, Verse};

/// Pour l'outil `examples/encode_bible.rs`.
#[doc(hidden)]
pub use licensed::encode_file as encode_licensed_bible;

// ─── CHANTS ─────────────────────────────────────────────────────────────────

#[tauri::command]
fn list_songs(app: AppHandle, state: tauri::State<AppState>) -> Result<Vec<SongSummary>, String> {
    let hidden = library::hidden_files(&app);
    storage::with_songs(&app, &state, |songs| {
        songs
            .iter()
            .filter(|s| !hidden.contains(&s.file))
            .map(|s| SongSummary {
                id: s.id,
                title: s.title.clone(),
                songbook_code: s.songbook_code.clone(),
                source_number: s.source_number,
                incipits: s
                    .verses
                    .iter()
                    .filter_map(|v| v.text.lines().next())
                    .map(|l| l.trim().to_string())
                    .filter(|l| !l.is_empty())
                    .collect(),
            })
            .collect()
    })
}

/// Chant chargé dans l'opérateur. `read_only` : recueil fourni avec Verso,
/// non modifiable sur ce poste.
#[derive(Serialize)]
struct LoadedSong {
    #[serde(flatten)]
    song: Song,
    read_only: bool,
}

#[tauri::command]
fn get_song(app: AppHandle, state: tauri::State<AppState>, id: i64) -> Result<LoadedSong, String> {
    let song = storage::with_songs(&app, &state, |songs| {
        songs.iter().find(|s| s.id == id).cloned()
    })?
    .ok_or_else(|| msg!("Chant introuvable", "Song not found"))?;
    let read_only = library::is_read_only(&app, &song.file);
    Ok(LoadedSong { song, read_only })
}

#[tauri::command]
fn update_song(
    app: AppHandle,
    state: tauri::State<AppState>,
    id: i64,
    verses: Vec<Verse>,
) -> Result<(), String> {
    if verses.is_empty() {
        return Err(msg!("Le chant doit avoir au moins une strophe.", "The song needs at least one verse."));
    }
    storage::update_song(&app, &state, id, verses)
}

// ─── BIBLE ──────────────────────────────────────────────────────────────────

#[derive(Serialize)]
struct BooksResponse {
    bible_code: String,
    books: Vec<String>,
    /// Nombre de chapitres de chaque livre, dans l'ordre de `books`.
    chapter_counts: Vec<usize>,
}

#[tauri::command]
fn list_bibles(app: AppHandle) -> Vec<storage::ContentName> {
    storage::list_bibles_named(&app)
}

#[tauri::command]
fn list_songbooks(app: AppHandle) -> Vec<storage::ContentName> {
    storage::list_songbooks(&app)
}

#[tauri::command]
fn bible_books(
    app: AppHandle,
    state: tauri::State<AppState>,
    bible_code: String,
) -> Result<BooksResponse, String> {
    let bible = storage::load_bible(&app, &state, &bible_code)?;
    Ok(BooksResponse {
        bible_code,
        books: bible.books.iter().map(|b| b.name.clone()).collect(),
        chapter_counts: bible.books.iter().map(|b| b.chapters.len()).collect(),
    })
}

#[derive(serde::Serialize)]
struct ChapterResponse {
    /// Texte des versets, dans l'ordre : `verses[v]` est le verset v+1.
    verses: Vec<String>,
    copyright: Option<String>,
}

/// Chapitre d'un livre désigné par son nom exact, comme le renvoie `bible_books`.
/// La saisie de l'opérateur est interprétée par l'interface (`bible-refs.js`).
#[tauri::command]
fn bible_chapter(
    app: AppHandle,
    state: tauri::State<AppState>,
    bible_code: String,
    book: String,
    chapter: usize,
) -> Result<ChapterResponse, String> {
    let bible = storage::load_bible(&app, &state, &bible_code)?;
    let verses = bible
        .chapter(&book, chapter)
        .ok_or_else(|| msg!("Référence introuvable", "Reference not found"))?;
    Ok(ChapterResponse {
        verses: verses.to_vec(),
        copyright: bible.bible_copyright.clone(),
    })
}

// ─── PDF & IMAGES ───────────────────────────────────────────────────────────

/// Ouvre un dossier dans le gestionnaire de fichiers natif.
fn open_dir(path: &std::path::Path) -> Result<(), String> {
    let path = path.as_os_str();

    #[cfg(target_os = "macos")]
    let mut cmd = {
        let mut c = std::process::Command::new("open");
        c.arg(path);
        c
    };
    #[cfg(target_os = "windows")]
    let mut cmd = {
        let mut c = std::process::Command::new("explorer");
        c.arg(path);
        c
    };
    #[cfg(all(unix, not(target_os = "macos")))]
    let mut cmd = {
        let mut c = std::process::Command::new("xdg-open");
        c.arg(path);
        c
    };

    cmd.spawn()
        .map(|_| ())
        .map_err(|e| format!("Ouverture du dossier échouée : {e}"))
}

/// Ouvre le dossier Verso (racine des données : recueils, bibles, médias) dans
/// le gestionnaire de fichiers natif.
#[tauri::command]
fn reveal_verso_dir(app: AppHandle) -> Result<(), String> {
    open_dir(&storage::data_dir(&app))
}

/// Chemin absolu d'un média, pour `convertFileSrc` (asset:// protocol).
#[tauri::command]
fn media_path(app: AppHandle, kind: String, filename: String) -> Result<String, String> {
    storage::media_path(&app, &kind, &filename).map(|path| path.to_string_lossy().to_string())
}

// ─── GESTION DES CONTENUS (Réglages) ───────────────────────────────────────────

/// Liste les contenus d'un type (`songbooks`, `bibles`, `pdf`, `images`) : nom de
/// fichier et libellé affichable.
#[tauri::command]
fn list_content(app: AppHandle, kind: String) -> Result<Vec<storage::ContentEntry>, String> {
    storage::list_content(&app, &kind)
}

/// Importe un fichier (chemin source absolu) dans le dossier du type donné.
/// Renvoie le recueil ou la Bible de même code déjà en place, sans rien écrire,
/// tant que `replace` est faux.
#[tauri::command]
async fn import_content(
    app: AppHandle,
    kind: String,
    source: String,
    replace: bool,
) -> Result<Option<storage::ContentName>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        storage::import_content(&app, &state, &kind, &source, replace)
    })
    .await
    .map_err(|e| msg!("Ajout interrompu : {e}", "Adding interrupted: {e}"))?
}

/// Supprime un contenu (par nom de fichier) du dossier du type donné.
#[tauri::command]
fn delete_content(
    app: AppHandle,
    state: tauri::State<AppState>,
    kind: String,
    filename: String,
) -> Result<(), String> {
    storage::delete_content(&app, &state, &kind, &filename)
}

/// Change le nom et le code d'un recueil ou d'une Bible de l'utilisateur. Renvoie
/// le nom du fichier, qui suit le code.
#[tauri::command]
async fn rename_content(
    app: AppHandle,
    kind: String,
    filename: String,
    name: String,
    code: String,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        storage::rename_content(&app, &state, &kind, &filename, &name, &code)
    })
    .await
    .map_err(|e| msg!("Modification interrompue : {e}", "Editing interrupted: {e}"))?
}

/// Affiche ou masque un contenu fourni avec Verso.
#[tauri::command]
fn set_content_visible(app: AppHandle, filename: String, visible: bool) -> Result<(), String> {
    library::set_visible(&app, &filename, visible)
}

/// Télécharge les corrections des contenus fournis avec Verso. Renvoie les types de
/// contenu modifiés, pour que l'interface ne recharge que ceux-là.
#[tauri::command]
async fn update_library(app: AppHandle) -> Result<Vec<String>, String> {
    library::update_online(&app).await
}

/// Importe des fichiers OpenLyrics (`.xml` ou `.zip`) dans un nouveau recueil.
/// Exécuté hors du thread principal : une grosse archive ne fige pas l'interface.
#[tauri::command]
async fn import_openlyrics(
    app: AppHandle,
    sources: Vec<String>,
    name: String,
    code: String,
) -> Result<storage::OpenLyricsImport, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        storage::import_openlyrics(&app, &state, &sources, &name, &code)
    })
    .await
    .map_err(|e| msg!("Ajout interrompu : {e}", "Adding interrupted: {e}"))?
}

/// Bible Zefania d'un fichier `.xml`, avec le nom et le code proposés.
#[tauri::command]
async fn zefania_candidate(source: String) -> Result<storage::ZefaniaCandidate, String> {
    tauri::async_runtime::spawn_blocking(move || storage::zefania_candidate(&source))
        .await
        .map_err(|e| msg!("Lecture interrompue : {e}", "Reading interrupted: {e}"))?
}

/// Importe la Bible Zefania du fichier `.xml` `source` sous le nom et le code
/// choisis.
#[tauri::command]
async fn import_zefania(app: AppHandle, source: String, name: String, code: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        storage::import_zefania(&app, &state, &source, &name, &code)
    })
    .await
    .map_err(|e| msg!("Ajout interrompu : {e}", "Adding interrupted: {e}"))?
}

/// Exporte un recueil ou une Bible au format Verso (`.vsongs` / `.vbible`).
#[tauri::command]
async fn export_content(app: AppHandle, kind: String, filename: String, dest: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || storage::export_content(&app, &kind, &filename, &dest))
        .await
        .map_err(|e| msg!("Export interrompu : {e}", "Export interrupted: {e}"))?
}

/// Exporte un recueil en archive `.zip` d'un fichier OpenLyrics par chant.
#[tauri::command]
async fn export_openlyrics(app: AppHandle, filename: String, dest: String) -> Result<usize, String> {
    tauri::async_runtime::spawn_blocking(move || storage::export_openlyrics(&app, &filename, &dest))
        .await
        .map_err(|e| msg!("Export interrompu : {e}", "Export interrupted: {e}"))?
}

/// Exporte une Bible en un fichier Zefania XML.
#[tauri::command]
async fn export_zefania(app: AppHandle, filename: String, dest: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || storage::export_zefania(&app, &filename, &dest))
        .await
        .map_err(|e| msg!("Export interrompu : {e}", "Export interrupted: {e}"))?
}

// ─── SYNCHRONISATION ────────────────────────────────────────────────────────

/// Vrai si ce poste est configuré pour la synchronisation des recueils
/// (présence de `sync.json`). L'UI s'en sert pour afficher ou masquer le bloc
/// de synchronisation : seuls les superutilisateurs configurés le voient.
#[tauri::command]
fn sync_status(app: AppHandle) -> bool {
    sync::is_configured(&app)
}

/// Récupère la dernière version distante des recueils et l'applique localement.
/// Le cache n'est invalidé et rechargé que si les fichiers ont réellement changé.
/// Le `changed` du résultat permet à l'interface de ne reconstruire ses listes
/// que dans ce cas.
#[tauri::command]
async fn sync_pull(app: AppHandle) -> Result<sync::SyncOutcome, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        sync::pull(&app, &state)
    })
    .await
    .map_err(|e| format!("Tâche de synchronisation interrompue : {e}"))?
}

/// Publie l'état local des recueils vers le dépôt de données. Le `changed` du
/// résultat est faux quand il n'y avait rien à publier : l'interface n'annonce
/// alors aucune synchronisation.
#[tauri::command]
async fn sync_push(app: AppHandle) -> Result<sync::SyncOutcome, String> {
    tauri::async_runtime::spawn_blocking(move || sync::push(&app))
        .await
        .map_err(|e| format!("Tâche de synchronisation interrompue : {e}"))?
}

// ─── PROJECTION ─────────────────────────────────────────────────────────────

/// Fonds natifs de la fenêtre principale : `backgroundColor` de `tauri.conf.json`
/// en clair, `--bg` de `operator.css` en sombre.
const OPERATOR_LIGHT_BG: Color = Color(0xf8, 0xf9, 0xfb, 0xff);
const OPERATOR_DARK_BG: Color = Color(0x14, 0x17, 0x1b, 0xff);

/// Réglages choisis par l'utilisateur (`settings.json`).
#[tauri::command]
fn get_settings(
    app: AppHandle,
    state: tauri::State<AppState>,
) -> Result<serde_json::Map<String, serde_json::Value>, String> {
    storage::read_settings(&app, &state)
}

/// Enregistre les réglages fournis, sans toucher aux autres.
#[tauri::command]
fn save_settings(
    app: AppHandle,
    state: tauri::State<AppState>,
    changes: serde_json::Map<String, serde_json::Value>,
) -> Result<(), String> {
    let operator_theme_changed = changes.contains_key("operator_theme");
    storage::save_settings(&app, &state, changes)?;
    if operator_theme_changed {
        apply_operator_theme(&app);
    }
    Ok(())
}

/// Thème sombre choisi pour `key` (`operator_theme` ou `projection_theme`).
/// Réglage absent ou illisible : thème clair.
fn is_dark(app: &AppHandle, key: &str) -> bool {
    storage::read_settings(app, &app.state::<AppState>())
        .is_ok_and(|settings| settings.get(key).is_some_and(|theme| theme == "dark"))
}

/// Accorde les éléments natifs (barres de titre, fond de la fenêtre avant le
/// premier rendu) au thème de l'opérateur ; les pages gèrent leurs propres
/// couleurs (`theme.js`). En clair, les éléments natifs suivent le système.
fn apply_operator_theme(app: &AppHandle) {
    let dark = is_dark(app, "operator_theme");
    app.set_theme(dark.then_some(tauri::Theme::Dark));
    if let Some(window) = app.get_webview_window("operator") {
        let color = if dark { OPERATOR_DARK_BG } else { OPERATOR_LIGHT_BG };
        let _ = window.set_background_color(Some(color));
    }
}

/// État de projection : lu par la fenêtre projection à son ouverture (reprise).
#[tauri::command]
fn get_projection_state(app: AppHandle, state: tauri::State<AppState>) -> serde_json::Value {
    storage::read_projection_state(&app, &state)
}

/// Pousse un nouvel état : l'émet vers la projection, puis l'enregistre sur le disque.
/// Un enregistrement impossible (disque plein) n'empêche pas de projeter : seule la
/// reprise au lancement suivant est perdue.
#[tauri::command]
fn set_projection_state(
    app: AppHandle,
    state: tauri::State<AppState>,
    payload: serde_json::Value,
) -> Result<(), String> {
    storage::remember_projection_state(&state, &payload);
    // Émet vers toutes les fenêtres (la projection écoute "projection-update").
    let sent = app
        .emit("projection-update", &payload)
        .map_err(|e| format!("Émission event : {e}"));
    if let Err(error) = storage::save_projection_state(&app, &payload) {
        eprintln!("État de projection non enregistré : {error}");
    }
    sent
}

/// Rectangle de l'écran cible, dans l'unité qui place une fenêtre sans ambiguïté.
/// Sur macOS, les écrans partagent un repère en points : `tao` en tire des pixels
/// avec l'échelle de l'écran cible, mais les reconvertit avec celle de l'écran où se
/// trouve la fenêtre. Entre un écran standard et un écran Retina, elle s'ouvrait
/// donc hors de tout écran. Ailleurs, le repère commun est en pixels.
fn projection_rect(x: i32, y: i32, width: u32, height: u32, scale: f64) -> (tauri::Position, tauri::Size) {
    use tauri::{LogicalPosition, LogicalSize, PhysicalPosition, PhysicalSize};

    let position = PhysicalPosition::new(x, y);
    let size = PhysicalSize::new(width, height);
    if cfg!(target_os = "macos") {
        let position: LogicalPosition<f64> = position.to_logical(scale);
        let size: LogicalSize<f64> = size.to_logical(scale);
        (position.into(), size.into())
    } else {
        (position.into(), size.into())
    }
}

/// Ouvre (ou recrée) la fenêtre de projection sur un écran donné, en plein écran.
/// `x`/`y` sont la position physique du coin haut-gauche de l'écran cible.
#[tauri::command]
async fn open_projection(
    app: AppHandle,
    x: i32,
    y: i32,
    width: u32,
    height: u32,
) -> Result<(), String> {
    // Toujours en plein écran « sans bordure » (voir ci-dessous).
    // Si une projection existe déjà sur l'écran cible, on la réutilise : cela
    // évite la course entre close() (asynchrone côté OS) et build() qui peut
    // laisser une fenêtre fantôme ou échouer car le label « projection » est
    // déjà pris. En revanche, déplacer une fenêtre borderless plein-écran vers
    // un AUTRE écran est peu fiable sur macOS (la fenêtre reste collée à son
    // écran d'origine) : dans ce cas on ferme et on recrée sur le bon écran.
    if let Some(existing) = app.get_webview_window("projection") {
        let same_screen = existing
            .outer_position()
            .map(|p| p.x == x && p.y == y)
            .unwrap_or(false);
        if same_screen {
            let _ = existing.set_size(tauri::PhysicalSize::new(width, height));
            let _ = existing.set_focus();
            return Ok(());
        }
        let _ = existing.close();
        // Laisse l'OS détruire la fenêtre avant de réutiliser le label.
        for _ in 0..50 {
            if app.get_webview_window("projection").is_none() {
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(10));
        }
    }

    let scale = app
        .available_monitors()
        .unwrap_or_default()
        .iter()
        .find(|m| m.position().x == x && m.position().y == y)
        .map_or(1.0, |m| m.scale_factor());
    let (position, size) = projection_rect(x, y, width, height, scale);
    // Le constructeur n'accepte que des nombres : points sur macOS, pixels ailleurs.
    let (left, top) = match position {
        tauri::Position::Logical(p) => (p.x, p.y),
        tauri::Position::Physical(p) => (p.x.into(), p.y.into()),
    };
    let (inner_width, inner_height) = match size {
        tauri::Size::Logical(s) => (s.width, s.height),
        tauri::Size::Physical(s) => (s.width.into(), s.height.into()),
    };

    let mut builder = WebviewWindowBuilder::new(
        &app,
        "projection",
        WebviewUrl::App("projection.html".into()),
    )
    .title("Verso - Projection")
    .position(left, top)
    .inner_size(inner_width, inner_height)
    .decorations(false)
    // Sous Windows, Tauri ajoute par défaut une ombre aux fenêtres sans
    // bordure. Ses marges invisibles décalent alors la surface de projection
    // de quelques pixels par rapport au coin de l'écran cible.
    .shadow(false)
    .resizable(false);
    // Pas d'éclair blanc à l'écran avant le premier rendu du slide sombre.
    if is_dark(&app, "projection_theme") {
        builder = builder.background_color(Color(0, 0, 0, 0xff));
    }
    let win = builder
        .build()
        .map_err(|e| format!("Création fenêtre projection : {e}"))?;

    // Plein écran « sans bordure » : on couvre exactement l'écran cible au lieu du plein écran natif macOS. Le plein écran
    // natif crée un espace dédié et intercepte Échap (sortie de plein écran) avant le
    // JS ; en mode sans bordure, Échap déclenche bien la fermeture côté projection.
    // (set_position/set_size répétés : certains WM ignorent la valeur au build.)
    let _ = win.set_position(position);
    let _ = win.set_size(size);
    let _ = win.set_position(position);
    let _ = win.set_focus();
    let _ = app.emit(PROJECTION_WINDOW_EVENT, true);
    Ok(())
}

/// Prévient l'opérateur que la fenêtre de projection s'ouvre (`true`) ou vient
/// d'être fermée (`false`), quelle que soit la façon dont elle l'a été.
const PROJECTION_WINDOW_EVENT: &str = "projection-window";

#[tauri::command]
fn is_projection_open(app: AppHandle) -> bool {
    app.get_webview_window("projection").is_some()
}

/// Ferme la fenêtre de projection depuis l'opérateur, comme Échap depuis la
/// projection elle-même. Sans effet si elle est déjà fermée.
#[tauri::command]
fn close_projection(app: AppHandle) -> Result<(), String> {
    match app.get_webview_window("projection") {
        Some(win) => win
            .close()
            .map_err(|e| format!("Fermeture fenêtre projection : {e}")),
        None => Ok(()),
    }
}

#[tauri::command]
fn app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

/// Vrai pour le build Microsoft Store (feature `store`) : le Store installe
/// lui-même les mises à jour, l'interface ne doit pas en chercher.
#[tauri::command]
fn store_managed_updates() -> bool {
    cfg!(feature = "store")
}

/// Relance Verso après l'installation d'une mise à jour.
///
/// Sous macOS, `request_restart` lance directement le nouveau binaire : le
/// système ne lui accorde pas le premier plan si une autre app l'a pris entre
/// temps, et Verso reste derrière. On passe donc par `open`, une fois cette
/// instance fermée (sinon `open` se contenterait de réactiver celle-ci).
#[tauri::command]
fn relaunch_app(app: AppHandle) {
    #[cfg(target_os = "macos")]
    if let Some(bundle) = tauri::process::current_binary(&app.env()).ok().as_deref().and_then(bundle_of) {
        // Attente bornée à 10 s, au cas où la fermeture resterait bloquée.
        let script = "i=0; while kill -0 \"$0\" 2>/dev/null && [ $i -lt 100 ]; do sleep 0.1; i=$((i+1)); done; exec /usr/bin/open \"$1\"";
        let waiter = std::process::Command::new("/bin/sh")
            .args(["-c", script, &std::process::id().to_string()])
            .arg(bundle)
            .spawn();
        if waiter.is_ok() {
            return app.exit(0);
        }
    }
    app.request_restart();
}

/// Bundle `.app` qui contient ce binaire ; aucun en développement (`tauri dev`).
#[cfg(target_os = "macos")]
fn bundle_of(binary: &std::path::Path) -> Option<&std::path::Path> {
    let bundle = binary.ancestors().nth(3)?;
    (binary.parent()?.ends_with("Contents/MacOS") && bundle.extension()? == "app").then_some(bundle)
}

/// Renvoie une fausse version suivante uniquement pour le profil de
/// développement lancé avec la feature `simulate-update`.
#[tauri::command]
fn simulated_update_version() -> Option<String> {
    if !cfg!(all(debug_assertions, feature = "simulate-update")) {
        return None;
    }

    let mut parts = env!("CARGO_PKG_VERSION").split('.');
    let major = parts.next().unwrap_or("0");
    let minor = parts.next().unwrap_or("0");
    let patch = parts
        .next()
        .and_then(|value| value.parse::<u64>().ok())
        .unwrap_or(0)
        + 1;
    let version = format!("{major}.{minor}.{patch}");
    eprintln!("Update simulation enabled: version {version} is available");
    Some(version)
}

// ─── PIÈCES JOINTES ─────────────────────────────────────────────────────────

/// Extensions acceptées en pièce jointe : celles de `_FEEDBACK_EXTS` (about.js).
const ATTACHMENT_EXTS: &[&str] = &[
    "png", "jpg", "jpeg", "webp", "pdf", "txt", "log", "xml", "json", "vsongs", "vbible", "zip",
];
/// Au-dessus de la limite d'envoi (10 Mo) : la page réduit les grandes images
/// après lecture.
const ATTACHMENT_READ_MAX: u64 = 50 * 1024 * 1024;

/// Contenu d'un fichier déposé sur le formulaire de signalement : la fenêtre
/// opérateur ne reçoit que le chemin des fichiers déposés. Les erreurs sont des
/// codes, traduits par la page. Un lien vaut pour le fichier qu'il désigne, dont
/// l'extension compte aussi : `photo.png` ne peut pas envoyer un fichier privé.
#[tauri::command]
async fn read_dropped_file(path: String) -> Result<tauri::ipc::Response, String> {
    let path = std::fs::canonicalize(path).map_err(|_| "unreadable")?;
    let allowed = path
        .extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| ATTACHMENT_EXTS.contains(&e.to_lowercase().as_str()));
    let meta = std::fs::metadata(&path).map_err(|_| "unreadable")?;
    if !allowed || !meta.is_file() {
        return Err("unreadable".into());
    }
    if meta.len() > ATTACHMENT_READ_MAX {
        return Err("too_large".into());
    }
    let bytes = std::fs::read(path).map_err(|_| "unreadable")?;
    Ok(tauri::ipc::Response::new(bytes))
}

// ─── ENTRÉE ─────────────────────────────────────────────────────────────────

fn context() -> tauri::Context {
    tauri::generate_context!()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_dialog::init())
        .manage(AppState::default())
        .menu(menu::build)
        .on_menu_event(menu::on_event)
        .setup(|app| {
            // Contenus fournis avec Verso installés ou mis à jour depuis le build, avant
            // que l'interface ne lise les contenus.
            storage::seed_defaults(app.handle());
            apply_operator_theme(app.handle());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            list_songs,
            get_song,
            update_song,
            list_bibles,
            list_songbooks,
            bible_books,
            bible_chapter,
            list_content,
            import_content,
            zefania_candidate,
            import_zefania,
            delete_content,
            rename_content,
            set_content_visible,
            update_library,
            read_dropped_file,
            import_openlyrics,
            export_content,
            export_openlyrics,
            export_zefania,
            sync_status,
            sync_pull,
            sync_push,
            reveal_verso_dir,
            media_path,
            get_settings,
            save_settings,
            get_projection_state,
            set_projection_state,
            monitors::list_monitors,
            open_projection,
            is_projection_open,
            close_projection,
            app_version,
            simulated_update_version,
            store_managed_updates,
            relaunch_app,
            menu::set_menu_language,
        ])
        // Fermer l'opérateur ferme aussi la projection.
        .on_window_event(|window, event| match (window.label(), event) {
            ("projection", tauri::WindowEvent::Destroyed) => {
                let _ = window.app_handle().emit(PROJECTION_WINDOW_EVENT, false);
            }
            ("operator", tauri::WindowEvent::CloseRequested { .. }) => {
                if let Some(projection) = window.app_handle().get_webview_window("projection") {
                    let _ = projection.destroy();
                }
            }
            _ => {}
        })
        .run(context())
        .expect("erreur au lancement de Verso");
}

#[cfg(test)]
mod tests {
    use super::*;
    use tauri::ipc::{InvokeResponseBody, IpcResponse, Origin};

    /// Un écran Retina à droite d'un écran standard de 1920 points : `tao` annonce
    /// 3840 pixels, mais la fenêtre s'ouvre à 1920 points.
    #[test]
    fn projection_covers_the_target_screen_at_any_scale() {
        let rect = |x, y, width, height, scale| projection_rect(x, y, width, height, scale);
        let expected = |x: i32, y: i32, width: u32, height: u32, scale: f64| -> (tauri::Position, tauri::Size) {
            if cfg!(target_os = "macos") {
                (
                    tauri::LogicalPosition::new(f64::from(x) / scale, f64::from(y) / scale).into(),
                    tauri::LogicalSize::new(f64::from(width) / scale, f64::from(height) / scale).into(),
                )
            } else {
                (tauri::PhysicalPosition::new(x, y).into(), tauri::PhysicalSize::new(width, height).into())
            }
        };
        for (x, y, width, height, scale) in [
            (0, 0, 1920, 1080, 1.0),
            (3840, 0, 2880, 1800, 2.0),
            (-1920, -200, 1920, 1080, 1.0),
            (-3840, 400, 3840, 2160, 2.0),
        ] {
            let (position, size) = rect(x, y, width, height, scale);
            let (wanted_position, wanted_size) = expected(x, y, width, height, scale);
            assert_eq!(format!("{position:?}"), format!("{wanted_position:?}"));
            assert_eq!(format!("{size:?}"), format!("{wanted_size:?}"));
        }
    }

    #[test]
    fn dropped_files_are_checked_before_reading() {
        let dir = std::env::temp_dir().join(format!("verso-dropped-{}", std::process::id()));
        std::fs::create_dir_all(dir.join("dossier.png")).unwrap();
        let read = |name: &str| {
            let path = dir.join(name).display().to_string();
            tauri::async_runtime::block_on(read_dropped_file(path)).map(|response| match response.body().unwrap() {
                InvokeResponseBody::Raw(bytes) => bytes,
                InvokeResponseBody::Json(json) => json.into_bytes(),
            })
        };
        let refused = |code: &str| Err(code.to_string());
        for name in ["a.png", "B.PDF", "é à.txt", "vide.log", "secret", "script.sh", ".png"] {
            let content: &[u8] = if name == "vide.log" { b"" } else { b"contenu" };
            std::fs::write(dir.join(name), content).unwrap();
        }
        assert_eq!(read("a.png"), Ok(b"contenu".to_vec()));
        assert_eq!(read("B.PDF"), Ok(b"contenu".to_vec()));
        assert_eq!(read("é à.txt"), Ok(b"contenu".to_vec()));
        assert_eq!(read("vide.log"), Ok(vec![]));
        for name in ["secret", "script.sh", ".png", "dossier.png", "absent.png", ""] {
            assert_eq!(read(name), refused("unreadable"), "{name}");
        }
        // Fichier creux : la taille est refusée sans rien lire.
        let big = std::fs::File::create(dir.join("gros.zip")).unwrap();
        big.set_len(ATTACHMENT_READ_MAX + 1).unwrap();
        assert_eq!(read("gros.zip"), refused("too_large"));
        #[cfg(unix)]
        {
            use std::os::unix::fs::symlink;
            symlink(dir.join("a.png"), dir.join("lien.png")).unwrap();
            symlink(dir.join("secret"), dir.join("piege.png")).unwrap();
            symlink(dir.join("absent"), dir.join("casse.png")).unwrap();
            assert_eq!(read("lien.png"), Ok(b"contenu".to_vec()));
            assert_eq!(read("piege.png"), refused("unreadable"));
            assert_eq!(read("casse.png"), refused("unreadable"));
        }
        std::fs::remove_dir_all(dir).unwrap();
    }

    /// Chaque fenêtre a les droits dont sa page se sert, et pas ceux des autres. Une
    /// fenêtre oubliée ne reçoit aucun événement, sans erreur visible.
    #[test]
    fn each_window_has_the_permissions_its_page_uses() {
        let mut context = context();
        let mut allowed = |window: &str, command: &str| {
            context.runtime_authority_mut().resolve_access(command, window, window, &Origin::Local).is_some()
        };
        let wrong: Vec<_> = [
            ("operator", "plugin:event|listen", true),
            ("operator", "plugin:event|emit", true),
            ("operator", "plugin:dialog|open", true),
            ("operator", "plugin:dialog|save", true),
            ("operator", "plugin:dialog|message", true),
            ("operator", "plugin:updater|check", true),
            ("operator", "plugin:updater|download_and_install", true),
            ("operator", "plugin:webview|create_webview_window", false),
            ("projection", "plugin:event|listen", true),
            ("projection", "plugin:window|close", true),
            ("projection", "plugin:updater|download_and_install", false),
            ("projection", "plugin:dialog|open", false),
        ]
        .into_iter()
        .filter(|(window, command, expected)| allowed(window, command) != *expected)
        .collect();
        assert!(wrong.is_empty(), "{wrong:?}");
    }

    /// Hors d'un bundle, `open` n'a rien à lancer : la relance reste directe.
    #[cfg(target_os = "macos")]
    #[test]
    fn relaunch_finds_the_bundle_only_when_there_is_one() {
        let bundle = |path: &'static str| bundle_of(std::path::Path::new(path)).and_then(|p| p.to_str());
        assert_eq!(bundle("/Applications/Verso.app/Contents/MacOS/verso"), Some("/Applications/Verso.app"));
        assert_eq!(bundle("/Mes apps/Verso 2.app/Contents/MacOS/verso"), Some("/Mes apps/Verso 2.app"));
        assert_eq!(bundle("/projet/src-tauri/target/debug/verso"), None);
        assert_eq!(bundle("/projet/Contents/MacOS/verso"), None);
        assert_eq!(bundle("verso"), None);
    }

    /// Le numéro de version se change à la main dans trois fichiers.
    #[test]
    fn version_is_the_same_everywhere() {
        let version = |json: &str| -> String {
            let json: serde_json::Value = serde_json::from_str(json).unwrap();
            json["version"].as_str().unwrap().to_string()
        };
        assert_eq!(version(include_str!("../tauri.conf.json")), env!("CARGO_PKG_VERSION"));
        assert_eq!(version(include_str!("../../package.json")), env!("CARGO_PKG_VERSION"));
    }
}
