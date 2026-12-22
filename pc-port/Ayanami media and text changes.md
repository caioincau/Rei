# Ayanami Raising Project — Asset & Fidelity Report

All previously omitted artwork, wardrobe sprites, UI graphics, gallery thumbnails, voice recordings, and script branches from `arik.exe` have been restored into `Ayanami Raising Project.html`, and the browser engine/renderer has been rebuilt directly against `EXEC/rei02.exe`.

## Media Inventory

| Original resource group | Installer files | Embedded | Omitted |
|---|---:|---:|---:|
| Event art and album thumbnails (`event.lb5`) | 469 | 469 | 0 |
| Standing character art and masks (`girl.lb5`) | 178 | 178 | 0 |
| Face portraits (`face.lb5`) | 221 | 221 | 0 |
| Interface and supporting graphics (`imgfrm.lb5`) | 565 | 565 | 0 |
| **Total images** | **1,433** | **1,433** | **0** |
| Voice recordings (`VOICE/*.MPI`) | 4,743 | 4,743 | 0 |
| Music tracks (`MUSIC/*.wav`) | 11 | 11 | 0 |
| Sound effects (`SE/*.wav`) | 136 | 136 | 0 |
| **Total audio** | **4,890** | **4,890** | **0** |

- All 36 previously omitted scene illustrations (`B079`, `D004`, `D014`, `D015`, `D021`, `D023`, `D026`, `E009A/B`, `E016B`, `E026`, `E027B/C/G`, `E033C`, `E058B`, `E063A/B/C`, `E064`, `E065A/B/C`, `E071D/E`, `E096A/B`, `E099B`, `H027`, `H030`, `S005`, `S013`, `S034A/B`, `S045`, `S046`) are restored with zero substitutions.
- All 32 previously omitted standing sprites (`G022`–`G039`, `G046`–`G051`, `G061`–`G062`, `G084`–`G089`) and their 32 masks, plus all 5 previously filtered shop/wardrobe items (`13`, `14`, `72`, `73`, `74`), are restored.
- All 34 gallery thumbnails (`TN001`–`TN033`, including `TN011A`/`TN011B`) and all 381 previously omitted interface bitmaps are restored (encoded with lossless WebP for exact `#00FF00` colorkeys and inverted alpha masks).
- All 120 previously omitted voice recordings are restored. (The 23 voice IDs referenced in scripts that have no file in `arik.exe` itself remain text-only, matching `rei02.exe`.)

## Script & Engine Parity

- **Unmodified scripts**: All 163 scenario scripts from `exec.lb5` are compiled verbatim into `game.json`, restoring the full `E009` apartment branch, full `E033` entry plug rescue branches, `start01` title/load/album flow, `sched01` weekly planning flow (with daily confirmations, holiday/NERV notices, Ritsuko's warnings, Rei's reactions, and `V301001`–`V301008` voices), and `sunday1`'s native `#status1` / `#save01` / `#load01` routines.
- **Exact 800×600 UI & compositor**: Rebuilt on a 30 ms/frame (33.33 FPS) Canvas compositor matching `rei02.exe`'s 28-layer Z-order, pixel coordinates, 14-layer room layout (`rm1*`), 26×7 `(dress, jotai)` sprite table, `clnd01` calendar, `cmd01` sidebar, `frmmes1`/`frmmes2` dialogue windows (normal, crystal additive, battle darken-lerp), 5-slot `frmface*`/`frmfcb*` portraits, 9-slice `frmslct` choices, `frmeve1`/`frmeve2`/`frmevf1`/`event3` channels, `frmstats`/`status02` gauges, `scbase01`/`scbase02` planner, `it2*` City & `it1*` Shop/Goods/Wardrobe boards, `frmkey1` input, 18-slot `frmsave1`/`frmload1`, 33-slot `albm01`, tactical `btmap*` battles (radar, rings, Angel 6/7/13 logic, unit meters, `btem01` hex wipe), `snow`/`fireball` particles, `staffroll`, and `frmbar1`/`frmbar2` top hover bar.
