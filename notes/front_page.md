# The front page

December 22, 2026. The page in front of the game: `web/index.html` (`#start`), `web/front.css`, `web/js/front.js`. Its words are the `ui:front.…` texts of `tools/ui_text.py` and `i18n/en/en-ui.json`, so it is there in both languages.

**Design read:** the front page of an unofficial edition of a raising game, for people who know Evangelion and people who do not, in the game's own PC interface. ENERGY 2, RHYTHM 2, MOTION 1.

## What is on it

- **Title screen:** the game's title picture behind the whole page, the logo with "Master Edition" as one more row, Play, the links to the three sections, and the language. The open list of languages is made of the same plates (`appearance: base-select`: Chrome, Edge, Safari 27 and the apps). Firefox opens the system's own list. The first visit is in Japanese when the device is, else in English; a choice in the list is kept. The page asks browsers not to translate it, or Chrome offers to on every visit.
- **About:** what the game is; what comes from the PC (2001), PS2 (2003) and DS (2008) versions, each with a picture of the running game; the totals; how it was built; what is new.
- **How to play:** the seven buttons of her room on the game's command bar, the week, Angels, the ending, money, saving, and a table of the controls for mouse, keyboard and touch.
- **Downloads:** Windows, Mac and Android, each a link to the newest release's file, with what it needs and how to get past the warning about the missing signature (`notes/apps.md`). The sizes are in the texts `front.windows.about`, `front.mac.about` and `front.android.about`.
- A bar with the three links and Play stays at the top while reading.

## How it works

- `front.js` runs first and needs only the words, so the page can be read while the game loads. It then fetches `main.js`, which turns the Play buttons on. If the game does not come, the page stays, a message says so, and the Play buttons go.
- The pictures further down (`<main data-wait>`) are fetched after that. Before this, Play was ready 0.9 seconds later on a slow line.
- Pictures are written `picture:NAME` in `index.html`, and `build_web.py` puts the real file names in. `data-src` is for pictures that differ by language.
- To take the screenshots again: `check_page.mjs` with `room asuka quiz` at 800x600 in both languages, then `front_pictures.py`, `build_assets.py`, `build_web.py`.

## Reasons

| Decision | Reason |
|---|---|
| Title picture behind everything | It is what the game opens with, and its menus open over it in the same way |
| Black, navy, steel | The game's own windows. Yellow is what can be pressed or a name, as in the game |
| Bronze only for Play and for what the pointer is on | In the game bronze is the chosen button. It makes Play the one thing that stands out |
| Headings in a bold serif, stretched tall, white on black | The title cards of the series, which the game shows before an Angel |
| Body text in a sans | The face of the game's dialogue |
| Years as amber digits | The digits of the game's calendar |
| The three versions as rows, PS2 with the larger picture | They are not equal: the edition is built on the PS2 version |
| Command bar with its real buttons beside their meaning | A player meets exactly this bar on the first Sunday |
| Downloads as slots | The Load screen shows its places for saved games in the same way |
| Always dark | The game is dark, and its pictures are made for black |
| No motion but the jump to a section | There is nothing that motion would explain. It is off with reduced motion |

## Start, before and after

Measured with Chrome over HTTP/2 with compression, the middle of five visits.

| Line | | Words on the screen | Play ready | Second visit |
|---|---|---|---|---|
| 1.6 Mbit/s, 150 ms | before | 2.1 s | 2.1 s | 0.7 s |
| | now | 1.3 s | 2.6 s | 0.7 s |
| 10 Mbit/s, slow processor | before | 0.4 s | 0.4 s | 0.2 s |
| | now | 0.3 s | 0.5 s | 0.3 s |

The half second on the slow line is the title picture and the logo. The game's own title screen shows the same two, and no longer has to fetch them.

## Delivery Gate (antislop, December 22, 2026)

**Hard Gate**

- R-02 PASS: no em dash in the page's text in either language (searched in the built page and in both language files).
- R-03 PASS: nothing wider than the window at 320, 375, 390, 768, 800, 844, 900, 1024, 1280, 1440, 1920 and 2560 pixels. Every link, button and the language box is at least 44 by 44 pixels.
- R-17, R-36, R-38 PASS: every number was counted in the scripts and tables of the game (endings 40 + 28 and 14, items 113, pictures 217, movies 63, voices 7,486, protagonist lines 1,756 of 2,021, questions 630 in 7 categories and 84 levels, 155 instructions). The years 2001, 2003 and 2008 are from Wikipedia's page on the game (May 18, 2001; December 11, 2003; August 28, 2008). No claim about speed or users.
- R-18, R-28 PASS: no testimonials and no FAQ.
- R-23 PASS: no picture was invented. Logo, title picture, buttons, digits and frames are the game's; the screenshots are of the running game. "Windows, Mac, Android" as the three apps is an assumption, and the page says "Coming soon" for each.
- R-24, R-26 PASS: the links lead to the three sections, tested from both menus. The three Play buttons start the game. The missing downloads are text, not buttons.
- R-25 PASS: the text colors were compared with the pixels really behind them, 102 texts each at 1440 and 390 wide. The lowest is 4.77:1 (Play).
- R-27 PASS: loading ("Loading", and a grey Play button until the game is ready), failed (message above the page, Play gone, the rest readable), no JavaScript (message), no downloads yet ("Coming soon").
- R-32 PASS: Tab goes Play, About, How to play, Downloads, language, then the bar. Enter on the fresh page starts the game. White frame and outline on whatever has the focus.
- R-33 PASS: everything is written in the source. `build_web.py` only fills in the names of picture files.
- R-34 PASS: there is one theme and no switch.
- R-35 PASS: click-through below.
- R-37 PASS: the direction is the user's: "in the style of the game".
- R-39 PASS: one `h1`, no skipped level, header, two named `nav`, `main` and footer, `lang` and title follow the language, every picture has an `alt` or is marked as decoration, `cursor: pointer` on every control.
- R-40 PASS: every picture has its size. The title picture is an `<img>` in the HTML with `fetchpriority="high"` and not lazy. No scripts of others. The times above were measured.

**Purpose-Gate:** PASS. The two gradients are the bronze plate and the game's steel frame. The icons are the game's own buttons beside their meaning. The heading face has its reason above. No background pattern, arrows, badges, glass, glow, floating shadows, cards or illustrations. The only motion is the jump to a section.

**Liveliness:** PASS. Dials are declared. The three sections are built differently: rows with pictures, the command bar with a table, a short list. Play is the focal point and bronze the one accent. The motifs are the steel window and the title-card headings.

**Craftsmanship:** PASS. No section is there to fill a template (no testimonials, prices, logo bar or cards), and the page would not fit another game with the logo changed. Corners are square like the game's, "Play" says what happens, and there are no buzzwords. Core colors: navy, steel, yellow. Accent: bronze. The logo brings its own blue and red.

**Click-through** (Chrome, Firefox and WebKit, the last with a finger at 390 by 844):

| What | What happened |
|---|---|
| About, How to play, Downloads, on the title and in the bar | The section comes to the top, below the bar |
| Play on the title, in the bar and in Downloads | The game runs and fills the window; on a phone it turns to landscape |
| Enter on the fresh page | Same as Play |
| Language | Words, logo, pictures and title change, and stay after a reload |
| Address with `#how` | Opens at that section |
| The game stops with a fault | Back to the page, upright, with a message; Play works again |
| Without `engine.js`, without the list of files | Message above the page, no Play button |

**All checks on the final build:** `check_page` 23 of 23 in Chrome in English, Chrome in Japanese at 1280 by 720, and WebKit on a touch screen; `check_network` 8 of 8; `check_facts` 19 of 19; `check_assets.mjs` 11 of 11; `check_canvas`, `check_i18n`, `check_movies` and `campaign.mjs` without a fault; `check_dist.py` and `validate_i18n.py` 0 problems. The walk through the town failed once: `check_page.mjs` pressed the next button before a busy computer had handled the last click. It waits for that now.
