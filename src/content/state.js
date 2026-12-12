// =====================================================================
// État partagé du content script.
// =====================================================================
'use strict';

const Session = {
    /** Identifiant de l'épisode affiché (segment d'URL après /watch/), ou null. */
    episodeId: null,

    readEpisodeIdFromUrl() {
        const match = window.location.pathname.match(/\/watch\/([^/]+)/);
        return match ? match[1] : null;
    }
};
