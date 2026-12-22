# Ayanami Raising Project — Master Edition Implementation Plan

## Vision & Deliverable
Build a new, standalone **Cloudflare Pages–ready** web application in [Ayanami Master Edition/](file:///Users/h009/Desktop/rei/Ayanami%20Master%20Edition/) (leaving your existing faithful PC standalone build [Ayanami Raising Project.html](file:///Users/h009/Desktop/rei/Ayanami%20Raising%20Project.html) and [Ayanami Engine/](file:///Users/h009/Desktop/rei/Ayanami%20Engine) completely intact) that unifies **every route, ending, voice line, movie, costume, minigame, and UI feature** across all three source dumps:

| Source Dump | What the Master Edition Takes From It |
|---|---|
| **2001 PC** ([arik.exe](sources/arik.exe)) | Native **800×600** UI baseline & shared Rei CGs/backgrounds/portraits/outfits (1,433 assets), **1,765+ voiced protagonist lines** (toggleable, Rei route only), **14 job endings the PS2 dropped**, the PC takes of the endings and shop lines that PS2 re-recorded, PC-only **`e085`** (beer/fridge event + CG), PC-only **`e013`** (as an Album extra), **18 save slots**, optional **999 stat cap**, PC Russian strings exported as a future seed for `ru.json` |
| **2003 PS2** ([SLPM_653.34](sources/Shin%20Seiki%20Evangelion%20-%20Ayanami%20Ikusei%20Keikaku%20with%20Asuka%20Hokan%20Keikaku%20%28Japan%29.zip)) | Full **Asuka route** (Jun 10 – Mar 24, 104 events, 27 base endings, 20 schedules, 10 town outings, Asuka room, 59 new Asuka portraits, 25+ outfits), **9 new Rei endings** (`da31`, `da33`–`da40`), **63 anime/battle `.SFD` movies** (OP, credits, intro, demo, 59 battle cut-ins), **7,486 voices** + **7 new BGM** + **25 new SE**, **8 real-world/Broccoli shops** (Tokyu Hands, Gamers, Animate, TSUTAYA, etc.), Dejiko & Ranpha costumes, **214-picture Album**, **Options menu**, **MentalCare + WordDic + Talk**, title flow + 22 credits pages (`TITLE.SCD`), keyboard/menu/schedule art (`KB.DPF`, `MM.DPF`, `SCD.DPF`), native Japanese base script (`ja`) |
| **2008 Nintendo DS** ([COIJ clean](sources/Shinseiki%20Evangelion%20-%20Ayanami%20Ikusei%20Keikaku%20DS%20with%20Asuka%20Hokan%20Keikaku%20%28Japan%29.zip)) | **2 extra endings** (**`scr_da32`** Rei & **`scr_ds22`** Asuka — Dejiko *Gamers Store Manager* endings → **68 total endings**), ***Gurren Lagann* Nia & Yoko costumes** (added alongside PS2 Dejiko & Ranpha → **113 total items**), the **quiz mode** (in-game title 新世紀クイズ エヴァQ: 630 questions, 105 voice lines, 5 tunes, SD sprites), ***Soul's Refrain*** ending theme (`zendNEW.adx`), DS-only `da32`/`ds22`/quiz voice & SE clips, **revised DS script text** (selectable), **DS opening movie** (a different cut from PS2, same song), **Rei and Asuka's Gamers shop pictures**, 11 item pictures, all 313 standing drawings **down to the feet**, optional **DS battle view** (2,437 cut-in + 2,003 radar frames) |

---

## Architecture Overview

```mermaid
flowchart LR
  subgraph Sources["Offline Extraction Pipeline (tools/)"]
    PC["PC arik.exe\n800x600 LB5 + 4,743 WAV/MPI + 163 RU txt"]
    PS2["PS2 DATA.BIN + SLPM_653.34\n640x448 TIM2/ACS + 7,486 ADX + 63 SFD + 4 SCD"]
    DS["DS Clean .nds (COIJ)\n256x192 BIN + 6,859 ADX + Quiz + da32/ds22"]
  end

  subgraph Build["Unified Compiler & Media Packer"]
    Media["Media Pipeline (ffmpeg Lanczos + cwebp)\nLoose content-hashed files\n+ H.264 MP4 Videos (<15 MiB each)"]
    VMIR["Unified Script & Data Compiler\nPC .txt + PS2/DS .SCD -> Master IR JSON"]
    I18N["i18n String Table Pipeline\ndata/lang/ja.json (active) + drop-in ru/en schema"]
  end

  subgraph App["dist/ — Cloudflare Pages Static App (~13-15k files, all <25 MiB)"]
    HTML["index.html + front.css + style.css + _headers"]
    Engine["js/engine.js (Unified VM + MentalCare + Quiz + Battle)"]
    UI["js/ui.js (800x600 28-Layer Canvas + <video> Overlay)"]
    Loader["js/assets.js (Manifest Loader + Preloader)"]
  end

  PC --> Media & VMIR & I18N
  PS2 --> Media & VMIR & I18N
  DS --> Media & VMIR & I18N
  Media --> Loader
  VMIR --> Engine
  I18N --> Engine & UI
```

---

## Key Technical Design Decisions

### 1. Cloudflare Pages Packaging (`dist/`): Loose Files, No Packs
Cloudflare Pages allows **25 MiB per file** and **20,000 files per site** on the free plan. It does **not** serve partial files: its docs say Range requests get a `200`, and live tests returned the whole file. Range-indexed `.pack` bundles would therefore download a whole pack for each voice line, and an `Accept-Ranges` header cannot change that.

- **Ship loose, content-hashed files** (e.g. `assets/voice/V001001.3f9a1c.mp3`). Estimated total: **13,000–15,000 files**, under the limit.
- **Custom domain:** it does not change this by default. A Cache Rule could serve partial files once cached, but the first request still fetches everything and old files can linger after a deploy, so the design does not rely on it.
- **On-demand loading:** `js/assets.js` reads `assets/manifest.json` once (asset ID → hashed path, size), then fetches single files. It preloads the next few lines, faces and backgrounds of the running script.
- **Movies:** fetch each MP4 whole and play it from a blob URL, because Safari needs Range support to stream. Show a loading state for the opening (~12 MiB) and preload battle clips when a battle starts. Store each movie as a **silent MP4 plus a separate MP3**, and play the sound through the same audio mixer as everything else, so browsers do not block it and the volume settings apply.
- **DS battle frames** are encoded as short MP4s or sprite sheets, never as ~4,400 loose images.
- **`dist/` layout**:
  - `index.html`, `front.css`, `style.css`, `_headers` (long immutable caching for hashed `assets/*`, short caching for HTML and `manifest.json`; no `Accept-Ranges`)
  - `js/{engine.js, ui.js, assets.js, quiz.js, mentalcare.js, i18n.js}`
  - `data/{scripts_rei.json, scripts_asuka.json, scripts_battle.json, scripts_extra.json, scripts_title.json, items.json, rules.json, endings.json, album.json, mentalcare.json, talk.json, quiz.json}` (lazy-loaded per route/mode)
  - `data/lang/index.json` + for each language `ja-ui.json` (menus and messages), `ja.json` (story and tables), `ja-ds.json` (DS wording, see section 3), `ja-quiz.json`
  - `assets/manifest.json`, `assets/img/`, `assets/voice/`, `assets/bgm/`, `assets/se/`, `assets/video/`
- **Local dev server**: `npx wrangler pages dev dist`, or any static server.
- **Deploy**: `npx wrangler pages deploy dist`.
- **Keep it private**: this contains GAINAX's complete game. Put Cloudflare Access (login) in front of **both** the custom domain and the project's `*.pages.dev` address before the first upload.

### 2. Art Resolution & Upscaling Hierarchy (800×600 Canvas)
Every visual asset resolves through a strict **highest-native-resolution-first** table:
1. **Tier 1 — Native 800×600 PC (`arik.exe`)**: Used directly for all shared UI frames, 14-layer Rei room, shared backgrounds (`h*`), Rei CGs, shared portraits (`fa`–`fs`), and all 26 original Rei standing outfits (`g001`–`g089`).
2. **Tier 2 — PS2 `TIM2` / `ACS` (640×448) → Clean Lanczos Upscale**:
   - Full-screen PS2-only CGs/backgrounds (Asuka route `AE*`/`ED*`, 9 new Rei endings `AD31`–`AD40`, Asuka room `A_RM_OBJ`, 8 shop interiors, battle maps `B_MP18`–`B_MP25`): decoded from tiled 256×256 RGBA32 TIM2 and upscaled cleanly via `ffmpeg -sws_flags lanczos` to `800×600` (or aspect-fitted `800×560` framed cleanly inside `800×600` where appropriate to prevent vertical distortion — exact framing verified visually per category).
   - Standing sprites (`AS_001`–`AS_129` at `300×448`, extra PS2 Rei outfits like Dejiko at `256×448`) & 59 new Asuka portraits (`FC30`–`FC88` at `100×99`): Lanczos-scaled to match PC's exact portrait (`100×100`) and standing girl (`~320×560`) dimensions on the 800×600 stage.
3. **Tier 3 — DS NitroFS `.bin` (256×192) → Clean Lanczos Upscale**:
   - Strictly used only for **DS-exclusive assets** not in PC or PS2: **Nia & Yoko** standing outfits + item icons, **`scr_da32` & `scr_ds22`** Dejiko/Gamers ending CGs, and ***Quiz!? Evangelion*** backgrounds/chibi SD character sprites (`qz*.bin`), the DS opening (`OPMovieH.mods` is the left screen, `OPMovieL.mods` the right), and the optional DS battle view (`cg_cutin_bt.bin`, `cg_btspr.bin`).

**Match pictures by content, not by number.** PC and PS2 number the same pictures differently: of 73 PC pictures compared, none matched the PS2 picture with the same number, and 42 clearly matched one under a different number. Portraits and standing sprites look shifted too. Phase 1 therefore needs a checked mapping table before any PC art can replace PS2 art.

**Brighten PS2 art.** Most PS2 images are stored at 72.5% brightness (white is 185, not 255), so multiply them by 255/185. Skip images that already use the full range, such as 18 of the 25 `B_MP*` maps, `B_STATUS`, `M_WINDOW`, `S_WIN` and `DIALOG`.

### 3. Unified Script VM & Restoring the Protagonist Voice
Because PS2 (`AYA.SCD`, `ASUKA.SCD`, `BATTLE.SCD`) and DS (`aya.scd`, `asuka.scd`) use the **same `SCR\x00` bytecode engine** (`CScriptPlayer::CommandProcess` in `SLPM_653.34`), unifying all three versions is far cleaner than trying to manually stitch 745 scripts by hand:
- **Step A — Decode PS2/DS `.SCD` Bytecode (`tools/decode_scd.py`)**:
  - Disassemble/reverse-engineer the **155 opcodes** (`0x00`–`0x9a`, listed in `notes/ps2_scd_opcodes.txt`) in `SLPM_653.34`'s `CScriptPlayer::CommandProcess` (`0x001b6590`, 11.4 KB) to produce a 100% faithful **Master IR** compiler for `AYA.SCD`, `ASUKA.SCD`, `BATTLE.SCD`, plus DS's `scr_da32` & `scr_ds22`, and `TITLE.SCD` (title flow + credits; its debug menu is optional).
- **Step B — Merge PC Exclusives into the Master IR**:
  - **Restore Protagonist Voice (~1,765 lines)**: Align PC's `e*` / `a*` / `d*` / `shop01` / `sunday1` scripts with PS2's `AYA.SCD` dialogue sequences (using shared non-protagonist `V00xxxx` voice IDs as exact anchor points!) so every matching `ぼく「…」` protagonist line in Rei's route automatically receives its original PC `V00xxxx`/`V20xxxx`/`V30xxxx` audio clip (controlled by the **Protagonist Voice ON/OFF** toggle in Options). The shared IDs were checked: 2,620 exist on both discs. **This covers Rei's route only**; no protagonist recordings exist for Asuka's route or the PS2-only scenes, so the option label must say so.
  - **PC endings and shop voices**: of the PC's 25 job endings, PS2 re-recorded 11 (renumbered: PC `d017` = PS2 `scr_da11`) and replaced 14 with others. All 14 are now in the Master as `pc_d…`. The option **Endings & Shop Voices: PS2 / PC** picks the PC's rules, endings and takes. 15 PC voice IDs have no audio in `arik.exe` and stay text-only.
  - **Restore PC-Only `e085`**: Compile PC's **`e085`** (30-line beer/fridge Sunday event + `e085` CG) into Master IR and wire its exact trigger rule into Rei's Sunday event checks. Almost every spoken line has its original voice.
  - **`e013` as an Album extra, not in the story**: on PC, Rei tells you on July 3 that the EVA-02 pilot has arrived. PS2 replaced it with `scr_la001` on the same date, where you see Asuka at the school gate yourself, and `scr_es005` shows that moment from Asuka's side. Playing `e013` as well would contradict it, so it goes in the Album as a "PC version" scene with its original voices. *(Final exams, `scr_ea015`, are July 10–12 and were never the conflict.)*
  - **Expand Item & Dress Tables to 113 Items**: Keep all 111 PS2 items (incl. item `85` Dejiko & item `89` Ranpha) and append item `111` (**Nia** costume for Rei) and item `112` (**Yoko** costume for Asuka) into the Gamers stock & dress tables. The DS had put them *in place of* the other two; here all four can be bought, and the scenes about those costumes answer to the new ones too.
  - **Unify Ending Tables (68 Endings)**: Extend `ayanamiEdChoiceTbl2` (40 Rei endings incl. DS `scr_da32`) and `asukaEdChoiceTbl2` (28 Asuka endings incl. DS `scr_ds22`), and update the **Album** to **217 pictures** (78 Rei Events + 40 Rei Endings + 71 Asuka Events + 28 Asuka Endings), each with a title, plus 15 PC extras. The 78th Rei picture (出会い) is in the DS album but not the PS2's.

- **Step C — DS Script Revision (selectable)**:
  - DS rewrote about 900 lines per route compared with PS2. About 650 lines in total look substantially new, across 74 scripts; the rest are wording and spelling changes.
  - Add **Script Version: PS2 / DS** in Options. PS2 is the default because its voices, movies and staging match its text.
  - DS scripts do not use PS2's asset names, and number their opcodes differently, so do not run them directly. Align DS text to PS2 lines by script name and order into `ja-ds.json`, and compile the rewritten scenes separately with an asset map. Fall back to PS2 for anything missing on DS, such as `scr_ea082`.
  - Outside the two Dejiko endings, only 20 new DS voice clips are used by scripts. All other rewritten lines keep the PS2 recording, so the voice will sometimes differ from the DS text.

### 4. Extensible i18n Architecture (Japanese Now, Drop-In Languages Later)
- **Zero hardcoded game text in code or scripts**: Every script print, choice, speaker name, item name/description, shop line, MentalCare Q&A prompt, Talk template, Quiz question/choice, and UI button label is referenced by a stable string ID (`script:index`, `item:id.name`, `ui:cmd.status`, `quiz:id.q`, etc.) via `js/i18n.js`.
- **Japanese (`data/lang/ja.json`) ships complete on day 1**:
  - ~99.7% native directly from PS2 `SLPM_653.34` + `.SCD` + DS `quizdata.bin`/`scr_da32`/`scr_ds22`.
  - PC-only `e085` and `e013` are **transcribed from their original Japanese voices** (`v085*`, `v013*`), not translated from the Russian text, which is loose and jokey. The few unvoiced lines are written to match.
- **Ready for future `en.json`, `ru.json`, or any language**:
  - `data/lang/index.json` lists the languages (`{ id, label, parts, font, complete }`). Adding one needs **zero code changes**: `tools/export_i18n_template.py` makes the files to fill in, checks them and adds the language to the list. A translation may be incomplete; the rest shows in Japanese. Steps for translators are in `i18n/README.md`.
  - The files for Russian start with the PC version's Russian lines (`i18n/ru_pc_seed.json`), so a Russian translation does not redo the shared Rei text.
  - **Dynamic UI text rendering**: Instead of relying on Russian text baked into PC `imgfrm` bitmaps, UI buttons/tabs/labels draw localized strings cleanly over blanked/clean PC-styled button plates (with locale-aware line wrapping in `js/i18n.js`), so both CJK (`ja`) and Latin/Cyrillic (`en`/`ru`) render cleanly at 800×600 without ever redrawing bitmaps.

### 5. Unified 800×600 PC-Look UI + All PS2/DS Gameplay Systems
- **Title Screen**: PC 800×600 aesthetic with `EVA_OP.mp4` attract/intro playback (PS2 or DS opening), **New Game → Heroine Select (Rei / Asuka)**, **Load (18 slots)**, **Album (217 pictures across 4 tabs + an Extras tab with `e013` and the 14 PC endings)**, **Quiz!? Evangelion**, **Options**, and a **Language Selector** (populated dynamically from `data/lang/index.json`).
- **Room & Calendar**:
  - **Rei Room**: Native 800×600 `mainbg` + 14 `rm1*` layers + PS2 redecoration support.
  - **Asuka Room**: Upscaled PS2 `A_RM_OBJ` + Asuka calendar starting **June 10**, integrated seamlessly into the PC 800×600 command sidebar & calendar frame.
- **Status Screen**: PC 800×600 `frmstats` bar display extended with PS2's **triangle status indicator** (`CEvStatusTri`) and live **500 / 999 stat cap** scaling.
- **Town & 8 Shops**: PC-styled 800×600 town map & item board extended to all **8 Tokyo-3 shops** (Tokyu Hands, Gamers, Matsumoto Kiyoshi, TSUTAYA, Animate [3 tiers], Sufia Ballet, Bigapple's Diner, Comic Market) + **Park** & **Movie Theater** outing triggers (`scr_ta_*` / `scr_ts_*`).
- **MentalCare + WordDic + Dynamic Talk** (Rei's route only, as in both games): the PS2's 49 topics (93 spellings) and the DS's 50 new ones + Q&A word-teaching conversation trees + mood-aware Sunday `Talk` referencing taught words, driven by **native physical keyboard input** (works in `ja`, `ru`, and `en`!).
- **Angel Battles**: 800×600 tactical map (`btmap`/`B_MP01–25`), EVA-00 / EVA-01 / **EVA-02** HUD & cut-in scripts (`BATTLE.SCD`), plus seamless **59-clip MP4 battle anime movie playback** (`BM0301`–`BM2206`) rendered directly over the 800×600 stage (toggleable in Options). An optional **DS battle view** shows the DS cut-ins and radar map instead; build this last.
- ***Quiz!? Evangelion***: Full DS quiz mode: 63 rounds of 10 questions in 7 categories, 84 levels against the clock, eight characters as team-mates with their own knowledge, daily routine and 396 lines, SD character reactions, and in-game gold rewards. Eight rounds (3, 10, 18, 19, 38, 39, 47, 56) are "put these in order" questions and need their own controls.
- **Options Menu**:
  - Language (dynamic from `data/lang/index.json`, starting with `日本語` and ready for `EN`/`RU`)
  - Protagonist Voice — Rei route only (`ON` / `OFF`)
  - Endings & Shop Voices (`PS2` / `PC`)
  - Script Version (`PS2` / `DS`)
  - Opening Movie (`PS2` / `DS`)
  - Battle View (`PS2 Movies` / `DS`)
  - Battle Anime Movies (`ON` / `OFF`)
  - Stat Cap (`500 Balanced` / `999 Classic PC`)
  - Ending Theme (`Route Default` / `Classic` / `Soul's Refrain`)
  - Audio Output (`Stereo` / `Mono`) + BGM / SE / Voice volume sliders
  - Save Data JSON Export / Import (`18 slots` + `Album` + `WordDic` + `Options` + `Quiz High Scores`)

---

## Phased Execution Roadmap

### Phase 0 — Prove the Unknowns with a Playable Slice
**Status (December 21, 2026): done.** Neither `.ACS` nor the script engine was harder than expected, so the later phases keep their order. The additions they need are marked "from Phase 0" below.

Build one small, complete piece before extracting everything:
1. Decode the opcodes used by the slice, plus one of each art format: `.TEX`, `.ACS`, and a DS `.bin` image.
2. Make these playable in the browser at 800×600 with sound: **July 3 in Rei's route** (`scr_la001`), **July 3 in Asuka's route** (`scr_es005`), and **one battle** (`scr_ea012`, including its movies).

All three scenes had to play correctly before moving on, and they do. The upload that used to be step 3 is now in Phase 5, because nothing before then depends on it.

The page with the three scenes is gone; Phase 4 replaced it with the whole game.

**Guesses to check against a recording of the PS2 game:** the standing girl's horizontal position, text size and line height, how fast the battle status panels slide in, how fast the screen shakes, and whether movies need the same brightening as the art.

### Phase 1 — Reverse-Engineer the Formats & Extract All Media
**Status (December 21, 2026): done.** `dist/assets` holds the full merged set: **13,322 files, 361 MB**, the largest 12.7 MB, listed in `assets/manifest.json`. That is under Cloudflare's limits.

| Tool | What it does |
|---|---|
| `extract_ps2.py`, `extract_pc.py`, `extract_nds.py` | Convert each version's art, sound and movies into `work/cache`, listed in `work/assets/*.json` |
| `match_art.py`, `match_ds.py` | Find which PC and DS files are the same as a PS2 file (`notes/art_map.json`, `notes/ds_map.json`) |
| `build_assets.py` | Merges everything into `dist/assets` and writes the manifest |
| `check_assets.py` | Opens every file and compares sound lengths with the disc |
| `decode_scd.py` | Reads all PS2 and DS scripts |
| `sdat.py`, `sseq.py` | Read the quiz's sound archive and play its tunes, which are stored as notes |

To rebuild: run the three extractors, then `clean_plates.py`, `film_stills.py`, `english_art.py`, `front_pictures.py`, `build_assets.py`, `build_web.py` and `check_assets.py`.

**Asset names:** PS2 names are the base (`h002`, `fa001`, `as_001`, `voice2006`, `se5`, `bgm3`). A sharper PC picture replaces the PS2 one under the same name. Content that only one version has starts with `pc_` or `ds_`. `size` is in PS2 units (640×448); a picture without it fills the screen. In a strip, `scale` is the number of picture pixels per unit.

**Choices for later phases** (from Phase 1):
- **Rei's standing art:** PS2 redrew it, so the PC drawings (full length and sharper) are a different look. They are kept as `pc_g*`. An Options switch could offer them.
- **Asuka full length:** only the DS shows her feet (`ds_body000`–`159`), at a lower resolution than PS2. PS2 art stays the default.
- **Not converted, on purpose:** DS menus, rooms, shops and town, because PC and PS2 have sharper ones, and the DS button labels, because the engine draws that text itself.

### Phase 2 — Unified Script Compiler & Protagonist Voice Restoration
**Status (December 21, 2026): done.** `data/` holds every script, table and Japanese line. `check_data.py` decodes the discs again and finds all 117,581 PS2 instructions in place, except for the deliberate repairs listed in `REPAIRS`.

| Tool | What it does |
|---|---|
| `compile_master.py` | Writes `data/scripts_*.json`, all tables and `data/lang/ja.json`, `ja-quiz.json` |
| `export_tables.py` | Reads the tables of the PS2 and DS programs; `compile_master.py` runs it |
| `pc_scenes.py`, `pc_endings.py` | The PC-only scenes, transcribed from their voices |
| `ds_scenes.py` | Puts the DS-only passages and word topics into the PS2 scenes |
| `align_protag_voices.py` | Matches the PC recordings to the PS2 lines (`notes/pc_voices.json`) |
| `align_ds_text.py` | Writes the DS wording to `data/lang/ja-ds.json` |
| `check_data.py` | Checks everything in `data/`; `-v` lists the differences from the discs |

To rebuild: `compile_master.py`, `align_ds_text.py`, `check_data.py`.

**What is in `data/`:**
- **Protagonist voices:** 1,756 of the 2,021 lines in Rei's route have one. 265 were never recorded.
- **DS script:** 1,197 lines worded differently, and 497 extra lines in 225 passages, mostly in the battles. They show only when the DS script is chosen.
- **Tables:** `items` (113), `rules` (starting stats, moods, outfits, shops, event dates, room), `endings`, `album`, `mentalcare`, `talk`, `quiz`.
- **DS voices:** all 85 new ones have a place: scenes and word topics, the quiz host and team-mates, and eleven re-recorded lines (`ds_voices` in `rules.json`) for the DS script.
- **Event dates:** each game draws them from the `days` in `rules.json` and saves them. 17 events move. An 18th (group 1 event 1) has a rule too, but it always gives May 27.
- **PC scenes the first plan missed:** `e076` (Rei wishes for something in a shop window) and a school scene when she is injured.

**Repaired slips of the PS2 game** (it holds these lines but never plays them): Asuka's hospital visits after an injury, her reactions at the sea, one of her idle thoughts, the colder replies to a bad school report for both girls, and the night visit to Rei after the 14th angel.

**For the engine in Phase 4:**
- Five instructions of our own: `0xa0` she picks something she wants, `0xa1` show the item, `0xa2` is there money for it, `0xa3` keep a value in a flag, `0xa4` skip a DS-only passage. Flags 400–404 are ours; the PS2 stops at 310.
- The word entry screen gets a "suggest a word" choice, which is how the DS plays it. Register 19 says what happened: 0 leave, 1 typed, 2 a suggested topic, 3 a word she does not know.
- The protagonist voice switch uses the list `player_voices` in `rules.json` (1,746 recordings). It cannot look for the name in front of a line, because a translation may write that differently.
- Text placeholders: `{surname}`, `{firstname}`, `{gold}`, `{price}`, `{item}`, `{outfit}`, `{word0-7}`, `{number0-3}`, `{said}`, `{topic1-6}`.
- DS and PC album pictures have no ready-made thumbnail; shrink the picture.
- The four beds of Rei's furnished room (blue, red, green, white), the plant and the wall picture are in the picture strip `r_rm_obj`.
- The rules for the quiz, the conversations, moods and dates are written down in `notes/game_rules.md`.

**Our own wording, to review:** seven album titles and the 15 titles of the extras, and the PC lines that have no recording (`python3 tools/pc_endings.py` counts them per ending).

### Phase 3 — i18n Pipeline & Complete Japanese String Table (`ja.json`)
**Status (December 21, 2026): done.** The slice takes every word from `data/lang/`, in Japanese or English. In a trial copy, Russian was added with the tools alone and played in all three scenes without a change to the code.

| File | What it does |
|---|---|
| `web/js/i18n.js` | Languages, texts by id with Japanese as the fallback, `{places}`, pages, line breaks |
| `ui_text.py` | Writes `data/lang/ja-ui.json`: 560 interface texts and where each comes from, 264 of them for the flowchart |
| `export_i18n_template.py` | Makes the files for a translator, and installs the result |
| `pc_russian.py` | Matches the PC version's Russian lines to this game's (`i18n/ru_pc_seed.json`) |
| `validate_i18n.py` | Checks every language, and that no words hide in the code or the data |
| `check_i18n.mjs` | Tests `i18n.js`, also with a made-up language |

To check: `python3 tools/validate_i18n.py`, `node tools/check_i18n.mjs`, `node tools/check_page.mjs chrome en`.

**What to know:**
- **Interface wording:** 30 texts are printed by the PS2 and DS programs and 130 are painted in their pictures. The menu names are English in the Japanese originals too, so they stay English. 57 are ours, for things no version had (language, PC/PS2/DS switches, saving in a browser). 13 belong to the test page.
- **Line breaks** follow the PS2's own rule: 16,123 of 16,163 Japanese lines break in the same place. The other 40 are oddities of the original, such as a run of ！ split over two rows. Words in other scripts stay whole.
- **Long translations** shrink to fit the window, down to 60 %. Longer ones can have several pages, as seven lines of the DS script do.
- **Russian:** 6,426 lines matched, 6,283 of the 8,235 in Rei's scripts. They are a draft with typing errors, and are not in the game.
- **English** covers the menus, both stories, the DS lines, the word conversations and the quiz: all 239 menu texts and all 23,191 story, DS and quiz texts (100% translated, none left in Japanese). The wording follows `notes/english_style.md`.
- **A sentence and its pieces** (the word conversations) always come from one language. In a translation, a word that opens a sentence gets a capital letter.

**Our own wording, to review:** the 136 Japanese texts in `OURS` in `ui_text.py`, the scene titles and hints in `flowchart.py`, and the English.

### Phase 4 — Master Engine, 800×600 Canvas Renderer & Quiz Mode
**Status (December 21, 2026): done.** The whole game runs in the browser from `dist/`: both routes, every menu, the quiz and the album. To play it, serve `dist/` (`python3 -m http.server 8123 --directory dist`).

| File in `web/js/` | What it does |
|---|---|
| `assets.js`, `sound.js`, `movie.js` | Load files ahead of the script, play music, effects, voices and movies |
| `engine.js`, `state.js`, `mentalcare.js` | Run the scripts, keep her state, lead the word conversations |
| `quiz.js`, `quizscreens.js` | The quiz: its rules, and its screens |
| `ui.js`, `pen.js`, `parts.js`, `screens.js` | Draw the stage, the shared parts and every menu |
| `canvas.js` | Paints a drawn frame only when it differs from the last one |
| `albumscreens.js`, `chartscreen.js`, `musicscreen.js`, `player.js` | The Album menu, from the title or the options: the album, the videos, the flowchart and the music player |
| `controls.js` | Real buttons and fields over the drawn ones, for mouse, touch, keyboard and screen readers |
| `front.js`, `front.css` | The page in front of the game: title screen with Play, About, How to play and Downloads. `front.js` runs before the game's own code, so the page can be read while that still loads (`notes/front_page.md`) |
| `touch.js` | Taps, holds and swipes of a finger, and whether this is a phone. The layout for phones and tablets is at the end of `style.css` |
| `store.js` | 18 saves, album, scenes played, learned words, options and quiz records in the browser, and the export file |

| Tool | What it does |
|---|---|
| `build_web.py` | Copies page, engine and data into `dist/`, and puts the file names of pictures into `index.html`, where they are written `picture:NAME`. Run it after every change in `web/` or `data/` |
| `clean_plates.py` | Makes the button and title plates without painted words |
| `english_art.py`, `lettering.py` | Paint the pictures and films that have Japanese words in them once more with English ones, as `<id>.en`. The game takes these when it is played in English. Finished pictures in `english_pictures/` are used first; its `README.md` lists what is left for an image generator |
| `flowchart.py` | Has the scenes of both stories in their order with their days, branches and titles, and writes `data/flowchart.json`. Run `ui_text.py` after it when a title changes |
| `film_stills.py` | One picture of each film for the videos page |
| `front_pictures.py` | The four pictures of the running game on the front page, in both languages. It takes them from `work/screens/`, so run `check_page.mjs` in both languages at 800x600 with `room asuka quiz` first |
| `album_scenes.mjs` | Works out what each album scene needs to be replayed (`data/replays.json`) |
| `campaign.mjs` | Plays the game without a browser by pressing its buttons: whole campaigns, `endings`, `album`, `flowchart`, `scripts`, `quiz` |
| `check_page.mjs` | Opens the built game in Chrome or WebKit, goes through every menu and saves a picture of each in `work/screens/`. Its walks `touch` and `upright` play on a phone with a finger, and the word `phone` puts all the others on a touch screen too |

**Checked** (details in `notes/phase4_checks.md`): 48 full campaigns, all 79 ending rules, all 232 album scenes, every script in both versions, and 15 walks through the page in Chrome and WebKit, in Japanese and English, at desktop and phone sizes. No failures are left.

**What to know:**
- **Album menu:** its films can be watched from the start, an ending only once it was played in the story, and the flowchart opens a scene once it was played, or every scene with "Show All". Nothing watched there counts as found or played. The game names none of its tunes but the two songs, so the names in the music player are ours, after where each one plays.
- **Endings** can be followed by an epilogue about the two, as on the PS2. In the finale her favourite person is asked for first, so four endings come before the ordinary rules.
- **Our repair of the original:** in `scr_ea083` Rei asks one of five questions. Once all five were asked, the PS2 searched for a new one for ever and hung. `check_data.py` lists it with the other repairs.
- **DS battle view:** `data/battle.json` says which cut-in and radar film belong to each step. Its pictures are the DS's own and look coarse at 800×600.
- **Leaving a quiz round** counts as failed: the time saved from the level before is lost, as when time runs out.
- **On phones** Play fills the screen and turns it to landscape. An iPhone offers a page neither, so while it is held upright the game itself is drawn turned. If an Android phone leaves full screen by itself, the next touch brings it back, unless the player turned it off in Options.
  - **Finger:** a tap goes on, also in the black beside the picture. A hold skips text in the story and goes back in a menu, but not on a button, which it only presses slowly. A swipe down opens the pause menu or the System menu, and left or right turns pages.
  - **Beside the picture** are two buttons of the page, Menu or Back and Skip. A tablet makes the picture a little smaller for them, or shows them below it.
  - **Two taps:** what a mouse shows by pointing (scenes of the flowchart, members for the quiz) shows with the first tap, and the second one chooses.
  - **Small buttons:** questions, choices and the System menu are larger on a touch screen, about 44 pixels. Many others are the size of the original, 20 to 32 pixels high, and a tap up to 22 pixels beside a button counts.
- **No use found** for the DS sounds `ds_quiz_se0` to `se22` and the recordings `ds_quiz_voiceNN` and `exvoiceNN`. They are in `dist/assets`, but nothing plays them.

### Phase 5 — Automated Verification, Live Browser Walkthrough & Cloudflare Pages Check
**Status (December 21, 2026): done on this computer. Cloudflare waits until you bring it up.** What was found, fixed and measured is in `notes/phase5_checks.md`.

| Tool | What it does |
|---|---|
| `check_dist.py` | Checks `dist/` against Cloudflare's limits: sizes, number of files, references, names, `_headers`, what `index.html` asks for early |
| `check_facts.mjs` | Tests 19 single facts of this plan |
| `check_canvas.mjs` | Tests that a frame is painted when it changed, and only then |
| `check_assets.mjs`, `check_network.mjs` | Test loading: retries, lost files, a slow line, a line that goes away |
| `check_movies.mjs` | Plays every movie in Chrome or WebKit |
| `photo_battles.mjs` | Takes pictures of every battle in both views |
| `browser.mjs` | Starts the browser for the other checks |

**What to know:**
- **DS maps** follow the PS2's map object, and their pictures come from the table in the DS program.
- **Levels:** PC voices play up to 6 dB louder, to match the PS2's (`gain` in the file list).
- **Settings** have five sub-menus. Volume and full screen moved there, and the strip under the game is gone.
- **One browser check at a time**, or they run out of time.

**When you want it online:** create a **new** Pages project, because `asuka` (`ayanami.date`) and `evasecret` (`secret.ayanami.date`) already hold other sites, and on December 21, 2026 neither asked for a login. Create it empty, turn on the Cloudflare Access login for both addresses, and upload only once the login works on both.

### Phase 6 — Windows, Mac and Android Apps
**Status (December 22, 2026): built and checked on this computer, not released.** How to build, release and update them is in `notes/apps.md`.

- **`desktop/`** packs `dist/` with Electron into a Windows installer (495 MB) and a Mac app (504 MB), **`android/`** into an Android app (394 MB). All play without a connection.
- **Updates** work as in the other three games: Windows installs a newer version by itself, Mac and Android say that there is one and download it.
- **`waifwu/Rei` is public** since December 22, 2026, as you decided: the updaters ask it without signing in. Until its first release they and the links in Downloads find nothing.
- **The Android key** (`android/release.keystore` and `android/keystore.properties`) is only on this computer. Keep a copy of both somewhere else.

---

## Checked Facts
Confirmed directly from the discs and compiled scripts:

- **Counts**: 68 endings (40 Rei, 28 Asuka), 63 movies, 7,486 PS2 voices (5.6 hours), 18 PS2 BGM, 161 PS2 SE, 1,763 voiced PC protagonist lines, 630 quiz questions.
- **PS2 script lines**: opcode `0x1c` is followed by the voice's index in `ALL_VOICE.AFS` (the line order of `notes/ps2_afs_voice.txt`, counting from 0). Opcode `0x0a` is followed by the text length and Shift-JIS text.
- **PS2 event dates**: `g_AyanamiEventDateTbl` (`0x217940`) and `g_AsukaEventDateTbl` (`0x217a20`) hold 4-byte entries: group, event number, month, day.
- **PS2 disc layout**: file sectors in `notes/ps2_cvm_files.txt` count from 3 sectors after the start of `DATA.BIN`.
- **DS battle images**: 12-byte header, LZ10-compressed 8-bit tiles in 64×64 blocks, then a 64-colour palette starting at index 96. They are stored rotated 90°.
- **DS opening**: two files, one per screen. `ffmpeg` decodes them, but the colours must be converted by hand (YCgCo). The song is the same recording as the PS2 opening's, in step with it.
- **DS screens**: the DS is held like a book, so pictures are 384×256: the top screen is the left page and the bottom screen the right.
- **DS scripts**: the same engine, but with **its own opcode numbers**, and art is given by number instead of name. The layouts were read from the DS program, and all 520 scripts and 7,250 jumps decode.
- **DS voices**: 6,774 of 6,859 are the same recordings as on PS2, checked by comparing the sound of every pair. 85 are new. The PS2 disc already holds Rei's and Asuka's lines for the two Dejiko endings, unused; only Dejiko's lines are new.
- **DS battle clips**: 224 cut-ins and 156 radar clips, played at 10 frames a second. The clip tables are at `0x113f18` and `0x1142f4` in the DS program.
- **DS file order**: standing drawings, portraits, items and pictures keep the PS2's order, so each pairs with one PS2 file. The full list is `notes/ds_map.json`.
- **PC and PS2 art**: 627 PC pictures are also on PS2, and 568 of those are sharper on PC. 683 are only on PC. PS2 **redrew all of Rei's standing art (89) and portraits (68)** and 30 Asuka portraits, so those are different drawings, not better copies. 14 PC endings have pictures the PS2 replaced.
- **PS2 battle archive**: `BATTLE.SCD` is the developers' own test menu for the battles, left on the disc.
- **Quiz levels and team-mates**: read from the DS program (levels `0x2117a0c`, team-mates `0x21176ac`).
- **PS2 scripts**: all 745 decode to the last byte. All 9,073 jumps land on an instruction, and there are 20,844 text lines.
- **Images**: all 1,370 `.TEX` files and all 971 `.ACS` sprite pieces decode, as do 1,235 DS images from six archives.
- **Calendar**: the story year is **2023** (July 3 is a Monday).
- **Sound**: one music, one effect and one voice at a time, and a new sound replaces the old one. The Options screen has three volume levels per channel. The game starts with the middle one (music -10 dB, voices and effects -6 dB), because full volume distorts when sounds overlap.
- **Battle HP bar**: drawn as HP divided by 150. Its picture is stored fully transparent and needs its own handling.
- **Tools**: REA cannot decompile the PS2 executable (it does not support this MIPS variant). `work/dis.sh START STOP` prints the disassembly instead.

## Not Yet Confirmed
- Anything by ear: that sounds play is checked, but nobody has listened to the music, voices and effects in the finished game
- A real phone: the checks used Chrome with real touch events and WebKit, Safari's engine, both as phones. The Android app was also tried in an emulator, with its on-screen keyboard. The turn to landscape of a real Android phone is not part of that
- The Windows installer: nobody has run it yet (`notes/apps.md`)
- The transcriptions of the PC-only voices were made with a speech recogniser and corrected against the Russian text. Nobody has listened to them yet
- The classical music quiz category: the DS program names it, but the cartridge has no questions for it

## Next Step
Run the installer on a Windows computer, then make the first release of the apps (`notes/apps.md`). Listen to the game and play it on a phone. The upload waits for you: it needs a new Pages project and a login that works on both addresses first.
