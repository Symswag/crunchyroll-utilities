// =====================================================================
// Traductions : s'appuie sur chrome.i18n (_locales/<langue>/messages.json).
// =====================================================================
'use strict';

const I18n = {
    /** Retourne le message traduit, ou la clé si elle est absente. */
    t(key, substitutions) {
        return chrome.i18n.getMessage(key, substitutions) || key;
    },

    /**
     * Traduit les éléments d'un fragment HTML statique :
     *   data-i18n="key"        -> textContent
     *   data-i18n-title="key"  -> attribut title
     *   data-i18n-placeholder  -> attribut placeholder
     */
    translate(root = document) {
        root.querySelectorAll('[data-i18n]').forEach((node) => {
            node.textContent = I18n.t(node.dataset.i18n);
        });
        root.querySelectorAll('[data-i18n-title]').forEach((node) => {
            node.title = I18n.t(node.dataset.i18nTitle);
        });
        root.querySelectorAll('[data-i18n-placeholder]').forEach((node) => {
            node.placeholder = I18n.t(node.dataset.i18nPlaceholder);
        });
    },

    /** Libellé lisible d'un KeyboardEvent.code ("KeyS" -> "S"). */
    formatKey(code) {
        if (!code || code === CR.UNASSIGNED) return I18n.t('unassigned');
        return code.replace(/^(Key|Digit)/, '');
    }
};
