# Ayanami Raising Project — Faithful Browser Port (`rei02.exe`)

Open **Ayanami Raising Project.html** directly in any modern desktop browser. It is a standalone offline port of the supplied `arik.exe` (2009 Russian localization of GAINAX's 2001 PC game *Neon Genesis Evangelion: Ayanami Raising Project*) with all original graphics, audio, scripts, and 800×600 UI faithfully recreated. No server or installation is required.

## Controls (Matching `rei02.exe`)

| Control | Action |
| --- | --- |
| Left-click, Space, Enter | Advance dialogue / confirm selection |
| Right-click | Fast-forward dialogue, skip `wait` pauses, cancel / back in menus, erase 1 day in Schedule |
| Mouse wheel | Scroll standing Rei up / down (`±64px`) |
| Middle-click | Reset standing Rei scroll position |
| Arrow keys / PgUp / PgDn / `1`–`9` | Navigate Title, Command, and Choice menus |
| `Esc` | Skip intro sections (`on.skip`) or act as cancel / fast-forward |
| Top 20 px hover bar (`frmbar1`/`frmbar2`) | Toggle fullscreen (left) or return to title (right) |
| `Alt+Enter` or `F3` | Toggle fullscreen |
| `M` | Mute / unmute audio |
| `Ctrl+S` / `Ctrl+O` (or `Cmd+S` / `Cmd+O`) | Export / import all 18 save slots, Album unlocks, and `db01` word database as JSON |

Saves use the original 18-slot Save/Load screen (`Система` → `Сохранить` / `Загрузить` on Sunday, or `ЗАГРУЗИТЬ` on the Title screen) and persist in `localStorage`.

## Rebuilding

This source directory contains the scenario compiler, 33.3 FPS engine, 800×600 Canvas compositor, unmodified compiled scripts (`game.json`), and test suite.

To rebuild the HTML after editing `src/` or `game.json` (reusing the 1,433 images and 4,890 MP3s already embedded in `Ayanami Raising Project.html`):

```sh
python3 rebuild.py "../Ayanami Raising Project.html" "Ayanami-rebuilt.html"
node test.cjs 20
```

- **compile_game.py**: Compiles all 163 unmodified scenario scripts directly from `exec.idx` / `exec.lb5`, preserving `rei02.exe`'s exact indentation block rules (`0x430490`–`0x430730`), local `.var` scoping, quote tokenization, and `heart1` glyph codes.
- **build_full.py**: Assembles a standalone HTML from decoded WebP images and MP3 recordings.
- **src/engine.js**: Implements the 30 ms/frame (33.33 FPS) scenario VM, all 94 built-in globals, calendar/holiday/vacation rules, exact 26×7 `(dress, jotai)` sprite lookup table (`g001`–`g089`), item↔dress tables, `db01` word database, and all 19 UI/battle/event state machines.
- **src/ui.js**: Implements the 28-layer Z-order 800×600 HTML5 Canvas compositor with inverted grayscale alpha masks (`*m.bmp`), lossless `#00FF00` colorkey, 9-slice frames (`frmslct`, `frmslcc1`, `frmstats`, `frmstabr`), additive/lighten/darken-lerp blend modes, all sprite-sheet slicers, and 4-channel audio (`voice`, `se`, `music`, `se2`).
- **test.cjs**: Verifies boot, Title, `on.skip`, `keyin`, Status, 18-slot Save/Load, Town/Shop, Wardrobe, Album unlocks, and repeated full 1-year campaigns through unmodified `sched01`, `smain00`–`02`, Angel battles, endings, and `staff`.

## Fidelity Summary

- **Images**: All **1,433 / 1,433** original bitmaps restored from `event.lb5` (469), `face.lb5` (221), `girl.lb5` (178), and `imgfrm.lb5` (565) using the exact `0x88888888` 8×8 block decoder (`rei02.exe` `0x441cf0` / `0x441d90` / `0x4420b0`). All 565 UI graphics and all `*m` alpha masks are encoded with lossless WebP to preserve bit-exact `#00FF00` colorkeys and edges.
- **Audio**: All **4,890 / 4,890** recordings embedded (4,743 `VOICE/*.MPI`, 11 `MUSIC/*.wav`, 136 `SE/*.wav`). Note that 23 voice IDs referenced by original scripts do not exist in the `arik.exe` installer itself.
- **Scripts**: All **163 / 163** scenario scripts compiled unmodified from `exec.lb5`, including `start01`, `sched01`, `sunday1`, `e009`, `e033`, and all 30 endings.

Original game and assets © GAINAX and their respective rights holders.
