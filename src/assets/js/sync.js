/**
 * sync.js - synchronisation des recueils sur les postes configurés.
 */

// ─── SYNCHRONISATION DES RECUEILS (superutilisateurs) ──────────────────────────
// Synchronisation automatique, sans bouton : sur les postes configurés
// (sync.json présent), on récupère les recueils au lancement et on publie en
// arrière-plan, de façon différée et regroupée, après chaque sauvegarde de
// chant. Stratégie « dernier qui écrit gagne ». Les échecs (réseau, git absent,
// auth) sont silencieux : seul un point d'état discret dans la barre d'outils
// les signale, l'app restant pleinement utilisable en local.

let _syncEnabled = false;        // résolu une fois au démarrage via apiSyncStatus
let _syncPushTimer = null;
const SYNC_PUSH_DEBOUNCE_MS = 3000;
const SYNC_PULL_START_DELAY_MS = 2000;

// Met à jour l'indicateur textuel discret (ok | error). On n'affiche jamais
// d'état transitoire (la synchro est trop brève pour être lue). Masqué tant
// que le poste n'est pas un superutilisateur configuré. L'état « ok » s'efface
// tout seul après quelques secondes pour garder le pied propre ; « error » reste
// affiché jusqu'à la prochaine tentative.
let _syncOkHideTimer = null;
function _setSyncIndicator(state) {
  const el = document.getElementById('syncStatus');
  if (!el) return;
  clearTimeout(_syncOkHideTimer);
  el.hidden = !_syncEnabled || !state;
  el.className = 'sync-status' + (state ? ' ' + state : '');
  el.textContent = state ? t('sync.' + state) : '';
  if (state === 'ok') {
    _syncOkHideTimer = setTimeout(() => { el.hidden = true; }, 4000);
  }
}

// Publication différée : regroupe les sauvegardes rapprochées en un seul push.
function _scheduleSyncPush() {
  if (!_syncEnabled) return;
  clearTimeout(_syncPushTimer);
  _syncPushTimer = setTimeout(_runSyncPush, SYNC_PUSH_DEBOUNCE_MS);
}

// N'annonce que ce qui a réellement été publié : une sauvegarde qui ramène le
// chant à son contenu distant ne produit aucun commit, et l'indicateur resterait
// alors un bruit sans information.
async function _runSyncPush() {
  try {
    const { changed } = await apiSyncPush();
    if (changed) _setSyncIndicator('ok');
  } catch (_) {
    _setSyncIndicator('error'); // silencieux, pas de pop-up
  }
}

// Après un pull qui a modifié les recueils, les identifiants de session sont
// recalculés côté Rust : celui du chant chargé est périmé et désignerait un
// autre chant (sélection marquée au mauvais endroit, sauvegarde écrasant le
// mauvais fichier). Le retrouve par son recueil et son numéro, à défaut par son
// titre. Si le chant a disparu du dépôt, on n'a plus d'id valide : `null` évite
// d'agir sur un homonyme, la sauvegarde échouera visiblement.
function _reresolveLoadedSongId() {
  if (!state.song || !songCache) return;
  const code = state.song.songbook_code || '';
  const num = state.song.source_number;
  const sameBook = songCache.filter(s => (s.songbook_code || '') === code);
  // Le titre départage deux chants de même numéro ; il a aussi pu être corrigé.
  const match = sameBook.find(s => (s.source_number ?? null) === (num ?? null) && s.title === state.song.title)
    || (num != null && sameBook.find(s => s.source_number === num));
  state.songId = match ? match.id : null;
}

// Relit les chants après un changement de recueils (synchronisation, Réglages,
// contenus fournis avec Verso). Leurs identifiants de session sont alors recalculés côté
// Rust : une liste déjà affichée conserverait sinon des data-song-id périmés et
// un clic aboutirait à un panneau vide. Reconstruit immédiatement les résultats
// visibles ; un recueil masqué en disparaît.
async function _reloadSongs() {
  invalidateSongCache();
  await loadSongCache();
  _reresolveLoadedSongId();
  renderSongHeader();
  refreshSongList();
}

// Récupération au lancement : le distant gagne toujours. En arrière-plan, sans
// bloquer le préchargement local ; au succès on rafraîchit la liste des chants.
// Le rechargement n'a lieu que si le distant a réellement apporté quelque chose :
// dans le cas courant (rien de neuf), reconstruire la liste ne ferait que
// détruire la sélection en cours pendant que l'utilisateur travaille.
async function _runSyncPullOnLaunch() {
  try {
    const { changed } = await apiSyncPull();
    if (!changed) return;
    await _reloadSongs();
    _setSyncIndicator('ok');
  } catch (_) {
    _setSyncIndicator('error'); // silencieux
  }
}

// Laisse l'interface et ses fenêtres auxiliaires finir leur initialisation,
// puis lance la tâche réseau lorsque la WebView est au repos. Le timeout de
// requestIdleCallback garantit qu'elle démarre même si le poste reste
// continuellement occupé.
function _scheduleOnLaunch(task) {
  setTimeout(() => {
    if ('requestIdleCallback' in window) requestIdleCallback(() => task(), { timeout: 2000 });
    else task();
  }, SYNC_PULL_START_DELAY_MS);
}
