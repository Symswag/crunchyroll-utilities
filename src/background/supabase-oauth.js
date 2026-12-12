// =====================================================================
// « Se connecter avec Supabase » : OAuth (PKCE) sur la Management API.
//
// 1. start()  : fenêtre d'autorisation Supabase, échange du code via
//               l'Edge Function oauth-token (qui détient le client_secret),
//               puis liste des projets de l'utilisateur.
// 2. select() : crée la table episode_skips dans le projet choisi, récupère
//               sa clé publique, enregistre URL + clé dans les réglages.
//
// Le token OAuth ne sert qu'à la configuration : il est gardé en mémoire de
// session (chrome.storage.session) pendant le choix du projet, puis révoqué
// et effacé. La synchro utilise ensuite le client REST habituel (supabase.js).
// =====================================================================
'use strict';

const SupabaseOAuth = (() => {
    const CONFIG = CR.SUPABASE_OAUTH;
    const SESSION_KEY = CR.OAUTH_SESSION_KEY;
    const TIMEOUT_MS = 15000;
    const KEEPALIVE_MS = 20000;

    /** Crée ou met à jour la table et ses droits pour la clé publique (idempotent). */
    const SETUP_SQL = `
create table if not exists public.episode_skips (
  episode_id text not null,
  skip_type text not null check (skip_type in ('intro', 'outro', 'recap', 'preview')),
  start_time double precision not null,
  end_time double precision not null,
  updated_at timestamptz default now(),
  primary key (episode_id, skip_type)
);
alter table public.episode_skips
  alter column start_time type double precision,
  alter column end_time type double precision;
alter table public.episode_skips enable row level security;
grant select, insert, update, delete on public.episode_skips to anon;
do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'episode_skips' and policyname = 'cr_utilities_anon_access'
  ) then
    create policy cr_utilities_anon_access on public.episode_skips
      for all to anon using (true) with check (true);
  end if;
end
$$;
notify pgrst, 'reload schema';
`;

    /** Erreur dont le message est un code traduit par le popup (cloudError_<code>). */
    const fail = (code) => Object.assign(new Error(code), { code });

    // ---------------------------------------------------------------
    // Fonctions pures (testées unitairement)
    // ---------------------------------------------------------------

    function base64Url(bytes) {
        let binary = '';
        for (const byte of bytes) binary += String.fromCharCode(byte);
        return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }

    const randomString = (byteLength) => base64Url(crypto.getRandomValues(new Uint8Array(byteLength)));

    /** code_challenge PKCE (S256) d'un code_verifier. */
    async function pkceChallenge(verifier) {
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
        return base64Url(new Uint8Array(digest));
    }

    function buildAuthorizeUrl({ clientId, redirectUri, state, codeChallenge }) {
        const url = new URL(CONFIG.authorizeUrl);
        url.search = new URLSearchParams({
            client_id: clientId,
            redirect_uri: redirectUri,
            response_type: 'code',
            state,
            code_challenge: codeChallenge,
            code_challenge_method: 'S256'
        });
        return url.toString();
    }

    /** Extrait le code de l'URL de retour, après vérification du state. */
    function parseRedirect(responseUrl, expectedState) {
        const params = new URL(responseUrl).searchParams;
        if (params.get('state') !== expectedState) throw new Error('OAuth state mismatch.');
        const error = params.get('error');
        if (error === 'access_denied') throw fail('access_denied');
        if (error) throw new Error(`${error}${params.get('error_description') ? `: ${params.get('error_description')}` : ''}`);
        const code = params.get('code');
        if (!code) throw new Error('No authorization code returned.');
        return code;
    }

    /** Clés utilisables côté client, par préférence : publishable, puis anon (legacy). */
    function publicKeys(keys) {
        const usable = (Array.isArray(keys) ? keys : []).filter((k) => typeof k?.api_key === 'string' && k.api_key);
        return [
            ...usable.filter((k) => k.type === 'publishable'),
            ...usable.filter((k) => k.type !== 'publishable' && k.type !== 'secret' && k.name === 'anon')
        ].map((k) => k.api_key);
    }

    const projectUrl = (ref) => `https://${ref}.supabase.co`;

    // ---------------------------------------------------------------
    // Réseau
    // ---------------------------------------------------------------

    async function readJson(response) {
        const text = await response.text();
        try {
            return text ? JSON.parse(text) : null;
        } catch {
            return text;
        }
    }

    function httpError(prefix, response, body) {
        const detail = typeof body === 'string' ? body : body?.message || body?.error || '';
        return new Error(`${prefix} HTTP ${response.status}${detail ? `: ${detail}` : ''}`);
    }

    async function api(token, method, path, body) {
        const response = await fetch(`${CONFIG.apiUrl}${path}`, {
            method,
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Accept: 'application/json' },
            body: body === undefined ? undefined : JSON.stringify(body),
            signal: AbortSignal.timeout(TIMEOUT_MS)
        });
        const data = await readJson(response);
        if (response.status === 401) throw fail('session_expired');
        if (!response.ok) throw httpError('Supabase API', response, data);
        return data;
    }

    async function proxy(payload) {
        const response = await fetch(CONFIG.tokenProxyUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(TIMEOUT_MS)
        });
        const data = await readJson(response);
        if (!response.ok) throw httpError('OAuth', response, data);
        return data;
    }

    // ---------------------------------------------------------------
    // Session OAuth (chrome.storage.session : mémoire, jamais sur disque)
    // ---------------------------------------------------------------

    async function getSession() {
        return (await chrome.storage.session.get(SESSION_KEY))[SESSION_KEY] || null;
    }

    const setSession = (session) => chrome.storage.session.set({ [SESSION_KEY]: session });

    /** Révoque le refresh token (au mieux) puis efface la session. */
    async function endSession(session) {
        await chrome.storage.session.remove(SESSION_KEY);
        if (session?.refreshToken) {
            await proxy({ action: 'revoke', refresh_token: session.refreshToken })
                .catch((error) => console.warn('[CR Utilities] OAuth token revocation failed:', error));
        }
    }

    /** Garde le service worker en vie pendant que l'utilisateur se connecte. */
    async function withKeepAlive(promise) {
        const timer = setInterval(() => chrome.runtime.getPlatformInfo(), KEEPALIVE_MS);
        try {
            return await promise;
        } finally {
            clearInterval(timer);
        }
    }

    /** Mémorise l'erreur pour le popup, qui a pu se fermer pendant l'autorisation. */
    async function rememberErrors(task) {
        try {
            return await task();
        } catch (error) {
            await endSession(await getSession());
            await setSession({ error: error.message });
            throw error;
        }
    }

    // ---------------------------------------------------------------
    // Étapes
    // ---------------------------------------------------------------

    async function authorize() {
        const redirectUri = chrome.identity.getRedirectURL();
        const verifier = randomString(48);
        const state = randomString(16);
        const url = buildAuthorizeUrl({
            clientId: CONFIG.clientId,
            redirectUri,
            state,
            codeChallenge: await pkceChallenge(verifier)
        });

        let responseUrl;
        try {
            responseUrl = await withKeepAlive(chrome.identity.launchWebAuthFlow({ url, interactive: true }));
        } catch {
            // Fenêtre fermée par l'utilisateur ou autorisation refusée.
            throw fail('access_denied');
        }
        const code = parseRedirect(responseUrl, state);
        const tokens = await proxy({ action: 'exchange', code, code_verifier: verifier, redirect_uri: redirectUri });
        if (!tokens?.access_token) throw new Error('No access token returned.');
        return tokens;
    }

    async function start() {
        if (!SupabaseOAuth.isConfigured()) throw fail('not_configured');
        await endSession(await getSession());

        return rememberErrors(async () => {
            const tokens = await authorize();
            const session = {
                accessToken: tokens.access_token,
                refreshToken: tokens.refresh_token || null,
                expiresAt: Date.now() + (Number(tokens.expires_in) || 3600) * 1000,
                projects: []
            };
            try {
                const projects = await api(session.accessToken, 'GET', '/projects');
                session.projects = (projects || []).map(({ ref, name, region, status }) => ({ ref, name, region, status }));
            } catch (error) {
                await endSession(session);
                throw error;
            }
            if (!session.projects.length) {
                await endSession(session);
                throw fail('no_project');
            }
            await setSession(session);

            // Un seul projet : pas de choix à faire.
            if (session.projects.length === 1) return select(session.projects[0].ref);
            return { phase: 'choose', projects: session.projects };
        });
    }

    /** Teste les clés candidates ; la table vient peut-être d'être créée, d'où les essais répétés. */
    async function findWorkingKey(url, keys) {
        let lastError = fail('no_public_key');
        for (let attempt = 0; attempt < 3; attempt++) {
            if (attempt) await new Promise((resolve) => setTimeout(resolve, 1500));
            for (const key of keys) {
                try {
                    await Supabase.testConnection({ url, key });
                    return key;
                } catch (error) {
                    lastError = error;
                }
            }
        }
        throw lastError;
    }

    async function select(ref) {
        const session = await getSession();
        if (!session?.accessToken || Date.now() > session.expiresAt) throw fail('session_expired');
        const project = session.projects.find((p) => p.ref === ref);
        if (!project) throw new Error(`Unknown project: ${ref}`);
        if (project.status !== 'ACTIVE_HEALTHY') throw fail('project_inactive');

        // En cas d'erreur la session est gardée : l'utilisateur peut choisir un autre projet.
        const path = `/projects/${encodeURIComponent(ref)}`;
        const keys = publicKeys(await api(session.accessToken, 'GET', `${path}/api-keys`));
        if (!keys.length) throw fail('no_public_key');
        await api(session.accessToken, 'POST', `${path}/database/query`, { query: SETUP_SQL });

        const url = projectUrl(ref);
        const key = await findWorkingKey(url, keys);
        await Settings.save({ supabaseUrl: url, supabaseKey: key });
        await endSession(session);
        return { phase: 'connected', projectName: project.name };
    }

    return {
        // Exposés pour les tests.
        base64Url,
        pkceChallenge,
        buildAuthorizeUrl,
        parseRedirect,
        publicKeys,
        projectUrl,

        isConfigured() {
            return Boolean(CONFIG.clientId && CONFIG.tokenProxyUrl);
        },

        start,
        select,

        /** État pour le popup : { phase: 'idle' | 'choose' | 'error', projects?, error? }. */
        async status() {
            const session = await getSession();
            if (session?.error) {
                // L'erreur n'est affichée qu'une fois.
                await chrome.storage.session.remove(SESSION_KEY);
                return { phase: 'error', error: session.error };
            }
            if (session?.accessToken && Date.now() <= session.expiresAt) {
                return { phase: 'choose', projects: session.projects };
            }
            if (session) await endSession(session);
            return { phase: 'idle' };
        },

        async cancel() {
            await endSession(await getSession());
            return { phase: 'idle' };
        }
    };
})();
