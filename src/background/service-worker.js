// =====================================================================
// Service worker : relaie les requêtes Supabase du content script et du
// popup (les content scripts ne peuvent pas faire d'appels cross-origin).
// =====================================================================
'use strict';

importScripts('/src/shared/constants.js', '/src/shared/settings.js', '/src/background/supabase.js');

const HANDLERS = {
    [CR.MESSAGES.testConnection]: () => Supabase.testConnection(),
    [CR.MESSAGES.fetchEpisode]: ({ episodeId }) => Supabase.fetchEpisode(episodeId),
    [CR.MESSAGES.upsertSegment]: ({ episodeId, skipType, segment }) => Supabase.upsertSegment(episodeId, skipType, segment),
    [CR.MESSAGES.deleteSegment]: ({ episodeId, skipType }) => Supabase.deleteSegment(episodeId, skipType)
};

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    // N'accepter que les messages venant de cette extension.
    if (sender.id !== chrome.runtime.id) return false;

    const handler = HANDLERS[message?.type];
    if (!handler) return false;

    handler(message)
        .then((data) => sendResponse({ ok: true, data }))
        .catch((error) => sendResponse({ ok: false, error: error.message }));

    return true; // Réponse asynchrone.
});
