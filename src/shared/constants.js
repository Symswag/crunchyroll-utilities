// =====================================================================
// Constantes partagées (content script, popup et service worker).
// Les scripts de l'extension sont des scripts classiques : chaque fichier
// expose un seul objet global, chargé dans l'ordre défini par le manifest
// (content scripts), les balises <script> (popup) ou importScripts (worker).
// =====================================================================
'use strict';

const CR = Object.freeze({
    /** Types de segments gérés, dans l'ordre d'affichage. */
    SEGMENT_TYPES: Object.freeze(['intro', 'outro', 'recap', 'preview']),

    /** Clés utilisées dans chrome.storage.local (ne pas renommer : données existantes). */
    STORAGE_KEYS: Object.freeze({
        skipTypes: 'cr_skip_types',
        countdownSec: 'cr_countdown_sec',
        hotkeys: 'cr_hotkeys_multi',
        supabaseUrl: 'cr_supa_url',
        supabaseKey: 'cr_supa_key'
    }),

    /** Préfixe des enregistrements locaux par épisode. */
    EPISODE_KEY_PREFIX: 'cr_episode:',

    /** Valeur d'une touche non assignée. */
    UNASSIGNED: 'UNASSIGNED',

    /** Actions à touche unique, dans l'ordre d'affichage des réglages. */
    SINGLE_HOTKEY_ACTIONS: Object.freeze([
        'togglePlay', 'toggleFullscreen', 'reloadStream', 'openMenu', 'addAuto', 'openIntro', 'openOutro'
    ]),

    /** Actions multi-touches (avec une durée en secondes). */
    SEEK_HOTKEY_ACTIONS: Object.freeze(['forward', 'backward']),
    /** Plus petit pas d'avance/recul des raccourcis (secondes) ; aussi leur précision. */
    SEEK_STEP: 0.01,

    DEFAULT_HOTKEYS: Object.freeze({
        forward: [{ key: 'KeyS', time: 85 }],
        backward: [{ key: 'KeyQ', time: 85 }],
        openIntro: { key: 'KeyI' },
        openOutro: { key: 'KeyO' },
        addAuto: { key: 'KeyU' },
        openMenu: { key: 'KeyM' },
        togglePlay: { key: 'Space' },
        toggleFullscreen: { key: 'KeyF' },
        reloadStream: { key: 'KeyR' }
    }),

    COUNTDOWN: Object.freeze({ default: 3, min: 1, max: 15 }),

    /** Durée par défaut d'un segment ajouté (secondes). */
    DEFAULT_SEGMENT_LENGTH: 90,

    /** Marge conservée avant la fin pour laisser Crunchyroll lancer l'épisode suivant. */
    END_MARGIN: 2,

    /** Messages échangés avec le service worker. */
    MESSAGES: Object.freeze({
        fetchEpisode: 'supabase:fetchEpisode',
        upsertSegment: 'supabase:upsertSegment',
        deleteSegment: 'supabase:deleteSegment',
        testConnection: 'supabase:testConnection'
    })
});
