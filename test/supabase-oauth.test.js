const test = require('node:test');
const assert = require('node:assert/strict');
const nodeCrypto = require('node:crypto');
const loadScripts = require('./load-scripts');

const { SupabaseOAuth } = loadScripts(
    ['src/shared/constants.js', 'src/background/supabase-oauth.js'],
    ['SupabaseOAuth'],
    { crypto: globalThis.crypto, TextEncoder, URL, URLSearchParams, btoa }
);

test('pkceChallenge is the base64url SHA-256 of the verifier', async () => {
    const verifier = 'dBjftJeZ4CVP-mJ92K9b9fkfZr0xPZKt8u-tTnJE9gE';
    const expected = nodeCrypto.createHash('sha256').update(verifier).digest('base64url');
    assert.equal(await SupabaseOAuth.pkceChallenge(verifier), expected);
});

test('base64Url has no padding or unsafe characters', () => {
    assert.equal(SupabaseOAuth.base64Url(new Uint8Array([251, 255, 191])), '-_-_');
    assert.equal(SupabaseOAuth.base64Url(new Uint8Array([1])), 'AQ');
});

test('buildAuthorizeUrl sends the PKCE parameters', () => {
    const url = new URL(SupabaseOAuth.buildAuthorizeUrl({
        clientId: 'client', redirectUri: 'https://abc.chromiumapp.org/', state: 'xyz', codeChallenge: 'chal'
    }));
    assert.equal(url.origin + url.pathname, 'https://api.supabase.com/v1/oauth/authorize');
    assert.equal(url.searchParams.get('client_id'), 'client');
    assert.equal(url.searchParams.get('redirect_uri'), 'https://abc.chromiumapp.org/');
    assert.equal(url.searchParams.get('response_type'), 'code');
    assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
    assert.equal(url.searchParams.get('code_challenge'), 'chal');
    assert.equal(url.searchParams.get('state'), 'xyz');
});

test('parseRedirect returns the code and checks the state', () => {
    const base = 'https://abc.chromiumapp.org/';
    assert.equal(SupabaseOAuth.parseRedirect(`${base}?code=abc&state=s1`, 's1'), 'abc');
    assert.throws(() => SupabaseOAuth.parseRedirect(`${base}?code=abc&state=other`, 's1'), /state mismatch/);
    assert.throws(() => SupabaseOAuth.parseRedirect(`${base}?error=access_denied&state=s1`, 's1'), /^Error: access_denied$/);
    assert.throws(() => SupabaseOAuth.parseRedirect(`${base}?state=s1`, 's1'), /No authorization code/);
});

test('publicKeys prefers publishable keys, then anon, never secret keys', () => {
    const keys = [
        { name: 'service_role', type: 'legacy', api_key: 'eyJ.service.x' },
        { name: 'anon', type: 'legacy', api_key: 'eyJ.anon.x' },
        { name: 'default', type: 'secret', api_key: 'sb_secret_x' },
        { name: 'default', type: 'publishable', api_key: 'sb_publishable_x' },
        { name: 'anon', type: 'legacy', api_key: null }
    ];
    assert.deepEqual([...SupabaseOAuth.publicKeys(keys)], ['sb_publishable_x', 'eyJ.anon.x']);
    assert.deepEqual([...SupabaseOAuth.publicKeys(null)], []);
});

test('projectUrl builds the project REST origin', () => {
    assert.equal(SupabaseOAuth.projectUrl('abcdefghijklmnopqrst'), 'https://abcdefghijklmnopqrst.supabase.co');
});

test('regionGroup picks the Supabase region group from the time zone', () => {
    assert.equal(SupabaseOAuth.regionGroup('Europe/Paris'), 'emea');
    assert.equal(SupabaseOAuth.regionGroup('Africa/Casablanca'), 'emea');
    assert.equal(SupabaseOAuth.regionGroup('Asia/Tokyo'), 'apac');
    assert.equal(SupabaseOAuth.regionGroup('Australia/Sydney'), 'apac');
    assert.equal(SupabaseOAuth.regionGroup('America/Montreal'), 'americas');
    assert.equal(SupabaseOAuth.regionGroup('UTC'), 'americas');
    assert.equal(SupabaseOAuth.regionGroup(undefined), 'americas');
});

test('uniqueProjectName avoids the names already taken', () => {
    assert.equal(SupabaseOAuth.uniqueProjectName([]), 'crunchyroll-utilities');
    assert.equal(SupabaseOAuth.uniqueProjectName([{ name: 'other' }]), 'crunchyroll-utilities');
    assert.equal(SupabaseOAuth.uniqueProjectName([
        { name: 'crunchyroll-utilities' }, { name: 'crunchyroll-utilities-2' }
    ]), 'crunchyroll-utilities-3');
});
