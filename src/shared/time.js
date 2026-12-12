// =====================================================================
// Conversion entre secondes et texte "hh:mm:ss" / "mm:ss" / "ss".
// =====================================================================
'use strict';

const Time = {
    /**
     * "1:02:03" -> 3723, "01:30" -> 90, "45" -> 45, "1:30.5" -> 90.5,
     * "1:30,25" -> 90.25 (virgule acceptée). Arrondi au centième.
     * Retourne NaN si le texte est vide ou invalide.
     */
    parse(text) {
        if (typeof text !== 'string') return NaN;
        const parts = text.trim().replace(',', '.').split(':');
        if (parts.length > 3) return NaN;
        let total = 0;
        for (const part of parts) {
            if (!/^\d+(\.\d+)?$/.test(part.trim())) return NaN;
            total = total * 60 + Number(part);
        }
        return Time.round(total);
    },

    /** Arrondit au centième de seconde (évite aussi le bruit des flottants). */
    round(seconds) {
        return Math.round(seconds * 100) / 100;
    },

    /** 90 -> "01:30.00", 90.25 -> "01:30.25", 3723.5 -> "01:02:03.50". */
    format(seconds) {
        if (!Number.isFinite(seconds)) return '00:00.00';
        const totalCs = Math.round(Math.max(0, seconds) * 100);
        const cs = totalCs % 100;
        const total = (totalCs - cs) / 100;
        const h = Math.floor(total / 3600);
        const m = Math.floor((total % 3600) / 60);
        const s = total % 60;
        const pad = (n) => String(n).padStart(2, '0');
        const sec = `${pad(s)}.${pad(cs)}`;
        return h > 0 ? `${pad(h)}:${pad(m)}:${sec}` : `${pad(m)}:${sec}`;
    }
};
