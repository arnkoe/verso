//! Langue de l'interface côté Rust : titres de fenêtres et messages d'erreur
//! affichés à l'utilisateur. Choisie par la page web (`set_menu_language`).

use std::sync::atomic::{AtomicBool, Ordering};

// Anglais par défaut, comme l'interface web (`DEFAULT_LANG` dans i18n.js).
static FRENCH: AtomicBool = AtomicBool::new(false);

pub fn set_french(french: bool) {
    FRENCH.store(french, Ordering::Relaxed);
}

pub fn french() -> bool {
    FRENCH.load(Ordering::Relaxed)
}

/// Message (`String`) dans la langue de l'interface : `msg!("français",
/// "anglais")`, avec les mêmes `{variables}` que `format!`.
macro_rules! msg {
    ($fr:literal, $en:literal $(, $($arg:tt)*)?) => {
        if $crate::lang::french() {
            format!($fr $(, $($arg)*)?)
        } else {
            format!($en $(, $($arg)*)?)
        }
    };
}
pub(crate) use msg;
