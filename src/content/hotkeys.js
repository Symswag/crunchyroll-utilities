// =====================================================================
// Raccourcis clavier dans le lecteur.
// =====================================================================
'use strict';

const Hotkeys = (() => {
    /** Actions à touche unique. `once` : ignorée si la touche est maintenue. */
    const ACTIONS = {
        togglePlay: { run: () => Player.togglePlay(), once: true },
        toggleFullscreen: { run: () => Player.toggleFullscreen(), once: true },
        reloadStream: { run: () => Player.reloadStream(), once: true },
        openMenu: { run: () => Menu.toggle(), once: true },
        openIntro: { run: () => Menu.quickAdd('intro'), once: true },
        openOutro: { run: () => Menu.quickAdd('outro'), once: true },
        addAuto: {
            once: true,
            run: () => {
                const video = Player.video;
                if (!Number.isFinite(video.duration) || video.duration <= 0) return;
                Menu.quickAdd(SegmentLogic.guessQuickAddType(video.currentTime, video.duration));
            }
        }
    };

    function isEditable(target) {
        return target instanceof HTMLElement
            && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName));
    }

    /** Trouve l'action associée à une touche : { run, once } ou null. */
    function resolve(code) {
        const hotkeys = Settings.get('hotkeys');
        for (const [action, definition] of Object.entries(ACTIONS)) {
            if (hotkeys[action].key === code) return definition;
        }
        const forward = hotkeys.forward.find((hk) => hk.key === code);
        if (forward) return { run: () => Player.seekBy(forward.time) };
        const backward = hotkeys.backward.find((hk) => hk.key === code);
        if (backward) return { run: () => Player.seekBy(-backward.time) };
        return null;
    }

    function onKeyDown(event) {
        // Seulement sur une page de lecture, et sans modificateur (Ctrl+R, Ctrl+F... restent natifs).
        if (!Session.episodeId || !Player.video) return;
        if (event.ctrlKey || event.metaKey || event.altKey) return;

        const target = event.target;
        if (isEditable(target)) {
            // Saisie dans notre menu : empêcher le lecteur de réagir aux touches.
            if (target.closest('.cr-panel')) event.stopImmediatePropagation();
            return;
        }
        // Un bouton focalisé gère lui-même Espace/Entrée.
        if (target instanceof HTMLElement && target.tagName === 'BUTTON') return;

        const action = resolve(event.code);
        if (!action) return;

        event.preventDefault();
        event.stopPropagation();
        if (action.once && event.repeat) return;
        action.run();
    }

    return {
        install() {
            window.addEventListener('keydown', onKeyDown, true);
        }
    };
})();
