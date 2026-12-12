// =====================================================================
// Popup de l'extension : connexion Supabase (OAuth ou manuelle), compte à
// rebours et raccourcis clavier.
// =====================================================================
'use strict';

(() => {
    const OAUTH_ENABLED = Boolean(CR.SUPABASE_OAUTH.clientId && CR.SUPABASE_OAUTH.tokenProxyUrl);

    /** Codes d'erreur OAuth traduits (cloudError_<code>) ; les autres sont affichés tels quels. */
    const OAUTH_ERROR_CODES = new Set([
        'access_denied', 'no_project', 'project_inactive', 'no_public_key', 'session_expired', 'not_configured'
    ]);

    const form = document.getElementById('cr-settings-form');
    const urlInput = document.getElementById('cr-supa-url');
    const keyInput = document.getElementById('cr-supa-key');
    const countdownInput = document.getElementById('cr-countdown-sec');
    const statusEl = document.getElementById('cr-status');

    const cloud = {
        connected: document.getElementById('cr-cloud-connected'),
        project: document.getElementById('cr-cloud-project'),
        disconnect: document.getElementById('cr-cloud-disconnect'),
        connect: document.getElementById('cr-cloud-connect'),
        connectBtn: document.getElementById('cr-cloud-connect-btn'),
        choose: document.getElementById('cr-cloud-choose'),
        projects: document.getElementById('cr-cloud-projects'),
        use: document.getElementById('cr-cloud-use'),
        cancel: document.getElementById('cr-cloud-cancel'),
        status: document.getElementById('cr-cloud-status'),
        manual: document.getElementById('cr-cloud-manual')
    };

    /** Projets proposés pendant le choix (null hors de cette étape). */
    let pendingProjects = null;

    function setStatus(key) {
        statusEl.textContent = key ? I18n.t(key) : '';
    }

    function setCloudStatus(text) {
        cloud.status.textContent = text || '';
    }

    function oauthErrorText(message) {
        if (OAUTH_ERROR_CODES.has(message)) return I18n.t(`cloudError_${message}`);
        return I18n.t('cloudConnectError', [message]);
    }

    function hostOf(url) {
        try {
            return new URL(url).hostname;
        } catch {
            return url;
        }
    }

    function renderCloud() {
        const configured = Settings.isCloudConfigured();
        const choosing = Array.isArray(pendingProjects);

        cloud.connected.hidden = !configured || choosing;
        cloud.project.textContent = configured ? I18n.t('cloudConnectedTo', [hostOf(Settings.get('supabaseUrl'))]) : '';
        cloud.project.title = cloud.project.textContent;
        cloud.connect.hidden = !OAUTH_ENABLED || configured || choosing;
        cloud.choose.hidden = !choosing;

        if (choosing) {
            const inactive = I18n.t('cloudProjectPaused');
            cloud.projects.replaceChildren(...pendingProjects.map((p) => el('option', {
                value: p.ref,
                text: `${p.name} (${p.region})${p.status === 'ACTIVE_HEALTHY' ? '' : ` — ${inactive}`}`
            })));
        }
    }

    function fillCredentialInputs() {
        urlInput.value = Settings.get('supabaseUrl');
        keyInput.value = Settings.get('supabaseKey');
    }

    /** Applique une réponse { phase, projects?, error? } du service worker. */
    function applyOAuthState(state) {
        pendingProjects = state?.phase === 'choose' ? state.projects : null;
        if (state?.phase === 'error') setCloudStatus(oauthErrorText(state.error));
        renderCloud();
    }

    async function runCloudAction(button, pendingKey, action) {
        button.disabled = true;
        setCloudStatus(I18n.t(pendingKey));
        try {
            const state = await action();
            await Settings.load();
            fillCredentialInputs();
            applyOAuthState(state);
            setCloudStatus(state?.phase === 'connected' ? I18n.t('cloudConnectedOk', [state.projectName]) : '');
        } catch (error) {
            console.warn('[CR Utilities] Supabase connection failed:', error);
            setCloudStatus(oauthErrorText(error.message));
            // L'état a pu changer (ex. session expirée) : le relire.
            applyOAuthState(await Cloud.oauthStatus().catch(() => null));
        } finally {
            button.disabled = false;
        }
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
        renderCloud();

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

    function bindCloud() {
        // La fenêtre d'autorisation peut fermer le popup : le service worker
        // continue seul, et le popup relit l'état à sa prochaine ouverture.
        cloud.connectBtn.addEventListener('click', () =>
            runCloudAction(cloud.connectBtn, 'cloudConnecting', () => Cloud.oauthStart()));

        cloud.use.addEventListener('click', () =>
            runCloudAction(cloud.use, 'cloudSettingUp', () => Cloud.oauthSelect(cloud.projects.value)));

        cloud.cancel.addEventListener('click', () =>
            runCloudAction(cloud.cancel, 'cloudCancelling', () => Cloud.oauthCancel()));

        cloud.disconnect.addEventListener('click', async () => {
            await Settings.save({ supabaseUrl: '', supabaseKey: '' });
            fillCredentialInputs();
            renderCloud();
            setCloudStatus(I18n.t('cloudDisconnected'));
        });

        // Réglages modifiés ailleurs (ex. connexion terminée par le service worker).
        Settings.onChange((changed) => {
            if (!changed.includes('supabaseUrl') && !changed.includes('supabaseKey')) return;
            fillCredentialInputs();
            renderCloud();
        });
    }

    async function init() {
        document.documentElement.lang = chrome.i18n.getUILanguage();
        I18n.translate();
        countdownInput.min = CR.COUNTDOWN.min;
        countdownInput.max = CR.COUNTDOWN.max;

        await Settings.load();
        fillCredentialInputs();
        countdownInput.value = Settings.get('countdownSec');
        HotkeyEditor.mount(document.getElementById('cr-hotkeys-container'), Settings.get('hotkeys'));

        // Sans app OAuth configurée, le réglage manuel est le seul moyen : l'ouvrir.
        cloud.manual.open = !OAUTH_ENABLED;
        bindCloud();
        renderCloud();
        if (OAUTH_ENABLED) applyOAuthState(await Cloud.oauthStatus().catch(() => null));

        form.addEventListener('submit', save);
    }

    init();
})();
