// =====================================================================
// Conversion entre secondes et texte "hh:mm:ss" / "mm:ss" / "ss".
// =====================================================================
'use strict';

const Time = {
    /**
     * "1:02:03" -> 3723, "01:30" -> 90, "45" -> 45, "1:30.5" -> 90.5.
     * Retourne NaN si le texte est vide ou invalide.
     */
    parse(text) {
        if (typeof text !== 'string') return NaN;
        const parts = text.trim().split(':');
        if (parts.length > 3) return NaN;
        let total = 0;
        for (const part of parts) {
            if (!/^\d+(\.\d+)?$/.test(part.trim())) return NaN;
            total = total * 60 + Number(part);
        }
        return total;
    },

    /** 90 -> "01:30", 3723 -> "01:02:03". */
    format(seconds) {
        if (!Number.isFinite(seconds)) return '00:00';
        const total = Math.floor(Math.max(0, seconds));
        const h = Math.floor(total / 3600);
        const m = Math.floor((total % 3600) / 60);
        const s = total % 60;
        const pad = (n) => String(n).padStart(2, '0');
        return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
    }
};
