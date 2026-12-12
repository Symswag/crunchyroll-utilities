// =====================================================================
// Crunchyroll Utilities - Popup Script (popup.js)
// =====================================================================

document.addEventListener('DOMContentLoaded', () => {
    const i18n = {
        fr: {
            hotkeysTitle: "⌨️ Raccourcis Clavier",
            forward: "Avancer",
            backward: "Reculer",
            addIntro: "Ajout rapide Intro",
            addOutro: "Ajout rapide Outro",
            addAuto: "Ajout intelligent (Intro/Outro)",
            openMenu: "Ouvrir le menu",
            togglePlay: "Lecture / Pause",
            toggleFullscreen: "Plein écran",
            reloadStream: "Recharger la vidéo",
            pressKey: "Appuyez...",
            unassigned: "Non assigné",
            saved: "✅ Paramètres enregistrés !"
        },
        en: {
            hotkeysTitle: "⌨️ Keyboard Shortcuts",
            forward: "Forward",
            backward: "Backward",
            addIntro: "Quick add Intro",
            addOutro: "Quick add Outro",
            addAuto: "Smart add (Intro/Outro)",
            openMenu: "Open menu",
            togglePlay: "Play / Pause",
            toggleFullscreen: "Toggle Fullscreen",
            reloadStream: "Reload Stream",
            pressKey: "Press...",
            unassigned: "Unassigned",
            saved: "✅ Settings saved!"
        }
    };

    const userLang = navigator.language.startsWith('fr') ? 'fr' : 'en';
    const t = (key) => i18n[userLang][key] || i18n['en'][key];

    let hotkeysConfig = {
        forward: [{ key: 'KeyS', time: 85 }],
        backward: [{ key: 'KeyQ', time: 85 }],
        openIntro: { key: 'KeyI' },
        openOutro: { key: 'KeyO' },
        addAuto: { key: 'KeyU' },
        openMenu: { key: 'KeyM' },
        togglePlay: { key: 'Space' },
        toggleFullscreen: { key: 'KeyF' },
        reloadStream: { key: 'KeyR' }
    };

    const formatKeyDisplay = (code) => {
        if (!code || code === 'UNASSIGNED') return t('unassigned');
        return code.replace(/^(Key|Digit)/, '');
    };

    // Charger la configuration enregistrée
    chrome.storage.local.get([
        'cr_supa_url',
        'cr_supa_key',
        'cr_countdown_sec',
        'cr_hotkeys_multi'
    ], (res) => {
        if (res.cr_supa_url) document.getElementById('cr-supa-url').value = res.cr_supa_url;
        if (res.cr_supa_key) document.getElementById('cr-supa-key').value = res.cr_supa_key;
        if (res.cr_countdown_sec) document.getElementById('cr-countdown-sec').value = res.cr_countdown_sec;
        if (res.cr_hotkeys_multi) hotkeysConfig = Object.assign(hotkeysConfig, res.cr_hotkeys_multi);

        renderHotkeysSettings();
    });

    function renderHotkeysSettings() {
        const container = document.getElementById('cr-hotkeys-container');
        if (!container) return;

        let html = `<div style="font-size: 13px; color: #ddd; margin-bottom: 12px;"><b>${t('hotkeysTitle')}</b></div>`;

        html += `
        <div style="margin-bottom: 15px; border-left: 2px solid #444; padding-left: 8px;">
            <div class="cr-hk-row" style="margin-bottom: 4px; background: transparent;">
                <label style="color:#aaa; font-size:12px;">${t('togglePlay')}</label>
                <button class="cr-btn-time cr-hk-btn cr-hk-single" data-action="togglePlay" title="Modifier la touche">${formatKeyDisplay(hotkeysConfig.togglePlay.key)}</button>
            </div>
            <div class="cr-hk-row" style="margin-bottom: 4px; background: transparent;">
                <label style="color:#aaa; font-size:12px;">${t('toggleFullscreen')}</label>
                <button class="cr-btn-time cr-hk-btn cr-hk-single" data-action="toggleFullscreen" title="Modifier la touche">${formatKeyDisplay(hotkeysConfig.toggleFullscreen.key)}</button>
            </div>
            <div class="cr-hk-row" style="margin-bottom: 4px; background: transparent;">
                <label style="color:#aaa; font-size:12px;">${t('reloadStream')}</label>
                <button class="cr-btn-time cr-hk-btn cr-hk-single" data-action="reloadStream" title="Modifier la touche">${formatKeyDisplay(hotkeysConfig.reloadStream.key)}</button>
            </div>
            <div class="cr-hk-row" style="margin-bottom: 4px; background: transparent;">
                <label style="color:#aaa; font-size:12px;">${t('openMenu')}</label>
                <button class="cr-btn-time cr-hk-btn cr-hk-single" data-action="openMenu" title="Modifier la touche">${formatKeyDisplay(hotkeysConfig.openMenu.key)}</button>
            </div>
            <div class="cr-hk-row" style="margin-bottom: 4px; background: transparent;">
                <label style="color:#aaa; font-size:12px; color:#f47521;"><b>${t('addAuto')}</b></label>
                <button class="cr-btn-time cr-hk-btn cr-hk-single" data-action="addAuto" title="Modifier la touche">${formatKeyDisplay(hotkeysConfig.addAuto.key)}</button>
            </div>
            <div class="cr-hk-row" style="margin-bottom: 4px; background: transparent;">
                <label style="color:#aaa; font-size:12px;">${t('addIntro')}</label>
                <button class="cr-btn-time cr-hk-btn cr-hk-single" data-action="openIntro" title="Modifier la touche">${formatKeyDisplay(hotkeysConfig.openIntro.key)}</button>
            </div>
            <div class="cr-hk-row" style="margin-bottom: 4px; background: transparent;">
                <label style="color:#aaa; font-size:12px;">${t('addOutro')}</label>
                <button class="cr-btn-time cr-hk-btn cr-hk-single" data-action="openOutro" title="Modifier la touche">${formatKeyDisplay(hotkeysConfig.openOutro.key)}</button>
            </div>
        </div>`;

        const renderDirection = (dir, label) => {
            let dirHtml = `<div style="margin-bottom: 15px; border-left: 2px solid #444; padding-left: 8px;">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:5px;">
                    <span style="color:#aaa; font-size:12px;">${label}</span>
                    <button class="cr-icon-btn cr-add-hk" data-dir="${dir}" title="Ajouter" style="color:#f47521; font-size:18px;">+</button>
                </div>`;

            hotkeysConfig[dir].forEach((hk, index) => {
                dirHtml += `
                <div class="cr-hk-row">
                    <div class="cr-input-group" style="width:100%; justify-content: space-between;">
                        <div class="cr-hk-time-wrapper" title="Durée (secondes)">
                            <input type="number" class="cr-hk-time-input" data-dir="${dir}" data-idx="${index}" value="${hk.time}" min="1">
                            <span class="cr-hk-time-label">s</span>
                        </div>
                        <div style="display:flex; align-items:center; gap:5px;">
                            <button class="cr-btn-time cr-hk-btn cr-hk-array" data-dir="${dir}" data-idx="${index}" title="Modifier la touche">${formatKeyDisplay(hk.key)}</button>
                            <button class="cr-icon-btn cr-del-hk" data-dir="${dir}" data-idx="${index}" style="color:#dc3545; font-size:14px; margin-left:2px;" title="Supprimer">✖</button>
                        </div>
                    </div>
                </div>`;
            });
            dirHtml += `</div>`;
            return dirHtml;
        };

        html += renderDirection('forward', t('forward'));
        html += renderDirection('backward', t('backward'));

        container.innerHTML = html;
        attachHotkeysListeners();
    }

    function attachHotkeysListeners() {
        document.querySelectorAll('.cr-hk-time-input').forEach(input => {
            input.addEventListener('change', (e) => {
                const dir = e.target.dataset.dir;
                const idx = parseInt(e.target.dataset.idx);
                let val = parseInt(e.target.value) || 0;
                if (val < 1) val = 1;
                e.target.value = val;
                hotkeysConfig[dir][idx].time = val;
            });
        });

        document.querySelectorAll('.cr-del-hk').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                const dir = e.target.dataset.dir;
                const idx = parseInt(e.target.dataset.idx);
                hotkeysConfig[dir].splice(idx, 1);
                renderHotkeysSettings();
            });
        });

        document.querySelectorAll('.cr-add-hk').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                const dir = e.target.dataset.dir;
                hotkeysConfig[dir].push({ key: 'UNASSIGNED', time: 10 });
                renderHotkeysSettings();
            });
        });

        document.querySelectorAll('.cr-hk-btn').forEach(btn => {
            btn.addEventListener('click', function (e) {
                e.preventDefault();
                if (this.classList.contains('capturing')) return;

                document.querySelectorAll('.cr-hk-btn').forEach(b => {
                    b.classList.remove('capturing');
                    if (b.classList.contains('cr-hk-single')) {
                        b.innerText = formatKeyDisplay(hotkeysConfig[b.dataset.action].key);
                    } else {
                        b.innerText = formatKeyDisplay(hotkeysConfig[b.dataset.dir][b.dataset.idx].key);
                    }
                });

                this.classList.add('capturing');
                this.innerText = t('pressKey');

                const captureKey = (evt) => {
                    evt.preventDefault();
                    evt.stopPropagation();

                    if (this.classList.contains('cr-hk-single')) {
                        const action = this.dataset.action;
                        hotkeysConfig[action].key = evt.code;
                    } else {
                        const dir = this.dataset.dir;
                        const idx = parseInt(this.dataset.idx);
                        hotkeysConfig[dir][idx].key = evt.code;
                    }

                    this.innerText = formatKeyDisplay(evt.code);
                    this.classList.remove('capturing');

                    window.removeEventListener('keydown', captureKey, true);
                };

                setTimeout(() => window.addEventListener('keydown', captureKey, true), 100);
            });
        });
    }

    // Sauvegarde centralisée des options
    document.getElementById('cr-save-keys').onclick = () => {
        const supaUrl = document.getElementById('cr-supa-url').value.trim();
        const supaKey = document.getElementById('cr-supa-key').value.trim();

        let countdownSec = parseInt(document.getElementById('cr-countdown-sec').value, 10);
        if (isNaN(countdownSec) || countdownSec < 1) countdownSec = 3;

        chrome.storage.local.set({
            cr_supa_url: supaUrl,
            cr_supa_key: supaKey,
            cr_countdown_sec: countdownSec,
            cr_hotkeys_multi: hotkeysConfig
        }, () => {
            const statusEl = document.getElementById('cr-sync-text');
            if (statusEl) {
                statusEl.innerText = t('saved');
                setTimeout(() => { statusEl.innerText = ''; }, 2500);
            }
        });
    };
});