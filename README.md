# ⚙️ Crunchyroll Utilities

![Version](https://img.shields.io/badge/version-9.1.0-orange.svg)
![Platform](https://img.shields.io/badge/platform-Chrome%20Extension-blue.svg)

A lightweight "Swiss Army knife" Chrome extension for Crunchyroll: auto-skip of intros, outros, recaps and previews, optional cloud sync through Supabase, and customizable keyboard shortcuts.

## ✨ Features

* ⏭️ **Auto-skip** of your saved segments, with a configurable countdown before each skip. Chained segments are skipped in one jump, and the video always stops 2 seconds before the end so Crunchyroll's "next episode" kicks in.
* 💾 **Local-first storage**: segments are saved in the browser immediately and work without any cloud. Changes that could not be sent are queued and retried.
* ☁️ **Cloud sync (optional)** through your own Supabase table, to share segments between devices.
* ⌨️ **Keyboard shortcuts** (play/pause, fullscreen, seek, quick add, menu...), editable from the extension popup.
* 🎨 **Timeline markers**: green = intro, red = outro, yellow = recap, blue = preview.
* 🌍 English and French, following the browser language.

## 🚀 Installation

1. Download or clone this repository.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the repository folder (the one containing `manifest.json`).

After updating the files, click **Reload** on the extension card, then reload the Crunchyroll tab.

## ☁️ Cloud sync setup (Supabase, optional)

1. Create a project on [Supabase](https://supabase.com/).
2. In the SQL editor, create the table:
   ```sql
   create table episode_skips (
     episode_id text not null,
     skip_type text not null check (skip_type in ('intro', 'outro', 'recap', 'preview')),
     start_time double precision not null,
     end_time double precision not null,
     updated_at timestamptz default now(),
     primary key (episode_id, skip_type)
   );
   ```
   Times are stored to the hundredth of a second. If you created the table earlier with `real` columns, upgrade them with:
   ```sql
   alter table episode_skips
     alter column start_time type double precision,
     alter column end_time type double precision;
   ```
   For a personal project you can disable RLS on this table; otherwise add select/insert/update/delete policies for the `anon` role.
3. Copy the **Project URL** and the **anon / public API key**.
4. Click the extension icon, paste both values and click **Save**: the popup tells you whether the connection works.

Segments saved before the cloud was configured are uploaded the next time you open the episode.

## 🎮 Usage

1. Open an episode and click the ⚙️ button in the player controls (or press `M`).
2. The form is pre-filled from the current position. Adjust the start/end and click **Save segment**.
3. Or use the quick-add shortcuts (`I` intro, `O` outro, `U` smart add) to save a 90-second segment from the current time.
4. Delete a segment with ✖ in the list.

## 🧑‍💻 Development

```
manifest.json
_locales/{en,fr}/messages.json   translations (chrome.i18n)
assets/icons/                    extension icons
src/shared/      code shared by every context (constants, settings, i18n, time, DOM, cloud messaging, common CSS)
src/background/  service worker: Supabase REST client
src/content/     content script injected in Crunchyroll (player, skip engine, countdown, menu, shortcuts)
src/popup/       extension popup (settings and shortcut editor)
test/            unit tests (Node's built-in test runner)
```

The scripts are plain (non-module) scripts: each file defines one global object, and the load order is set in `manifest.json` (content script), `popup.html` and `importScripts` (service worker).

Run the tests with:

```bash
npm test
```
