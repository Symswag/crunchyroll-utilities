// =====================================================================
// Accès au lecteur Crunchyroll : élément <video>, conteneur, navigation
// dans la vidéo et plein écran.
// =====================================================================
'use strict';

const Player = (() => {
    /** Durée pendant laquelle les timeupdate sont ignorés après un saut. */
    const SEEK_LOCK_MS = 200;

    let video = null;
    let container = null;
    let seekLockedUntil = 0;

    const timeline = () => document.querySelector('input.timeline-slider[type="range"]');

    return {
        get video() { return video; },
        get container() { return container; },

        /** Recherche le lecteur dans la page ; retourne true s'il est disponible. */
        attach() {
            const found = document.querySelector('video');
            video = found;
            container = found?.parentElement?.parentElement || null;
            return Boolean(video && container);
        },

        detach() {
            video = null;
            container = null;
        },

        isSeeking() {
            return performance.now() < seekLockedUntil;
        },

        timeline,

        /**
         * Saute à `time` (secondes). Passe par la barre de progression pour
         * que le lecteur Crunchyroll mette son propre état à jour.
         */
        seek(time) {
            if (!video) return;
            const target = Math.max(0, time);
            seekLockedUntil = performance.now() + SEEK_LOCK_MS;

            const slider = timeline();
            if (!slider) {
                video.currentTime = target;
                return;
            }
            // Un <input type="range"> arrondit sa valeur à son pas (1 par défaut) :
            // on l'ouvre pour garder la précision au centième.
            if (slider.step !== 'any') slider.step = 'any';
            slider.value = target;
            slider.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
            slider.dispatchEvent(new Event('input', { bubbles: true }));
            slider.dispatchEvent(new Event('change', { bubbles: true }));
            slider.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        },

        seekBy(delta) {
            if (!video) return;
            const max = Number.isFinite(video.duration) ? video.duration : Infinity;
            Player.seek(Math.min(max, video.currentTime + delta));
        },

        /** Force le lecteur à recharger le flux à la position courante. */
        reloadStream() {
            if (video) Player.seek(video.currentTime + 0.001);
        },

        /** Relance la lecture si la vidéo est en pause (sauf en fin d'épisode). */
        resume() {
            if (video?.paused && !video.ended) video.play().catch(() => {});
        },

        togglePlay() {
            if (!video) return;
            if (video.paused) video.play().catch(() => {});
            else video.pause();
        },

        toggleFullscreen() {
            const nativeButton = document.querySelector(
                '[data-testid="fullscreen-button"], [data-testid="exit-fullscreen-button"],'
                + ' [aria-label="Fullscreen"], [aria-label="Exit Fullscreen"]'
            );
            if (nativeButton) {
                nativeButton.click();
            } else if (document.fullscreenElement) {
                document.exitFullscreen().catch(() => {});
            } else {
                const target = document.querySelector('.video-player') || container || document.documentElement;
                target.requestFullscreen().catch(() => {});
            }
        }
    };
})();
