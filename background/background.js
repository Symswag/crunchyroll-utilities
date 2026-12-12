// =====================================================================
// Crunchyroll Utilities - Service Worker (background.js)
// =====================================================================

// Écoute des messages envoyés par content.js et popup.js
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'SUPABASE_REQUEST') {
        handleSupabaseRequest(request)
            .then(data => sendResponse({ success: true, data }))
            .catch(error => sendResponse({ success: false, error: error.message }));
        
        // Retourne true pour indiquer que la réponse sera envoyée de manière asynchrone
        return true; 
    }
});

/**
 * Exécute les requêtes API REST vers Supabase
 */
async function handleSupabaseRequest({ method, url, apiKey, body, isUpsert }) {
    if (!url || !apiKey) {
        throw new Error('Identifiants Supabase manquants.');
    }

    const headers = {
        'apikey': apiKey,
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
    };

    if (isUpsert) {
        headers['Prefer'] = 'resolution=merge-duplicates';
    }

    const options = {
        method: method,
        headers: headers
    };

    if (body && (method === 'POST' || method === 'PUT' || method === 'PATCH')) {
        options.body = JSON.stringify(body);
    }

    const response = await fetch(url, options);

    if (!response.ok) {
        throw new Error(`Erreur HTTP Supabase (${response.status}): ${response.statusText}`);
    }

    // 204 No Content (souvent retourné lors des DELETE ou upserts réussi)
    if (response.status === 204) {
        return null;
    }

    const text = await response.text();
    return text ? JSON.parse(text) : null;
}