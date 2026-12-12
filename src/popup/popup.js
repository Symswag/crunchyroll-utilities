// =====================================================================
// Popup de l'extension : identifiants Supabase, compte à rebours et
// raccourcis clavier.
// =====================================================================
'use strict';

(() => {
    const form = document.getElementById('cr-settings-form');
    const urlInput = document.getElementById('cr-supa-url');
    const keyInput = document.getElementById('cr-supa-key');
    const countdownInput = document.getElementById('cr-countdown-sec');
    const statusEl = document.getElementById('cr-status');

    function setStatus(key) {
        statusEl.textContent = key ? I18n.t(key) : '';
    }

    async function save(event) {
        event.preventDefault();
        await Settings.save({
            supabaseUrl: urlInput.value,
            supabaseKey: keyInput.value,
            countdownSec: countdownInput.value,
            hotkeys: HotkeyEditor.value()
        });

        // Réafficher les valeurs normalisées (ex. URL sans "/" final).
        urlInput.value = Settings.get('supabaseUrl');
        countdownInput.value = Settings.get('countdownSec');

        if (!Settings.isCloudConfigured()) {
            setStatus('saved');
            return;
        }
        setStatus('cloudCheck');
        try {
            await Cloud.testConnection();
            setStatus('savedCloudOk');
        } catch (error) {
            console.warn('[CR Utilities] Supabase connection test failed:', error);
            setStatus('savedCloudError');
        }
    }

    async function init() {
        document.documentElement.lang = chrome.i18n.getUILanguage();
        I18n.translate();
        countdownInput.min = CR.COUNTDOWN.min;
        countdownInput.max = CR.COUNTDOWN.max;

        await Settings.load();
        urlInput.value = Settings.get('supabaseUrl');
        keyInput.value = Settings.get('supabaseKey');
        countdownInput.value = Settings.get('countdownSec');
        HotkeyEditor.mount(document.getElementById('cr-hotkeys-container'), Settings.get('hotkeys'));

        form.addEventListener('submit', save);
    }

    init();
})();
