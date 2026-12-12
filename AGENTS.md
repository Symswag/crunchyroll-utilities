# AGENTS.md

Notes for AI agents and contributors working on this repository. User-facing documentation lives in `README.md`.

## Project

**Crunchyroll Utilities** is a Chrome extension (Manifest V3). It adds the following to the Crunchyroll player:
- auto-skip of segments (intro, outro, recap, preview), with a countdown before each skip;
- local storage of segments, plus optional sync with the user's own Supabase table;
- configurable keyboard shortcuts;
- coloured segment markers on the timeline.

It has no build step, no bundler and no runtime dependencies. The repository folder is loaded as-is with **Load unpacked** in `chrome://extensions`.

## Layout

```
manifest.json                 MV3 manifest; sets the content script load order
_locales/{en,fr}/messages.json  all UI strings (chrome.i18n)
assets/icons/                 icon16/32/48/128.png
src/shared/      loaded in every context
  constants.js   CR: segment types, storage keys, default hotkeys, countdown limits, message names
  i18n.js        I18n.t(key), I18n.translate(root) for data-i18n* attributes, I18n.formatKey(code)
  settings.js    Settings: load/get/save/onChange over chrome.storage.local, with normalizers
  time.js        Time.parse (NaN when invalid) / Time.format
  dom.js         el(tag, props, ...children), a small DOM builder
  cloud.js       Cloud: content/popup → service worker messaging
  ui.css         shared components (.cr-section, buttons, .cr-type-* colours)
src/background/
  service-worker.js  importScripts + message HANDLERS map (checks sender.id)
  supabase.js        Supabase REST client (fetchEpisode, upsertSegment, deleteSegment, testConnection)
src/content/     injected on *.crunchyroll.com
  state.js           Session (current episodeId from URL)
  segment-logic.js   pure functions: activeSegments, findUpcoming, computeSkipTarget, guessType...
  segment-store.js   local-first store with a pending queue and cloud sync
  player.js          video/container lookup, seek, fullscreen, play/pause
  countdown.js       ring countdown shown before a skip
  highlights.js      timeline markers (idempotent through a signature check)
  menu.js            segment editor panel (#cr-skip-menu)
  player-button.js   the gear button in the player controls
  hotkeys.js         keydown handler (capture phase)
  main.js            entry point: sync loop, video binding, playback tick
src/popup/       popup.html/js/css + hotkey-editor.js
test/            Node built-in test runner; load-scripts.js loads the classic scripts into a vm context
```

## Conventions

- **Scripts are classic, not ES modules.** Each file defines one global, e.g. `const Foo = (() => { ... return {...}; })();`. When you add a file, register it in the right load order:
  - in `manifest.json` → `content_scripts.js` (dependencies first, `main.js` last);
  - in `src/popup/popup.html` (`<script>` tags);
  - in `importScripts(...)` in `service-worker.js`.
- **Strings:** never hard-code UI text. Add a key to **both** `_locales/en/messages.json` and `_locales/fr/messages.json`, then use `I18n.t('key')` or a `data-i18n="key"` attribute.
- **DOM:** build nodes with `el()` and use `text`/`textContent` for any data. `innerHTML` (the `svg` prop) is only for the trusted icon strings in `icons.js`, never for storage or cloud data.
- **CSS:** prefix every class and id with `cr-` to avoid clashes with Crunchyroll. Content-script CSS uses `!important` only where Crunchyroll's styles would override it.
- **Settings:** always go through `Settings` (normalized, with defaults merged). The storage keys in `CR.STORAGE_KEYS` must keep their historical values (`cr_skip_types`, `cr_countdown_sec`, `cr_hotkeys_multi`, `cr_supa_url`, `cr_supa_key`) so existing users keep their data.
- **Network:** only the service worker calls Supabase. Content scripts and the popup go through `Cloud.*` → `chrome.runtime.sendMessage({ type, ...payload })`. The worker replies `{ ok, data }` or `{ ok: false, error }`. The worker reads credentials itself from `Settings`; they are never sent in messages.
  - Watch out: the message field is `type`, so the segment type is passed as `skipType`.
- **Pure logic** (time maths, skip decisions) goes in `segment-logic.js` / `time.js` and gets unit tests.

## Key behaviours

- **Episode storage:** each episode is a local record under `cr_episode:<episodeId>`, shaped `{ segments: { intro: {start, end}, ... }, pending: { intro: 'upsert' | 'delete' } }`.
  - Pending operations are flushed on the next load once the cloud is configured.
  - Revision counters discard stale cloud responses.
- **Supabase table:** `episode_skips(episode_id, skip_type, start_time, end_time, updated_at)`, primary key `(episode_id, skip_type)`. Upsert uses `on_conflict=episode_id,skip_type` with `Prefer: resolution=merge-duplicates`.
- **Skip rules** (in `computeSkipTarget`):
  - chained segments are skipped in one jump;
  - the target is clamped to `duration - CR.END_MARGIN` (2 s), so Crunchyroll's "next episode" still triggers;
  - no skip happens in the last seconds of the video.
- **SPA navigation:** Crunchyroll changes episodes without reloading the page. `main.js` resyncs on:
  - a throttled `MutationObserver`;
  - a 1 s fallback interval;
  - `popstate`.

  Everything that `sync()` touches must be idempotent: bind the video once (WeakSet), and only redraw highlights when their signature changes, otherwise the MutationObserver loops.
- **Hotkeys:**
  - active only on `/watch/` pages that have a video;
  - Ctrl, Alt and Meta combinations are ignored;
  - typing in inputs is ignored.

## Checks

```bash
npm test
```

Runs the unit tests (Node ≥ 18, no install needed). Also run `node --check` on edited JS files.

To check by hand: reload the extension in `chrome://extensions`, then reload a Crunchyroll episode tab. For automated end-to-end runs, Playwright can load the extension with `--load-extension` in a persistent context (`channel: 'chromium'`) and serve a fake `crunchyroll.com` page through `context.route`.

## Release

Bump `version` in `manifest.json`, and the badge in `README.md` with it. Keep the `key` field: it pins the extension ID.
