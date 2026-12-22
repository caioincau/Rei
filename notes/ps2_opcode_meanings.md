# What each PS2 script instruction does

Read from `CScriptPlayer::CommandProcess` (`0x1b6590`) and the screens it opens, for `web/js/engine.js`. Numbers after a code are its arguments in `data/scripts_*.json`. "r" is a register.

## Flow
| Code | Meaning |
| --- | --- |
| 00, 06 | Back to the caller. The script ends only when no caller is left. |
| 01 `file, label` | Load a script and start it with no callers. 02 does the same inside the file. |
| 04, 05 `target` | Go to, call. The PS2 keeps 63 callers; scripts leave some behind, so ours has no limit. |
| 03 `n` | Wait n × 5 frames. |
| 27 `0 or 1` | Wait for confirm or cancel. |
| 21, 33, 1d | Nothing. |
| 47, 48 | r = value, r = r |
| 49, 4a `r, a, op, b` | r = a op b (b a number, b a register). op: 0 set, 1 add, 2 subtract, 3 multiply, 4 divide, 5 rest |
| 4b, 4c `a, test, b, target` | Go to if. Tests: 0 `==`, 1 `!=`, 2 `<=`, 3 `<`, 4 `>=`, 5 `>` |
| 4e `r, low, high` | Random, low to high − 1 |
| 3f, 40 `i, target` | Clear and fill the jump table |
| 41 `r`, 42 `r` | Go to, call entry r |
| 43 `n`, 44 `n` | Go to, call a random entry below n |
| 5f, 60 `percent, target` | Go to, call by chance: `(rand & 255) % 101 < percent` |
| 6a `month, day, target` | Go to on that date |

## Registers the screens fill
r10 room command: 0 status, 1 talk, 2 goods, 3 costume, 4 town, 5 schedule, 7 load, 8 save, 9 options, 10 title.
r11 schedule done (1) or left (0). r12 choice. r13 weekday, set by 46. r14 town place: 0 Tsutaya, 1 Gamers, 2 cinema shop, 3 Tokyu Hands, 4 diner, 5 Animate, 6 Matsumoto Kiyoshi, 7 park, 8 Comic Market, 9 Sphere Valley, 10 leave.
r15 item menu: 0 left, 1 chosen, 2 already 144 items, 3 too little money. r16 item. r18 word conversation result. r19 word entry. r20 title: 0 new Rei, 1 load Rei, 2 album Rei, 3 debug, 4 new Asuka, 5 load Asuka, 6 album Asuka, 7 attract. r21 save or load done (1). r22 item is already in use.

## Choices
3c clear, 3d `i, text, target` add, 3b `x, y` place (minus 320, 224 from the centre), 3e `start, cancel` ask. `start` −1 begins with nothing marked; `cancel` −1 means it cannot be left, else the choice that cancel stands for. A third number (ours) is the width the labels were padded to.

## Pictures
| Code | Meaning |
| --- | --- |
| 0d, 0e, 11 | Background: show, crossfade (40 frames), close. 0f, 10 fade it in, out. 97 puts it behind or in front of the battle objects |
| 17, 18 `frames, colour` | Fade in, fade out. Colour 0 is black, others white |
| 1f `outfit, mood`, 20 | Show her, hide her. 0 is the current outfit or mood |
| 45 `picture, outfit, calendar` | Change scene. Outfit 65535 or −1 shows no girl, 0 her current one. `ROOM` is her room. Crossfades, but after a fade out it opens the picture and fades in over 60 frames (`0x1b4a00`) |
| 22 `x, y`, 23 `n, picture`, 24, 25 | Event picture: place, open, crossfade, close |
| 12 `slot, x, y`, 13 `slot, frame, picture`, 14 `slot, frame, 10 pictures` | Portraits. 14 picks by her mood, the first for mood 1. Without a 12 a portrait is at (20, 310) (`0x1b1c04`), and 26 closes portraits but leaves their places (`0x1b4970`) |
| 15, 16 | Close one portrait, close all |
| 2b, 2c, 2d | Calendar: open, close, update |
| 0d, 0e, 23, 24, 45 | Also put the picture in the album |

## Her state
| Code | Meaning |
| --- | --- |
| 4f, 50 `r, flag`, 51 `flag, value, target` | Set a flag, read it, go to if it has the value |
| 5a `r, n`, 5b `n, v`, 5c `r, s`, 5d `r, s` | Saved values: read, write, read number s, write number r |
| 63, 64 `stat, 0, a, b`, 65 | The change list: clear, add b − random(\|b − a\| + 1), apply |
| 39 `0` | Show the status screen |
| 39 `1` | **Apply the change list** and announce it: first everything that rose, then everything that fell. Only stats 0 to 12 are announced |
| 52 `r, stat`, 53 `stat, r` | Read a shown stat, add to one |
| 59 `r`, 61 `r, 0 or 1`, 62 `r` | Mood. Highest (or second highest) of stats 0 to 11. Highest of stats 15 to 18, minus 15 |
| 54 `r, s`, 46, 93 `month, day` | Date, next day, set the date |
| 92 `girl`, 90 `r` | New game, ending number |
| 4d `r`, 6b `weekday, activity`, 6c, 6d | Today's activity (Sunday: 0), set and lock a day, read a day, clear the week |
| 55, 56 | Item of the outfit she wears; wear the outfit of an item |
| 57 `r, slot`, 58 `slot, r` | Room: 0 wall, 1 floor, 2 curtain, 3 poster, 4 plush, 5 plant, 7 bed |
| 66 `r, group` | Today's event: drawn dates first, then fixed ones, 0 for none |
| 75 `n`, 76 `r` | Money + n × 100; money / 100 |
| 77 `r`, 78, 79 `r, item`, 7a `r` | Item: its stats into the change list, take it, is it owned, pay for it |
| 94 `r` | 1 when the outfit has no picture for her mood |
| 96 `n` | Set a bit that outlives the game |

A new game: 20,000 yen, outfit 1, Rei from April 2 and Asuka from June 10, 2023. Money stays between 0 and 999,999. Every stat has a base and a bonus; the bonus comes from the outfit's item and the room's items and is worked out again whenever changes are applied. Shown = base + bonus, 0 to the maximum. Stats 21, 22 and 23 are the averages of 0 and 1, 2 and 3, 4 and 5.

## Ending
Rules in order (`data/endings.json`). A rule fits when the mood is right (0: any), when **at least one** of the stats marked `1` or `*` is the highest of 0 to 11, when **at least one** marked `2` or `*` is the highest among those not marked `1`, and when every stat in `least` is reached. The last rule always fits.

## Words, sound, movies, battle
| Code | Meaning |
| --- | --- |
| 5e `0, 1, 2` | Enter the surname, the first name, a word (r19) |
| 6e `r, w`, 6f | Topic of word w; the question tree |
| 70 `w, 6 categories, target`, 71 `w, 6 categories`, 72 `w` | Go to if the word fits; a learned word that fits; any learned word |
| 73 `w, 0 or 1, text, target`, 74 `w, text`, 9a `her, you` | Go to if the word is (1: is not) the text; set a word; a line of `data/talk.json` |
| 19, 1a, 1b, 1c, 1e | Music (nothing happens if it already plays), stop it, effect, voice, stop the effect |
| 67, 68, 69 `skippable` | Movie: play, stop, wait |
| 80, 81 `slot, kind`, 82 `slot, kind`, 83 to 85, 86 | Battle panels: clear, open, blink, health, attack, defence, close |
| 87 `id, picture, x, y, z, solid, pair`, 88 `id, animation` | Object: open, animate. `solid` 1 shows it at once, 0 starts it transparent (`0x1b8ba4`): every battle's map opens with 0 and is then faded in by 89 |
| 89 `id, alpha, frames`, 8a `id, frames, on, off`, 8b `id, 1, x, y, z, frames`, 8c, 99 | Fade, blink, move, shake, flash |
| 8d, 8e `id, picture`, 8f | Close, crossfade in 20 frames, close everything |

## Title and saves
7b title screen, 7c `girl` album, 7d options, 7e `−1 or girl` load, 7f save, 98 save after an ending. Saving is only possible in the room and loading starts at `room_init`, so a save is just her state.

## What the screens use
- **Menu sounds** `rse0` to `rse7`: 0 cancel, 1 move, 2 decide, 6 not allowed.
- **Activity icons:** place in `scd3` (from 1, five in a row, step 50 × 47, the last row starts at its third place), by activity 0 to 23: `1 7 15 10 14 22 2 23 23 11 19 21 3 20 4 5 8 17 6 18 12 9 16 13`. Activity 12 is 美術鑑賞 (`sa_sen2`, drawing), 13 is 絵画・演奏 (`sa_sen1`, violin). `scd2` holds the help pictures in reading order.
- **Status triangle:** stat 23 (mind) at the top, 22 (body) and 21 (wits). Stats from 13 on are never shown as numbers.
- **Portrait places in battles:** slot 1 (490, 260), 2 (50, 80), 3 (482, 80), 4 (266, 120).
- **7b parts:** 0 the logos `ci`, 1 opening, 2 title, 3 and 4 the menus of each girl.
- **Staff roll:** `staff00` to `staff21`, 150 frames each, music 17. The movie `staff` is on the disc, but no script plays it; it is in the album's extras.
- **Comic Market:** on the town map only on August 13 with item 40 (the catalogue of 85) and on December 31 with item 41 (86).
- **Ending songs:** `bgm17` classical, `ds_zend` Soul's Refrain.
- **After an ending** an epilogue about the two may follow (`scr_da33` to `da36`, `scr_ds23` to `ds25`). `62` picks the favourite in the finale: `scr_da39`, `da40`, `scr_ds27`, `ds28` come before the ordinary ending rules.
- `scr_ea071` asks where the two went last (saved value 35: 1 park, 2 sea, 3 cinema). `scr_ea084` has a 5 % chance each day.

## The DS battle view
The DS has its own battle instructions, compiled to `a5` in the same scripts. Its numbers, on the DS:

| DS code | Meaning |
| --- | --- |
| 79, 7a `n` | Cut-in `ds_cutNNN`, where the PS2 opens or changes object 11. 1f closes it |
| 8f `movie`, 60 `167 to 223`, 61 `0` | What the PS2 does with `67 bmXXXX` |
| 76 `n` | Open the battle view for Angel n: the PS2's `80 n` |
| 77 `n, style` | Open the battle map: the PS2's `87 13`. n goes through a table in the program (`0x2114298`: picture, 1 if the next one belongs to it): 0 to 3 are pictures 0 to 3, 4 to 20 are 5 to 21. Style 1 shows two in turn (the noise, map 3) |
| 78 `n` | Fade to another map: the PS2's `8e 13` |
| 7b `clip, mode`, 7c | Radar film and close, 10 frames a second. `mode` is how many of its last frames repeat: 0 closes it, 1 holds the last |
| 7d, 7e | Shake, flash |
| 7f to 84 | The panels |

## Ours
a0 `r` something she wants, 1 or 0, the item in r16. a1 `1 or 0` show its card. a2 `r` enough money for it. a3 `flag, r` flag = r. a4 `target` go to unless the DS script is chosen. a5 `n, last` the DS battle view: play film n of the map, −1 none; only with the DS view chosen. 1c may hold `[voice, other recording]`, and a recording may be a list to play one after another.
