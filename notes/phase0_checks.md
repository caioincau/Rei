# Phase 0 checks (December 21, 2026)

The page around the game is a **draft without design direction**: there is no design brief yet. Dials: ENERGY 1 / RHYTHM 1 / MOTION 1.

## What was run
Chrome is the installed Google Chrome. WebKit is the engine behind Safari, in a test build. Safari itself and real phones have not been tried.

| Check | Chrome | WebKit |
|---|---|---|
| `scr_la001`, `scr_es005`, `scr_ea012` play to the end with sound, no console messages | PASS | PASS |
| Battle movie plays to its end (4.5 s) | PASS | PASS |
| Loudest sound in the battle (1.0 is the limit) | 0.69 | 0.66 |
| Hiding the tab during the movie pauses picture and sound, then both carry on | PASS | PASS |
| Layout at 320x640, 390x844, 844x390, 768x1024 and 1440x900 | PASS | PASS |
| "Reduce motion" setting stops shaking, flashing and looping frames | PASS | not run |

A check without a browser also played each scene at three press speeds and found no problems. Phase 4 replaced the three-scene page and its check; see `phase4_checks.md`.

## Every control
| Control | Result |
|---|---|
| Three scene buttons (click, Enter) | open the scene, focus moves to Continue |
| Continue (click, Enter, Space) | completes the text, stops the voice, then shows the next line |
| Holding a key down | does not race ahead |
| Esc, Scene list | return to the list and focus the scene that was open; Scene list also cancels a load in progress |
| Volume | changes the level and is remembered after a reload |
| Full screen | enters and leaves, and the label changes |
| Failed download | explains the problem, and choosing the scene again works |

## Delivery gate: Hard Gate
- R-02 PASS: no em dash in the page, engine or tools
- R-03 PASS: no overflow at the five sizes, every control at least 44 px high
- R-17, R-18, R-28, R-36 PASS: no statistics, testimonials, FAQ or claims on the page
- R-23 PASS: all pictures come from the game discs, none were made up
- R-24, R-26 PASS: no menu links, and every control works (table above)
- R-25 PASS: lowest text contrast is 5.7:1 (date on a scene button)
- R-27 PASS: loading bar and download error exist; the list is never empty
- R-32 PASS: keyboard works throughout, with an amber focus outline
- R-33 PASS: styles and features live in the source files, no patch script
- R-34 N/A: one theme only
- R-35 PASS: run in both browsers, results above
- R-37 PASS: labelled as a draft without direction
- R-38 PASS: scene names and dates come from the game scripts
- R-39 PASS: native buttons, labels, alt text, page language and landmarks; reduced motion respected
- R-40 PASS: portraits have fixed sizes, no third-party scripts, no performance score claimed

## Delivery gate: Purpose
- R-01 PASS: the one gradient is the shading of the game's text window and marks what can be pressed
- R-04, R-07, R-08, R-09, R-10, R-12, R-13, R-22 PASS: no icons, patterns, arrows, badges, blur, shadows, glow or illustrations
- R-06 PASS: Japanese system typeface, so the page matches the dialogue
- R-14 PASS: the three scene buttons look alike because they are equal choices
- R-19 PASS: the page itself does not animate, only the game does

## Delivery gate: Liveliness
- Dials PASS: declared as 1/1/1, and the page is uniform and still
- Focal point PASS: the scene list, then the game picture
- Whitespace PASS: it separates the heading, scenes and help text
- Accent PASS: amber marks dates and the focused control only
- Motif PASS: the game's navy window with its steel frame
- Design Read PASS: a private 4:3 game player, declared before building

## Delivery gate: Craftsmanship
- C-1, R-31 PASS: reasons for colours and type are written at the top of `web/style.css`
- C-2, C-3, C-4, C-5 PASS: working controls, no filler sections, all states tested, no claims
- R-05, R-11, R-15, R-16, R-20, R-29, R-30 PASS: no template layout, one 6 px corner, specific labels, no buzzwords, navy and steel plus amber
- R-21 PASS: black is the letterbox around the picture
