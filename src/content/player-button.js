// =====================================================================
// Bouton ⚙️ ajouté dans la barre de contrôles du lecteur.
// =====================================================================
'use strict';

const PlayerButton = (() => {
    /** Boutons natifs à côté desquels insérer le nôtre, par ordre de préférence. */
    const ANCHOR_SELECTORS = [
        '[data-testid="track-selection-button"]',
        '[data-testid="playback-speed-button"]',
        '[data-testid="next-episode-icon"]',
        '[data-testid="settings-button"]',
        '[data-testid="audio-and-subtitles-button"]'
    ];

    let wrapper = null;

    function build() {
        const button = el('button', {
            id: 'cr-skip-btn',
            type: 'button',
            title: 'CR Utilities',
            // Mêmes classes que les boutons natifs du lecteur.
            class: 'kat:flex kat:items-center kat:justify-center kat:h-44 kat:w-44 kat:@lg:h-64 kat:@lg:w-64 '
                + 'kat:opacity-75 kat:hover:opacity-100 kat:fill-icon-tertiary kat:hover:bg-neutral-700 '
                + 'kat:rounded-full kat:cursor-pointer',
            svg: Icons.gear
        });
        const block = (event) => { event.preventDefault(); event.stopPropagation(); };
        button.addEventListener('mousedown', block);
        button.addEventListener('click', (event) => {
            block(event);
            Menu.toggle();
        });
        wrapper = el('div', { class: 'kat:relative cr-btn-wrapper' }, el('div', { class: 'kat:relative' }, button));
    }

    function findAnchor(container) {
        for (const selector of ANCHOR_SELECTORS) {
            const found = document.querySelector(selector);
            if (found) return found;
        }
        // Repli : avant-dernière icône des contrôles.
        const icons = [...container.querySelectorAll('svg')].filter((svg) => !svg.closest('.cr-panel, #cr-skip-btn'));
        return icons.length > 2 ? icons[icons.length - 2].closest('button, [role="button"]') : null;
    }

    return {
        get element() { return wrapper; },

        /** Insère le bouton dans la barre de contrôles (si absent et si elle est affichée). */
        mount(container) {
            if (wrapper?.isConnected) return;
            const anchor = findAnchor(container);
            if (!anchor) return;
            if (!wrapper) build();

            let group = anchor.parentElement;
            while (group && group.children.length < 2 && group !== document.body) {
                group = group.parentElement;
            }
            if (group) group.insertBefore(wrapper, group.firstChild);
            else anchor.before(wrapper);
        }
    };
})();
