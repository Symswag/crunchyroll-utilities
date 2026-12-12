// =====================================================================
// Service worker : relaie les requêtes Supabase du content script et du
// popup (les content scripts ne peuvent pas faire d'appels cross-origin),
// et mène la connexion OAuth « Se connecter avec Supabase ».
// =====================================================================
'use strict';

importScripts(
    '/src/shared/constants.js',
    '/src/shared/settings.js',
    '/src/background/supabase.js',
    '/src/background/supabase-oauth.js'
);

const HANDLERS = {
    [CR.MESSAGES.testConnection]: () => Supabase.testConnection(),
    [CR.MESSAGES.fetchEpisode]: ({ episodeId }) => Supabase.fetchEpisode(episodeId),
    [CR.MESSAGES.upsertSegment]: ({ episodeId, skipType, segment }) => Supabase.upsertSegment(episodeId, skipType, segment),
    [CR.MESSAGES.deleteSegment]: ({ episodeId, skipType }) => Supabase.deleteSegment(episodeId, skipType),
    [CR.MESSAGES.oauthStart]: () => SupabaseOAuth.start(),
    [CR.MESSAGES.oauthStatus]: () => SupabaseOAuth.status(),
    [CR.MESSAGES.oauthSelect]: ({ ref }) => SupabaseOAuth.select(ref),
    [CR.MESSAGES.oauthCreate]: ({ organization }) => SupabaseOAuth.create(organization),
    [CR.MESSAGES.oauthCancel]: () => SupabaseOAuth.cancel()
};

// La connexion OAuth ne se fait que depuis le popup, pas depuis une page Crunchyroll.
const POPUP_ONLY = new Set([
    CR.MESSAGES.oauthStart, CR.MESSAGES.oauthStatus, CR.MESSAGES.oauthSelect, CR.MESSAGES.oauthCreate, CR.MESSAGES.oauthCancel
]);

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    // N'accepter que les messages venant de cette extension.
    if (sender.id !== chrome.runtime.id) return false;

    const handler = HANDLERS[message?.type];
    if (!handler) return false;
    if (POPUP_ONLY.has(message.type) && sender.tab) return false;

    handler(message)
        .then((data) => sendResponse({ ok: true, data }))
        .catch((error) => sendResponse({ ok: false, error: error.message }));

    return true; // Réponse asynchrone.
});
