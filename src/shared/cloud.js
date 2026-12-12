// =====================================================================
// Accès au cloud depuis le content script ou le popup : envoie un message
// au service worker et transforme sa réponse en promesse.
// =====================================================================
'use strict';

const Cloud = (() => {
    async function call(type, payload = {}) {
        // Lève une erreur si l'extension a été rechargée (contexte invalidé).
        const response = await chrome.runtime.sendMessage({ ...payload, type });
        if (!response) throw new Error('No response from the extension service worker.');
        if (!response.ok) throw new Error(response.error);
        return response.data;
    }

    return {
        testConnection: () => call(CR.MESSAGES.testConnection),
        fetchEpisode: (episodeId) => call(CR.MESSAGES.fetchEpisode, { episodeId }),
        upsertSegment: (episodeId, skipType, segment) => call(CR.MESSAGES.upsertSegment, { episodeId, skipType, segment }),
        deleteSegment: (episodeId, skipType) => call(CR.MESSAGES.deleteSegment, { episodeId, skipType }),

        // Connexion OAuth (popup uniquement).
        oauthStart: () => call(CR.MESSAGES.oauthStart),
        oauthStatus: () => call(CR.MESSAGES.oauthStatus),
        oauthSelect: (ref) => call(CR.MESSAGES.oauthSelect, { ref }),
        oauthCreate: (organization) => call(CR.MESSAGES.oauthCreate, { organization }),
        oauthCancel: () => call(CR.MESSAGES.oauthCancel)
    };
})();
