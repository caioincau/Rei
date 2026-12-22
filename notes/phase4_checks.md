# Phase 4 checks (December 21, 2026)

The page around the game is still a **draft without design direction**. Dials: ENERGY 1 / RHYTHM 1 / MOTION 1. The menus copy the PC, PS2 and DS screens.

## Without a browser
| Command | Result |
|---|---|
| `node tools/campaign.mjs 24` | 48 campaigns, both girls, random options and buttons: all reach an ending |
| `node tools/campaign.mjs endings` | 32 of 32 (Rei), 22 of 22 (Asuka) and 25 of 25 (PC rules) endings reached and played to the end |
| `node tools/campaign.mjs album` | all 232 scenes show their picture |
| `node tools/campaign.mjs flowchart` | December 22: all 283 scenes of the flowchart, five times each: every one says something, ends, and does not count as played |
| `node tools/campaign.mjs scripts` | 4 runs of 1,096 plays, every script in both versions: no errors |
| `node tools/campaign.mjs quiz` | 992 levels, cleared and failed: no errors |
| `check_data.py`, `validate_i18n.py`, `check_i18n.mjs` | 0 problems |

## In the browser
`node tools/check_page.mjs` in Chrome and in WebKit, the engine behind Safari. Four full runs without a fault: Chrome Japanese, WebKit English, Chrome English at 844×390, WebKit Japanese at 375×667. It fails on console messages, missing files, texts that do not fit, buttons over each other or off the stage, and buttons the arrow keys cannot reach.

| Walk | What it does |
|---|---|
| `title` | heroine select, options, their switches, the import question, empty load screen |
| `room`, `asuka` | every room command, saving, schedule, status, goods, costumes, talk |
| `days` | an ill day, and days that are already decided |
| `town` | all eight shops, the Comic Market on August 13 with its catalogue |
| `talk` | the word conversation with a typed word |
| `battle`, `ending` | a battle in the PS2 and the DS view, an ending, the staff roll |
| `album`, `movies` | all five tabs, a picture, a replayed scene that comes back to the album, the three movies |
| `videos` | the Album menu from the title and the options; the four pages of videos, an ending, "Play All" and the way back; the album gains no picture |
| `flowchart` | all 21 pages, only played scenes open before "Show All", a scene played and left |
| `music` | the title song goes on in the player, play, pause, the sliders by keyboard, the next tune by itself, and the title song again afterwards |
| `quiz`, `round` | every quiz screen; a round with three members, all verdicts, the prize added to a save, time running out |
| `keys` | arrows, Enter, Space, Esc, Tab and right click, without the mouse |
| `saves` | export, a wrong file refused, everything erased, import, everything back, also after a reload |
| `versions` | the DS's wording, the DS opening and PC voices chosen, with "reduce motion" on |

A trial copy got Russian menus with `export_i18n_template.py` and `build_web.py` alone and passed the same walks, apart from two words too long for their place, which are pressed together.

## Found and fixed
- After the opening, the title jumped back to the opening if nothing had been touched.
- The PC endings never played, because the switch had another name than the engine asked for.
- 87 album scenes ended at once when replayed. They need her state of that day, now in `data/replays.json`.
- Leaving a quiz round said "time up".
- Asuka's full name did not fit beside a solved question.
- Safari's engine downloaded the file list twice, and reported an error when a movie was skipped before it began.
- The patch over the painted word on the Comic Market's board showed as a pale box.
- A phone on its side now gives the game its full height, and a tap just beside a small button counts.

## Not checked
- By ear: that sounds play is checked, not how they sound
- Safari itself and real phones. A slow connection was checked in Phase 5
- The other battles in both views: done in Phase 5 (`phase5_checks.md`)

## Delivery gate
- R-03 **open**: no overflow at any size, but the drawn buttons are 15 to 23 px high on an upright phone and 20 to 32 px on its side, not 44. Beside them a tap counts within 22 px. Bigger ones need menus of their own for phones
- R-02, R-17, R-18, R-28, R-36, R-38 PASS: no em dash in the page or menus, no figures, reviews, FAQ or claims
- R-23 PASS: pictures come from the game discs; `clean_plates.py` only takes painted words off
- R-24, R-26, R-35 PASS: every control does what it says, pressed in the walks above
- R-25 PASS for the menus' own colours: lowest 6.3:1 (red on black). Labels on the PC's bronze highlight are white with a black outline and were not measured
- R-27 PASS: empty saves, empty album places, loading note and download error
- R-32, R-39 PASS: real buttons and fields with names, arrow keys reach every button, "reduce motion" respected. Safari's Tab key needs Option, as on every page
- R-33, R-34, R-37, R-40 PASS: features live in the source, one theme, labelled as a draft, fixed stage size, no scores claimed
- Purpose, liveliness and craftsmanship: as in `phase0_checks.md`; the page kept its look

## Films in Safari (December 22, 2026)
In WebKit the page could freeze when a film began: drawing a video before its first frame has come makes the page wait for that frame. With three pages starting films over and over, some froze for good. `movie.js` now hands a film out for drawing only from its first frame on (`frame`), and lets go of its file two seconds after it was stopped, because WebKit sometimes still asked for it. Since then: no freeze in the same test, and six runs of `movies videos music flowchart ending` at once in WebKit without a fault.
