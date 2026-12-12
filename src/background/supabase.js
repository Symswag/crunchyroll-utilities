// =====================================================================
// Client REST Supabase (table episode_skips).
// Les identifiants sont lus ici, côté service worker : ils ne transitent
// jamais par les messages du content script.
// =====================================================================
'use strict';

const Supabase = (() => {
    const TABLE = 'episode_skips';
    const TIMEOUT_MS = 10000;

    /** Identifiants enregistrés, ou ceux passés explicitement (test avant sauvegarde). */
    async function credentials(override) {
        let url;
        let key;
        if (override) {
            ({ url, key } = override);
        } else {
            await Settings.load();
            url = Settings.get('supabaseUrl');
            key = Settings.get('supabaseKey');
        }
        if (!url || !key) throw new Error('Supabase credentials are not configured.');
        let parsed;
        try {
            parsed = new URL(url);
        } catch {
            throw new Error(`Invalid Supabase URL: ${url}`);
        }
        if (parsed.protocol !== 'https:') throw new Error('The Supabase URL must use https://');
        return { url, key };
    }

    /** Les clés legacy (anon) sont des JWT ; les clés publishable (sb_publishable_...) n'en sont pas. */
    const isJwt = (key) => key.split('.').length === 3;

    async function request(method, params, { body, prefer, override } = {}) {
        const { url, key } = await credentials(override);
        const endpoint = `${url}/rest/v1/${TABLE}?${new URLSearchParams(params)}`;
        const headers = { apikey: key, 'Content-Type': 'application/json' };
        // Une clé publishable n'est pas un JWT : seul l'en-tête apikey est envoyé.
        if (isJwt(key)) headers.Authorization = `Bearer ${key}`;
        if (prefer) headers.Prefer = prefer;

        const response = await fetch(endpoint, {
            method,
            headers,
            body: body === undefined ? undefined : JSON.stringify(body),
            signal: AbortSignal.timeout(TIMEOUT_MS)
        });

        if (!response.ok) {
            const detail = await response.text().catch(() => '');
            throw new Error(`Supabase HTTP ${response.status}${detail ? `: ${detail}` : ''}`);
        }
        const text = await response.text();
        return text ? JSON.parse(text) : null;
    }

    return {
        /**
         * Vérifie que l'URL, la clé et la table sont accessibles.
         * `override` ({ url, key }) n'est passé que par le service worker lui-même.
         */
        async testConnection(override) {
            await request('GET', { select: 'episode_id', limit: '1' }, { override });
            return true;
        },

        /** Retourne { intro: { start, end }, ... } pour un épisode. */
        async fetchEpisode(episodeId) {
            const rows = await request('GET', {
                select: 'skip_type,start_time,end_time',
                episode_id: `eq.${episodeId}`
            });
            const segments = {};
            for (const row of rows || []) {
                if (!CR.SEGMENT_TYPES.includes(row.skip_type)) continue;
                segments[row.skip_type] = { start: Number(row.start_time), end: Number(row.end_time) };
            }
            return segments;
        },

        async upsertSegment(episodeId, type, { start, end }) {
            await request('POST', { on_conflict: 'episode_id,skip_type' }, {
                body: { episode_id: episodeId, skip_type: type, start_time: start, end_time: end },
                prefer: 'resolution=merge-duplicates,return=minimal'
            });
            return true;
        },

        async deleteSegment(episodeId, type) {
            await request('DELETE', {
                episode_id: `eq.${episodeId}`,
                skip_type: `eq.${type}`
            }, { prefer: 'return=minimal' });
            return true;
        }
    };
})();
