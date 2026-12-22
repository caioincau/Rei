# Phase 5 checks (December 21, 2026)

Everything here was done on this computer. Nothing was uploaded, and nothing was changed at Cloudflare.

## Tools
| Command | What it checks |
|---|---|
| `python3 tools/check_dist.py` | `dist/` as a web host would get it: sizes, number of files, every file asked for and there, names that match their content, `_headers`, nothing private inside |
| `node tools/check_facts.mjs` | 14 single facts of the plan: dates, exams, endings, costumes, shops, saves, album, caps |
| `node tools/check_canvas.mjs` | The drawing: a frame like the one before is not painted, any other one is |
| `node tools/check_assets.mjs` | The loader of the page, with made-up files: order, retries, lost files, what stays in memory |
| `node tools/check_network.mjs` | The start of the game in Chrome on a slow line, one that loses files, and one that goes away |
| `node tools/check_movies.mjs chrome` (or `webkit`) | Every movie, sound after a tap, a battle movie in both views, a film of the DS's map |
| `node tools/photo_battles.mjs` | Every battle in both views, as pictures in `work/battles/` |
| `tools/browser.mjs` | Starts the browser for the others. `GAME=address` checks another server than http://localhost:8123 |

Run one browser check at a time. Several at once slow the computer so much that they run out of time.

## Found and fixed
**Loading**
- A file fetched ahead of time could fail just when the game began to wait for it. Nobody asked for it again: "Loading" stayed for ever.
- A file missing on the server stopped the game for good. Now it looks at a fresh file list, in case the game was updated meanwhile, and otherwise goes on without the file.
- The opening is 12.7 MB and could only be skipped once all of it had arrived. Now a press skips it at once.
- The page was empty until all its data had come. It says "Loading" now, and tells the player when its own code does not load.
- Cloudflare Pages answers a missing file with the start page unless there is a `404.html`. There is one now.

**Battles**
- The battle maps appeared at once instead of fading in.
- A text could stand without its box after a long battle: the frames had been dropped from memory. What every scene needs now stays.
- DS view: map numbers above 3 showed the wrong map, a change of map (instruction `78`) was lost, and the "BLUE" and "LOST" signs ran over the edge. The maps now come from the DS program's own table.
- DS view: the 13th Angel's fight lacked the two films at its end, one for each outcome.

**Sound**
- PC recordings are about 6 dB quieter than the PS2's for the same line, and the player's own voice comes from the PC, so it was quiet in every scene. They now play up to 6 dB louder, less where a shout would clip. The files are unchanged; the level stands in the file list (`gain`).

**The original**
- Asuka's 10th Angel (`scr_es033`): Eva-00's defence was given to Eva-01 and showed 0. The DS has it right, and so do we now. `check_data.py` lists it with the other repairs.

## The final page
The strip with volume and full screen under the game is gone. Both are in the settings, which have five sub-menus: sound, language and screen, game version, battles, saved games.

| Check on it | Result |
|---|---|
| `check_page.mjs`: Chrome and WebKit, Japanese and English, 800×656, 844×390 and 375×667 | 64 of 64 walks |
| `check_network.mjs`, `check_assets.mjs`, `check_facts.mjs` | 6, 10 and 14 tests, no failures |
| `campaign.mjs`: 40 campaigns, endings, album, scripts, quiz | no failures |
| `check_assets.py`, `check_data.py`, `check_dist.py`, `validate_i18n.py`, `check_i18n.mjs` | 0 problems |

Run just before the new settings and the loading line, and not again since: `photo_battles.mjs` (302 runs, no faults) and `check_movies.mjs` (181 of 181 movies in Chrome and in WebKit). The code that plays battles and movies has not changed after them.

## Measured
- **Sound:** 10,086 files. Median loudness of the voices: PS2 -17.4 dB, DS -17.6 dB, PC -24.2 dB before the change. The sounds of `bm0604` and `bm0711` are silent, as on the PS2 disc.
- **Start on a line of 1.6 Mbit/s:** see the next section.
- **Line lost:** the player is told after 11 s, and "Try again" goes on from the same place.

## Faster (December 22, 2026)
Three things changed after a look at where the time goes:
- **Music:** the story no longer waits for a song. It begins as soon as its file is here. Only the staff roll waits, because its pages keep time with the song.
- **Words:** the page shows the start button once the interface is here. The words of the story follow behind it, and the title menu waits for them where they are needed. A language marked `complete` in `data/lang/index.json` comes without the Japanese beside it. `export_i18n_template.py --install` sets the mark and `validate_i18n.py` checks it.
- **Drawing:** `canvas.js` paints a frame only when it differs from the last one.

Measured in Chrome with the English game, text compressed as Cloudflare sends it:

| | Before | After |
|---|---|---|
| 1.6 Mbit/s: start button | 7.8 s | 4.1 s |
| 1.6 Mbit/s: from opening the page to the first line of a new game | 26.7 s | 8.6 s |
| 1.6 Mbit/s: wait at the start of the first scene | 9.9 s | 0.4 s |
| Title menu, nothing moving: processor, all of Chrome (100 % is one core) | 27 % | 12 % |
| Flowchart, nothing moving | 41 % | 18 % |

Three more on the same day:
- **Early requests:** `index.html` names the code and data the page starts with, so a browser asks for all of it at once. `check_dist.py` compares the list with the code. The `<link>`s of the data have no `crossorigin`, and `json()` in `assets.js` asks with `no-cors`: in WebKit any other pair loads the files twice. Cloudflare Pages also turns such plain `<link>`s into Early Hints.
- **Story behind the page:** the scripts of the story come after the start button, like its words. The title menu waits for both where they are needed.
- **First scene:** while the title menu is open, the files of both girls' first scenes come at low priority, about 2 MB.

Measured over HTTP/2 with compressed text and with touch support in, before and after these three. The start is timed inside the page. The start times in the table above come from Playwright, which looks only now and then, so they can be up to half a second too long:

| | Before | After |
|---|---|---|
| 1.6 Mbit/s: start button, first visit | 3.9 s | 2.1 s |
| 1.6 Mbit/s: start button, later visits | 1.4 s | 0.7 s |
| 10 Mbit/s, slow processor: start button, first visit | 0.8 s | 0.4 s |
| 10 Mbit/s, slow processor: start button, later visits | 0.5 s | 0.3 s |
| 1.6 Mbit/s: first line of a new game after 5 s on the title menu | 0.43 s | 0.06 s |
| 1.6 Mbit/s: "Loading" shows | 0.8 s | 1.3 s |

**Cache rules** (`web/_headers`): pictures, sound and films a year, the icon a day. The page, code and data have no rule, so the browser checks them each visit, as in the other Eva games. Read back from Cloudflare's local server (`wrangler pages dev`): all 7 rules are valid.

## Touch on phones (2026-12-22)
`check_page.mjs` has two walks that play with a finger: `touch` on a phone on its side (844×390) and `upright` (390×844). In Chrome every touch is a real one from the browser. In WebKit the taps are real, and holds and swipes are told to the page. They check:
- Start fills the screen, and where the screen does not turn, the game lies on its side
- no element is coloured by a tap
- a button lights up under the finger, does nothing when the finger leaves it, and is pressed by a slow tap too
- a slider follows the finger over its whole length
- tap, hold, swipes, the two buttons beside the picture, and the first and second tap on a scene
- the keyboard waits for a tap on the name field, and the field then lies in the upper half

With the word `phone` the other 21 walks run on a touch screen as well. They passed in Chrome (English, 844×390) and WebKit (Japanese, 667×375; English, 844×390), and with a mouse in Chrome (Japanese, 800×600). Looked at besides: a notch (47 pixels at the side) and a 640×360 phone.

On the same build, touch and the faster start together: `check_network.mjs` 8 of 8, `check_movies.mjs` 187 of 187 movies in Chrome and in WebKit, with the opening's sound after a tap on Start, and `photo_battles.mjs` 302 runs without a fault. All three now really wait for the story before they jump into a scene. Before, Playwright took the promise of an `async` test for a yes.

## Not checked
- By ear: levels are measured, but nobody has listened
- A real phone: its keyboard, and the turn to landscape on Android, which a browser on a computer refuses. WebKit, the engine of Safari on an iPhone, passes
- The login and the real addresses, because Cloudflare waits
