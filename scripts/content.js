// =====================================================================
// Crunchyroll Utilities - Content Script (content.js)
// =====================================================================

(function () {
    'use strict';

    // =====================================================================
    // 🌍 SYSTÈME DE TRADUCTION (i18n)
    // =====================================================================
    const i18n = {
        fr: {
            configTitle: "⚙️ Paramètres Avancés",
            configDesc: "Entrez vos identifiants Supabase pour synchroniser vos skips entre vos appareils.",
            saveKeys: "Sauvegarder & Retour",
            autoSkip: "Skips automatiques :",
            type: "Type :",
            start: "Début :",
            end: "Fin :",
            saveBtn: "Enregistrer le segment",
            savedList: "Segments sauvegardés :",
            emptyList: "Rien pour cet épisode.",
            delete: "Supprimer",
            verify: "Vérification...",
            currTime: "Temps actuel",
            zeroTime: "Début de l'épisode",
            maxTime: "Fin de l'épisode",
            errMissing: "⚠️ Clés Cloud manquantes (⚙️)",
            errConn: "❌ Erreur Cloud",
            cloudCheck: "⬇️ Vérification Cloud...",
            cloudOk: "✅ À jour avec le Cloud",
            cloudSend: "⏳ Envoi vers le Cloud...",
            cloudSyncOk: "✅ Synchro Cloud OK",
            cloudDel: "⏳ Suppression Cloud...",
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
            countdownLength: "Durée du compte à rebours (s) :"
        },
        en: {
            configTitle: "⚙️ Advanced Settings",
            configDesc: "Enter your Supabase credentials to sync your skips across devices.",
            saveKeys: "Save & Return",
            autoSkip: "Auto-Skips:",
            type: "Type:",
            start: "Start:",
            end: "End:",
            saveBtn: "Save Segment",
            savedList: "Saved Segments:",
            emptyList: "Nothing for this episode.",
            delete: "Delete",
            verify: "Verifying...",
            currTime: "Current time",
            zeroTime: "Start of episode",
            maxTime: "End of episode",
            errMissing: "⚠️ Missing Cloud Keys (⚙️)",
            errConn: "❌ Cloud Error",
            cloudCheck: "⬇️ Checking Cloud...",
            cloudOk: "✅ Up to date with Cloud",
            cloudSend: "⏳ Sending to Cloud...",
            cloudSyncOk: "✅ Cloud Sync OK",
            cloudDel: "⏳ Deleting from Cloud...",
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
            countdownLength: "Countdown duration (s):"
        }
    };

    const userLang = navigator.language.startsWith('fr') ? 'fr' : 'en';
    const t = (key) => i18n[userLang][key] || i18n['en'][key];

    // =====================================================================
    // ⚙️ CACHE SYNCHRONE ET SYNCHRONISATION STORAGE
    // =====================================================================
    const INTRO_OUTRO_LENGTH = 90;
    let videoElement = null;
    let playerContainer = null;
    let currentEpisodeId = null;

    let skipTypesEnabled = { intro: true, outro: true, recap: true, preview: true };
    let countdownDuration = 3;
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
    let localData = {};
    let supaUrl = '';
    let supaKey = '';

    let isSkipping = false;
    let hasAutoFilled = false;
    let autoFillTimer = null;

    // Chargement initial du stockage local Chrome
    chrome.storage.local.get([
        'cr_skip_types',
        'cr_countdown_sec',
        'cr_hotkeys_multi',
        'cr_supa_url',
        'cr_supa_key'
    ], (res) => {
        if (res.cr_skip_types) skipTypesEnabled = res.cr_skip_types;
        if (res.cr_countdown_sec) countdownDuration = res.cr_countdown_sec;
        if (res.cr_hotkeys_multi) hotkeysConfig = Object.assign(hotkeysConfig, res.cr_hotkeys_multi);
        if (res.cr_supa_url) supaUrl = res.cr_supa_url;
        if (res.cr_supa_key) supaKey = res.cr_supa_key;
    });

    // Écoute des mises à jour faites depuis le Popup d'extension
    chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName === 'local') {
            if (changes.cr_skip_types) skipTypesEnabled = changes.cr_skip_types.newValue;
            if (changes.cr_countdown_sec) countdownDuration = changes.cr_countdown_sec.newValue;
            if (changes.cr_hotkeys_multi) hotkeysConfig = changes.cr_hotkeys_multi.newValue;
            if (changes.cr_supa_url) supaUrl = changes.cr_supa_url.newValue || '';
            if (changes.cr_supa_key) supaKey = changes.cr_supa_key.newValue || '';
        }
    });

    function saveStorage(key, value) {
        chrome.storage.local.set({ [key]: value });
    }

    function getSupaUrlFormatted() {
        return supaUrl ? supaUrl.replace(/\/$/, '') : '';
    }

    // =====================================================================
    // 🌐 REQUÊTES SUPABASE (VIA BACKGROUND SERVICE WORKER)
    // =====================================================================
    function checkSupaConnection() {
        const statusEl = document.getElementById('cr-sync-text');
        const formattedUrl = getSupaUrlFormatted();
        if (!formattedUrl || !supaKey) {
            if (statusEl) statusEl.innerText = t('errMissing');
            return;
        }
        if (statusEl) statusEl.innerText = t('cloudCheck');

        chrome.runtime.sendMessage({
            action: 'SUPABASE_REQUEST',
            method: 'GET',
            url: `${formattedUrl}/rest/v1/episode_skips?limit=1`,
            apiKey: supaKey
        }, (res) => {
            if (res && res.success) {
                if (statusEl) statusEl.innerText = t('cloudOk');
                fetchCurrentEpisodeFromCloud(currentEpisodeId);
            } else {
                if (statusEl) statusEl.innerText = t('errConn');
            }
        });
    }

    function fetchCurrentEpisodeFromCloud(episodeId) {
        const formattedUrl = getSupaUrlFormatted();
        if (!episodeId || !formattedUrl || !supaKey) return;

        const statusEl = document.getElementById('cr-sync-text');
        if (statusEl) statusEl.innerText = t('cloudCheck');

        chrome.runtime.sendMessage({
            action: 'SUPABASE_REQUEST',
            method: 'GET',
            url: `${formattedUrl}/rest/v1/episode_skips?episode_id=eq.${episodeId}`,
            apiKey: supaKey
        }, (res) => {
            if (res && res.success && Array.isArray(res.data)) {
                localData[episodeId] = {};
                res.data.forEach(row => {
                    localData[episodeId][row.skip_type] = { start: row.start_time, end: row.end_time };
                });
                updateMenuList();
                drawHighlights();
                if (statusEl) {
                    statusEl.innerText = t('cloudOk');
                    setTimeout(() => { if (statusEl.innerText === t('cloudOk')) statusEl.innerText = ""; }, 3000);
                }
            }
        });
    }

    function timeToSeconds(timeStr) {
        if (!timeStr) return 0;
        const parts = timeStr.split(':').map(Number);
        if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
        if (parts.length === 2) return parts[0] * 60 + parts[1];
        return isNaN(parts[0]) ? 0 : parts[0];
    }

    function secondsToTime(seconds) {
        if (isNaN(seconds)) return "00:00";
        seconds = Math.max(0, seconds);
        const h = Math.floor(seconds / 3600);
        const m = Math.floor((seconds % 3600) / 60);
        const s = Math.floor(seconds % 60);
        if (h > 0) return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
        return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    }

    function getEpisodeId() {
        const match = window.location.pathname.match(/\/watch\/([^\/]+)/);
        return match ? match[1] : null;
    }

    // =====================================================================
    // ⏭️ MOTEUR DE SKIP & RACCOURCIS
    // =====================================================================
    function forceJumpToTime(targetTime) {
        if (!videoElement) return;
        isSkipping = true;
        const slider = document.querySelector('input.timeline-slider[type="range"]');
        if (slider) {
            slider.value = targetTime;
            slider.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
            slider.dispatchEvent(new Event('input', { bubbles: true }));
            slider.dispatchEvent(new Event('change', { bubbles: true }));
            slider.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
        } else {
            videoElement.currentTime = targetTime;
        }
        setTimeout(() => {
            isSkipping = false;
        }, 200);
    }

    let isPausedByUser = false;
    let firstAnimationFrame = true;
    let countdownStartVideoTime = 0;
    let countdownInitialNumber = 0;

    function handleTimeUpdate() {
        if (!videoElement || isSkipping) return;

        const data = localData[currentEpisodeId] || {};
        const currentTime = videoElement.currentTime;
        const duration = videoElement.duration;

        const activeSegments = [];
        for (const [type, segment] of Object.entries(data)) {
            if (skipTypesEnabled[type]) {
                activeSegments.push({ start: segment.start, end: segment.end });
            }
        }

        const COUNTDOWN_SEC = countdownDuration;
        const totalLength = 126;
        const countdownEl = document.getElementById('cr-countdown-overlay');

        const upcomingSegment = activeSegments.find(seg => currentTime >= seg.start - COUNTDOWN_SEC && currentTime < seg.start);

        if (upcomingSegment && !videoElement.paused) {
            const exactRemaining = upcomingSegment.start - currentTime;

            if (exactRemaining > 0 && exactRemaining <= COUNTDOWN_SEC && countdownEl) {
                if (!countdownEl.querySelector('.cr-spinner')) {
                    countdownEl.innerHTML = `
                        <svg class="cr-spinner" viewBox="0 0 50 50">
                            <circle class="cr-spinner-bg" cx="25" cy="25" r="20"></circle>
                            <circle class="cr-spinner-progress" cx="25" cy="25" r="20"></circle>
                        </svg>
                        <span id="cr-countdown-number"></span>
                    `;
                }

                const progressEl = countdownEl.querySelector('.cr-spinner-progress');
                if (progressEl) {
                    if (firstAnimationFrame) {
                        firstAnimationFrame = false;
                        countdownStartVideoTime = currentTime;
                        countdownInitialNumber = Math.ceil(exactRemaining);

                        progressEl.style.transition = 'none';
                        progressEl.style.strokeDashoffset = 0;
                        progressEl.getBoundingClientRect();
                        progressEl.style.transition = `stroke-dashoffset ${COUNTDOWN_SEC}s linear`;
                        progressEl.style.strokeDashoffset = totalLength;
                    } else if (isPausedByUser) {
                        isPausedByUser = false;
                        const elapsed = COUNTDOWN_SEC - exactRemaining;
                        const newOffset = (elapsed / COUNTDOWN_SEC) * totalLength;

                        progressEl.style.transition = 'none';
                        progressEl.style.strokeDashoffset = newOffset;
                        progressEl.getBoundingClientRect();
                        progressEl.style.transition = `stroke-dashoffset ${exactRemaining}s linear`;
                        progressEl.style.strokeDashoffset = totalLength;
                    }
                }

                const elapsedVideoTime = currentTime - countdownStartVideoTime;
                if (elapsedVideoTime < 0 || elapsedVideoTime > COUNTDOWN_SEC) {
                    countdownStartVideoTime = currentTime;
                    countdownInitialNumber = Math.ceil(exactRemaining);
                }

                let displayRemaining = countdownInitialNumber - Math.floor(elapsedVideoTime);
                if (displayRemaining < 1) displayRemaining = 1;

                const numEl = countdownEl.querySelector('#cr-countdown-number');
                if (numEl && numEl.innerText !== String(displayRemaining)) {
                    numEl.innerText = displayRemaining;
                }

                countdownEl.classList.add('cr-show');
            }
        } else if (upcomingSegment && videoElement.paused) {
            isPausedByUser = true;
            countdownEl.classList.remove('cr-show');
        } else if (countdownEl) {
            countdownEl.classList.remove('cr-show');
            firstAnimationFrame = true;
        }

        const currentSegment = activeSegments.find(seg => currentTime >= seg.start && currentTime < seg.end - 0.5);
        if (currentSegment) {
            let targetTime = currentSegment.end;
            let extended = true;

            while (extended) {
                extended = false;
                for (const seg of activeSegments) {
                    if (seg.start <= targetTime && seg.end > targetTime) {
                        targetTime = seg.end;
                        extended = true;
                    }
                }
            }

            if (!isNaN(duration) && targetTime > duration - 2) {
                targetTime = duration - 2;
            }

            if (currentTime < targetTime && currentTime < duration - 3) {
                if (countdownEl) countdownEl.classList.remove('cr-show');
                firstAnimationFrame = true;
                forceJumpToTime(targetTime);
            }
        }
    }

    function toggleMainMenu() {
        const menu = document.getElementById('cr-skip-menu');
        if (!menu) return;

        if (menu.style.display === 'block') {
            menu.style.display = 'none';
        } else {
            menu.style.display = 'block';
            if (videoElement && !hasAutoFilled) {
                const ratio = videoElement.currentTime / videoElement.duration;
                let guessType = 'intro';
                if (ratio > 0.8) guessType = 'outro';
                if (ratio > 0.95) guessType = 'preview';
                if (ratio < 0.1 && videoElement.currentTime > 60) guessType = 'recap';

                document.getElementById('cr-type-sel').value = guessType;
                document.getElementById('cr-start-in').value = secondsToTime(videoElement.currentTime);

                const maxDur = videoElement.duration || 0;
                let predictedEnd = videoElement.currentTime + INTRO_OUTRO_LENGTH;
                if (predictedEnd > maxDur) predictedEnd = maxDur;
                document.getElementById('cr-end-in').value = secondsToTime(predictedEnd);

                hasAutoFilled = true;
                if (autoFillTimer) clearTimeout(autoFillTimer);
                autoFillTimer = setTimeout(() => { hasAutoFilled = false; }, 120000);
            }
        }
    }

    function openQuickMenu(type) {
        if (!videoElement) return;
        const menu = document.getElementById('cr-skip-menu');
        const configMenu = document.getElementById('cr-config-menu');
        if (!menu) return;

        menu.style.display = 'block';
        if (configMenu) configMenu.style.display = 'none';

        document.getElementById('cr-type-sel').value = type;
        document.getElementById('cr-start-in').value = secondsToTime(videoElement.currentTime);

        const maxDur = videoElement.duration || 0;
        let predictedEnd = videoElement.currentTime + INTRO_OUTRO_LENGTH;
        if (predictedEnd > maxDur) predictedEnd = maxDur;
        document.getElementById('cr-end-in').value = secondsToTime(predictedEnd);

        hasAutoFilled = true;
        if (autoFillTimer) clearTimeout(autoFillTimer);
        autoFillTimer = setTimeout(() => { hasAutoFilled = false; }, 120000);

        setTimeout(() => {
            const saveBtn = document.getElementById('cr-save-btn');
            if (saveBtn) saveBtn.click();
        }, 50);
    }

    window.addEventListener('keydown', (e) => {
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.className === "ms-shadow") {
            e.stopImmediatePropagation();
            return;
        }

        if (e.target.tagName === 'BUTTON') return;

        if (e.code === hotkeysConfig.togglePlay.key) {
            e.preventDefault(); e.stopPropagation();
            if (videoElement.paused) videoElement.play();
            else videoElement.pause();
            return;
        }

        if (e.code === hotkeysConfig.toggleFullscreen.key) {
            e.preventDefault(); e.stopPropagation();

            const nativeFullscreenBtn = document.querySelector('[data-testid="fullscreen-button"]') ||
                document.querySelector('[data-testid="exit-fullscreen-button"]') ||
                document.querySelector('[aria-label="Fullscreen"]') ||
                document.querySelector('[aria-label="Exit Fullscreen"]');

            if (nativeFullscreenBtn) {
                nativeFullscreenBtn.click();
            } else {
                if (!document.fullscreenElement) {
                    const player = document.querySelector('.video-player') || playerContainer || document.documentElement;
                    if (player.requestFullscreen) player.requestFullscreen();
                } else {
                    if (document.exitFullscreen) document.exitFullscreen();
                }
            }
            return;
        }

        if (e.code === hotkeysConfig.reloadStream.key) {
            e.preventDefault(); e.stopPropagation();
            forceJumpToTime(videoElement.currentTime + 0.001);
            return;
        }

        if (e.code === hotkeysConfig.addAuto.key) {
            e.preventDefault(); e.stopPropagation();
            if (videoElement.duration) {
                const ratio = videoElement.currentTime / videoElement.duration;
                if (ratio > 0.95) {
                    openQuickMenu('preview');
                } else {
                    const type = (videoElement.currentTime < videoElement.duration / 2) ? 'intro' : 'outro';
                    openQuickMenu(type);
                }
            }
            return;
        }

        if (e.code === hotkeysConfig.openIntro.key) {
            e.preventDefault(); e.stopPropagation();
            openQuickMenu('intro');
            return;
        }

        if (e.code === hotkeysConfig.openOutro.key) {
            e.preventDefault(); e.stopPropagation();
            openQuickMenu('outro');
            return;
        }

        if (e.code === hotkeysConfig.openMenu.key) {
            e.preventDefault(); e.stopPropagation();
            toggleMainMenu();
            return;
        }

        let fwdMatch = hotkeysConfig.forward.find(h => h.key === e.code);
        if (fwdMatch) {
            e.preventDefault(); e.stopPropagation();
            let targetTime = Math.min(videoElement.duration, videoElement.currentTime + fwdMatch.time);
            forceJumpToTime(targetTime);
            return;
        }

        let bwdMatch = hotkeysConfig.backward.find(h => h.key === e.code);
        if (bwdMatch) {
            e.preventDefault(); e.stopPropagation();
            let targetTime = Math.max(0, videoElement.currentTime - bwdMatch.time);
            forceJumpToTime(targetTime);
            return;
        }
    }, true);

    function drawHighlights() {
        if (!videoElement) return;
        let sliderInput = document.querySelector('input.timeline-slider[type="range"]');
        let seekBarContainer = sliderInput ? sliderInput.parentElement : null;
        if (!seekBarContainer) return;

        let overlay = document.getElementById('cr-progress-overlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'cr-progress-overlay';
            seekBarContainer.appendChild(overlay);
        } else {
            overlay.innerHTML = '';
        }

        if (isNaN(videoElement.duration) || videoElement.duration === 0) return;
        const data = localData[currentEpisodeId] || {};
        const duration = videoElement.duration;

        ['intro', 'outro', 'recap', 'preview'].forEach(type => {
            if (data[type]) {
                const hl = document.createElement('div');
                hl.className = `cr-highlight cr-hl-${type}`;
                hl.style.left = `${(data[type].start / duration) * 100}%`;
                hl.style.width = `${((data[type].end - data[type].start) / duration) * 100}%`;
                overlay.appendChild(hl);
            }
        });
    }

    const CR_GEAR_PATH = `M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.06-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.05-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.12.56-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.73 8.87c-.11.2-.06.47.12.61l2.03 1.58c-.04.3-.06.62-.06.94s.02.64.06.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .43-.17.47-.41l.36-2.54c.59-.24 1.12-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.11-.2.06-.47-.12-.61l-2.03-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z`;
    const CR_GEAR_SVG_MAIN = `<svg viewBox="0 0 24 24" fill="currentColor" class="kat:w-24 kat:h-24 kat:@lg:w-40 kat:@lg:h-40 kat:shrink-0"><path d="${CR_GEAR_PATH}"/></svg>`;
    const CR_GEAR_SVG_MINI = `<svg viewBox="0 0 24 24" fill="currentColor" style="width:18px;height:18px;"><path d="${CR_GEAR_PATH}"/></svg>`;
    const CR_CLOCK_SVG = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z"/></svg>`;
    const CR_START_SVG = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"/></svg>`;
    const CR_END_SVG = `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 18l8.5-6L6 6v12zM16 6v12h2V6h-2z"/></svg>`;

    // =====================================================================
    // 🖥️ INTERFACE UTILISATEUR & ÉVÉNEMENTS DOM
    // =====================================================================

    function initMenuAndButton() {
        videoElement = document.querySelector('video');
        if (!videoElement) return;
        playerContainer = videoElement.parentElement.parentElement;
        if (!playerContainer) return;

        if (!videoElement.dataset.crSkipInitialized) {
            videoElement.addEventListener('timeupdate', handleTimeUpdate);
            videoElement.addEventListener('playing', handleTimeUpdate);
            videoElement.addEventListener('loadeddata', handleTimeUpdate);

            if (videoElement.readyState >= 2) {
                handleTimeUpdate();
            }

            videoElement.addEventListener('loadedmetadata', () => setTimeout(drawHighlights, 1000));
            videoElement.dataset.crSkipInitialized = "true";
        }

        if (!document.getElementById('cr-countdown-overlay')) {
            const cd = document.createElement('div');
            cd.id = 'cr-countdown-overlay';

            const controlsRoot = document.querySelector('[data-testid="player-controls-root"]');
            if (controlsRoot) {
                const spacer = controlsRoot.querySelector('.kat\\:grow');
                if (spacer && spacer.nextSibling) {
                    controlsRoot.insertBefore(cd, spacer.nextSibling);
                } else {
                    controlsRoot.appendChild(cd);
                }
            } else {
                const videoWrapper = videoElement.closest('[data-testid="vilos-player"]') || videoElement.parentNode;
                videoWrapper.appendChild(cd);
            }
        }

        if (!document.getElementById('cr-skip-menu')) {
            const stop = (e) => e.stopPropagation();

            const menu = document.createElement('div');
            menu.id = 'cr-skip-menu';
            menu.innerHTML = `
                <div class="cr-menu-header">
                    <h3>⚙️ CR Utilities</h3>
                    <div class="cr-header-actions">
                        <button class="cr-icon-btn" id="cr-close-menu">✖</button>
                    </div>
                </div>

                <div style="font-size: 13px; color: #ddd; margin-bottom: 8px;"><b>${t('autoSkip')}</b></div>
                <div class="cr-types-grid">
                    <label><input type="checkbox" class="cr-cb-type" value="intro" ${skipTypesEnabled.intro ? 'checked' : ''}> Intro</label>
                    <label><input type="checkbox" class="cr-cb-type" value="outro" ${skipTypesEnabled.outro ? 'checked' : ''}> Outro</label>
                    <label><input type="checkbox" class="cr-cb-type" value="recap" ${skipTypesEnabled.recap ? 'checked' : ''}> Recap</label>
                    <label><input type="checkbox" class="cr-cb-type" value="preview" ${skipTypesEnabled.preview ? 'checked' : ''}> Preview</label>
                </div>

                <hr style="border-color: rgba(255,255,255,0.05); margin: 12px 0;">

                <div class="cr-row">
                    <label>${t('type')}</label>
                    <select id="cr-type-sel">
                        <option value="intro">Intro</option>
                        <option value="outro">Outro</option>
                        <option value="recap">Recap</option>
                        <option value="preview">Preview</option>
                    </select>
                </div>

                <div class="cr-row"><label>${t('start')}</label><div class="cr-input-group">
                    <input type="text" id="cr-start-in" placeholder="00:00">
                    <button class="cr-btn-time" id="cr-get-start" title="${t('currTime')}">${CR_CLOCK_SVG}</button>
                    <button class="cr-btn-time" id="cr-get-start-zero" title="${t('zeroTime')}">${CR_START_SVG}</button>
                </div></div>

                <div class="cr-row"><label>${t('end')}</label><div class="cr-input-group">
                    <input type="text" id="cr-end-in" placeholder="01:30">
                    <button class="cr-btn-time" id="cr-get-end" title="${t('currTime')}">${CR_CLOCK_SVG}</button>
                    <button class="cr-btn-time" id="cr-get-max" title="${t('maxTime')}">${CR_END_SVG}</button>
                </div></div>

                <button class="cr-btn-save" id="cr-save-btn">${t('saveBtn')}</button>
                <div id="cr-saved-list"></div>
                <div class="cr-sync-status" id="cr-sync-text">${t('verify')}</div>
            `;
            playerContainer.appendChild(menu);
            menu.addEventListener('mousedown', stop); menu.addEventListener('click', stop);

            document.querySelectorAll('.cr-cb-type').forEach(cb => {
                cb.onchange = (e) => {
                    skipTypesEnabled[e.target.value] = e.target.checked;
                    saveStorage('cr_skip_types', skipTypesEnabled);
                };
            });
            
            document.getElementById('cr-close-menu').onclick = () => menu.style.display = 'none';

            document.getElementById('cr-get-start').onclick = () => {
                document.getElementById('cr-start-in').value = secondsToTime(videoElement.currentTime);
                const maxDur = videoElement.duration || 0;
                let predictedEnd = videoElement.currentTime + INTRO_OUTRO_LENGTH;
                if (predictedEnd > maxDur) predictedEnd = maxDur;
                document.getElementById('cr-end-in').value = secondsToTime(predictedEnd);
            };

            document.getElementById('cr-get-start-zero').onclick = () => {
                document.getElementById('cr-start-in').value = "00:00";
            };

            document.getElementById('cr-get-end').onclick = () => {
                document.getElementById('cr-end-in').value = secondsToTime(videoElement.currentTime);
            };

            document.getElementById('cr-get-max').onclick = () => {
                if (videoElement && videoElement.duration) {
                    document.getElementById('cr-end-in').value = secondsToTime(videoElement.duration);
                }
            };

            document.getElementById('cr-save-btn').onclick = () => {
                const status = document.getElementById('cr-sync-text');
                const type = document.getElementById('cr-type-sel').value;
                const start = timeToSeconds(document.getElementById('cr-start-in').value);
                let end = timeToSeconds(document.getElementById('cr-end-in').value);

                const maxDur = videoElement ? videoElement.duration : Infinity;
                if (end > maxDur) { end = maxDur; }

                localData[currentEpisodeId] = localData[currentEpisodeId] || {};
                localData[currentEpisodeId][type] = { start, end };

                document.getElementById('cr-start-in').value = '';
                document.getElementById('cr-end-in').value = '';
                hasAutoFilled = false;
                if (autoFillTimer) { clearTimeout(autoFillTimer); autoFillTimer = null; }

                updateMenuList();
                drawHighlights();

                const formattedUrl = getSupaUrlFormatted();
                if (formattedUrl && supaKey) {
                    status.innerText = t('cloudSend');
                    const payload = {
                        episode_id: currentEpisodeId,
                        skip_type: type,
                        start_time: start,
                        end_time: end
                    };

                    chrome.runtime.sendMessage({
                        action: 'SUPABASE_REQUEST',
                        method: 'POST',
                        url: `${formattedUrl}/rest/v1/episode_skips`,
                        apiKey: supaKey,
                        body: payload,
                        isUpsert: true
                    }, (res) => {
                        if (res && res.success) {
                            status.innerText = t('cloudSyncOk');
                        } else {
                            status.innerText = t('errConn');
                        }
                        setTimeout(() => { if (status && status.innerText === t('cloudSyncOk')) status.innerText = ""; }, 3000);
                    });
                }
            };

            updateMenuList();
            checkSupaConnection();
        }

        if (!document.getElementById('cr-skip-btn')) {
            const outer = document.createElement('div');
            outer.className = 'kat:relative';
            outer.style.display = 'flex';
            outer.style.alignItems = 'center';

            const inner = document.createElement('div'); inner.className = 'kat:relative';
            const btn = document.createElement('button');
            btn.id = 'cr-skip-btn'; btn.type = 'button'; btn.title = "CR Utilities";
            btn.className = 'kat:flex kat:items-center kat:justify-center kat:h-44 kat:w-44 kat:@lg:h-64 kat:@lg:w-64 kat:opacity-75 kat:hover:opacity-100 kat:fill-icon-tertiary kat:hover:bg-neutral-700 kat:rounded-full kat:cursor-pointer';
            btn.innerHTML = CR_GEAR_SVG_MAIN;

            const block = (e) => { e.preventDefault(); e.stopPropagation(); };
            btn.addEventListener('click', (e) => {
                block(e);
                toggleMainMenu();
            });
            btn.addEventListener('mousedown', block);
            inner.appendChild(btn); outer.appendChild(inner);

            let target = document.querySelector('[data-testid="track-selection-button"]') ||
                document.querySelector('[data-testid="playback-speed-button"]') ||
                document.querySelector('[data-testid="next-episode-icon"]') ||
                document.querySelector('[data-testid="settings-button"]') ||
                document.querySelector('[data-testid="audio-and-subtitles-button"]');

            if (!target && playerContainer) {
                const all = Array.from(playerContainer.querySelectorAll('svg')).filter(svg => !svg.closest('#cr-skip-menu, #cr-config-menu, #cr-skip-btn'));
                target = all.length > 2 ? all[all.length - 2].closest('button, [role="button"]') : null;
            }
            if (target) {
                let btnGroup = target.parentElement;
                while (btnGroup && btnGroup.children.length < 2 && btnGroup.tagName !== 'BODY') {
                    btnGroup = btnGroup.parentElement;
                }
                if (btnGroup) { btnGroup.insertBefore(outer, btnGroup.firstChild); }
                else { target.parentElement.insertBefore(outer, target); }
            }
        }
    }

    function updateMenuList() {
        const list = document.getElementById('cr-saved-list');
        if (!list) return;
        list.innerHTML = `<div class="cr-saved-title">${t('savedList')}</div>`;
        const data = localData[currentEpisodeId] || {};

        let hasData = false;
        Object.keys(data).forEach(type => {
            hasData = true;
            const item = document.createElement('div'); item.className = 'cr-saved-item';
            let color = '#f47521';
            if (type === 'outro') color = '#dc3545';
            if (type === 'recap') color = '#ffc107';
            if (type === 'preview') color = '#007bff';

            item.innerHTML = `<span><b style="color:${color};">${type.toUpperCase()}</b> ${secondsToTime(data[type].start)} - ${secondsToTime(data[type].end)}</span><button title="${t('delete')}">✖</button>`;
            item.querySelector('button').onclick = () => {
                delete localData[currentEpisodeId][type];
                updateMenuList();
                drawHighlights();

                const formattedUrl = getSupaUrlFormatted();
                if (formattedUrl && supaKey) {
                    const status = document.getElementById('cr-sync-text');
                    if (status) status.innerText = t('cloudDel');

                    chrome.runtime.sendMessage({
                        action: 'SUPABASE_REQUEST',
                        method: 'DELETE',
                        url: `${formattedUrl}/rest/v1/episode_skips?episode_id=eq.${currentEpisodeId}&skip_type=eq.${type}`,
                        apiKey: supaKey
                    }, (res) => {
                        if (res && res.success) {
                            if (status) status.innerText = t('cloudSyncOk');
                        } else {
                            if (status) status.innerText = t('errConn');
                        }
                        setTimeout(() => { if (status && status.innerText === t('cloudSyncOk')) status.innerText = ""; }, 3000);
                    });
                }
            };
            list.appendChild(item);
        });

        if (!hasData) {
            list.innerHTML += `<div style="color: #666; padding-left: 5px;">${t('emptyList')}</div>`;
        }
    }

    window.addEventListener('pointerdown', (e) => {
        const m = document.getElementById('cr-skip-menu');
        const c = document.getElementById('cr-config-menu');
        const b = document.getElementById('cr-skip-btn');
        if (m?.style.display === 'block' && !m.contains(e.target) && !b?.contains(e.target)) m.style.display = 'none';
        if (c?.style.display === 'block' && !c.contains(e.target) && !b?.contains(e.target)) {
            if (!e.target.classList.contains('capturing')) c.style.display = 'none';
        }
    }, true);

    // ==========================================
    // GESTIONNAIRE D'ÉVÉNEMENTS ET ROUTAGE
    // ==========================================
    let lastUrl = "";
    let playerObserver = null;

    function waitForPlayer(callback) {
        // Si la vidéo existe déjà dans le DOM
        const video = document.querySelector('video');
        if (video) {
            callback();
            return;
        }

        // Sinon, on annule l'ancien observer s'il tournait encore
        if (playerObserver) playerObserver.disconnect();

        // On observe l'apparition du lecteur dans le DOM
        playerObserver = new MutationObserver((mutations, observer) => {
            if (document.querySelector('video')) {
                observer.disconnect(); // On stoppe l'observation dès qu'on a trouvé la vidéo
                playerObserver = null;
                callback();
            }
        });

        playerObserver.observe(document.body || document.documentElement, {
            childList: true,
            subtree: true
        });
    }

    function handleEpisodeChange() {
        const id = getEpisodeId();
        if (!id) {
            currentEpisodeId = null;
            videoElement = null;
            playerContainer = null;
            return;
        }

        if (id !== currentEpisodeId) {
            currentEpisodeId = id;
            hasAutoFilled = false;
            if (autoFillTimer) { clearTimeout(autoFillTimer); autoFillTimer = null; }
            fetchCurrentEpisodeFromCloud(id);
        }

        // On attend que la vidéo soit réellement injectée dans le DOM
        waitForPlayer(() => {
            initMenuAndButton();
            if (videoElement) drawHighlights();
        });
    }

    function checkUrlChange() {
        const currentUrl = location.href;
        if (currentUrl !== lastUrl) {
            lastUrl = currentUrl;
            handleEpisodeChange();
        }
    }

    // Intercepte les changements de page (navigation SPA)
    const urlObserver = new MutationObserver(checkUrlChange);
    urlObserver.observe(document.head || document.documentElement, { subtree: true, childList: true });

    window.addEventListener('popstate', checkUrlChange);

    // Exécution au chargement initial
    checkUrlChange();
})();