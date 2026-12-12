// =====================================================================
// Edge Function "oauth-token" : échange le code OAuth Supabase contre des
// tokens, et révoque un refresh token, pour l'extension.
//
// Elle existe uniquement pour garder le client_secret de l'app OAuth hors
// de l'extension (dont le code est lisible par tous). Elle ne stocke rien.
//
// Secrets à définir (supabase secrets set ...) :
//   CR_OAUTH_CLIENT_ID      client ID de l'app OAuth
//   CR_OAUTH_CLIENT_SECRET  client secret de l'app OAuth
//   CR_OAUTH_REDIRECT_URIS  redirect URIs autorisées, séparées par des virgules
//                           (ex. https://<extension-id>.chromiumapp.org/)
//
// Déploiement (l'extension n'envoie pas de JWT Supabase) :
//   supabase functions deploy oauth-token --no-verify-jwt
// =====================================================================

const TOKEN_URL = 'https://api.supabase.com/v1/oauth/token';
const REVOKE_URL = 'https://api.supabase.com/v1/oauth/revoke';

const clientId = Deno.env.get('CR_OAUTH_CLIENT_ID') ?? '';
const clientSecret = Deno.env.get('CR_OAUTH_CLIENT_SECRET') ?? '';
const allowedRedirects = (Deno.env.get('CR_OAUTH_REDIRECT_URIS') ?? '')
    .split(',')
    .map((uri) => uri.trim())
    .filter(Boolean);

const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const isNonEmptyString = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

/** Relaie la réponse de Supabase telle quelle (statut et corps). */
async function relay(response: Response) {
    const text = await response.text();
    return new Response(text || '{}', {
        status: response.status,
        headers: { 'Content-Type': response.headers.get('Content-Type') ?? 'application/json' }
    });
}

async function exchange(body: Record<string, unknown>) {
    const { code, code_verifier, redirect_uri } = body;
    if (!isNonEmptyString(code) || !isNonEmptyString(code_verifier) || !isNonEmptyString(redirect_uri)) {
        return json({ error: 'invalid_request' }, 400);
    }
    if (!allowedRedirects.includes(redirect_uri)) return json({ error: 'invalid_redirect_uri' }, 400);

    const response = await fetch(TOKEN_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Accept: 'application/json',
            Authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`
        },
        body: new URLSearchParams({ grant_type: 'authorization_code', code, code_verifier, redirect_uri })
    });
    return relay(response);
}

async function revoke(body: Record<string, unknown>) {
    const { refresh_token } = body;
    if (!isNonEmptyString(refresh_token)) return json({ error: 'invalid_request' }, 400);

    const response = await fetch(REVOKE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, refresh_token })
    });
    return relay(response);
}

Deno.serve(async (req) => {
    if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
    if (!clientId || !clientSecret || !allowedRedirects.length) return json({ error: 'server_not_configured' }, 500);

    let body: Record<string, unknown>;
    try {
        body = await req.json();
    } catch {
        return json({ error: 'invalid_json' }, 400);
    }

    try {
        if (body?.action === 'exchange') return await exchange(body);
        if (body?.action === 'revoke') return await revoke(body);
        return json({ error: 'unknown_action' }, 400);
    } catch (error) {
        console.error('oauth-token failed:', error);
        return json({ error: 'upstream_error' }, 502);
    }
});
