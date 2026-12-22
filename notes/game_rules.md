# Rules read from the programs, for the engine (Phase 4)

The data these rules use is in `data/`. "Random n" means a whole number from 0 to n-1.

## Quiz (DS), `data/quiz.json`
**A level** gives: players including you, right answers needed, seconds lost for a mistake or a pass (5), seconds, members to choose from, genres, and rounds that ask for an order. Time left over from the level before is added, up to 5,999 seconds. There are 84 levels. Rounds with an order question: 3, 10, 18, 19, 38, 39, 47, 56.

**Turns:** you answer first, then the members one after another. **Prize:** 10 yen for each second left, rounded up to 10, at most 999,999.

**What a member knows** of question i in the list of ten:
- score = `question_scale[i]` × how awake they are now (`doing`, by `hours`) × `skill` in the genre / 10000
- 100 or more: knows it. Otherwise take away 30 + random 70. 0 or more: knows it. Above -20: half knows it. Else: does not.

**Which question a member picks:** an open one they know, else one they half know, else any. `picks` narrows it: 0 random from the first half of the open ones, 1 the first two, 2 the last two, 3 any.

**Thinking time:** between the two numbers in `seconds`. `pace` 0 uses the whole range, 1 the first half, 2 the second half. Knows it: the shortest time. Half knows it: three quarters of the range.

**A question they do not know**, with n wrong answers already given:
- *Four choices:* n of 3 or more is right. Otherwise k = 4 - n, one less if half known, one less for pace 2, one more for pace 1. k of 0 or less: right. k = 1: right in 75 %. Else right in 100/k %.
- *Order:* n of 23 or more is right. Otherwise k = 24 - n, halved if half known, halved again for pace 2. Pace 1 fails outright one time in four. Right if k is 1 or less, or random k is 0.

After a mistake each other member remembers the wrong answer with the chance in their `doing`.

**Lines** of a member: 1 thinking, 2 own answer right, 3 own answer wrong, 4 own pass, 5 another member after a right answer, 6 another member after a wrong one. A comment (5, 6) is drawn from the lines of everyone but the one who answered. A line with a third value in `lines` is only for that person. Members never pass, so group 4 is there but does not play. The host's recordings are under `host`.

**The round:** the game draws the subject and the round from the level's genres, and an order round only where the level allows one. A question answered wrong or passed stays open and costs the `pass` seconds. The level is cleared when `right` questions are solved, by anyone.

**Between levels:** time left over goes on the clock of the next level and is lost if that one fails. The level number only goes up. The record keeps, for each person, rounds played, passes (up to 250), right and wrong (up to 9,999). The prize takes the time left instead.

**SD figures** (frame of the strip): 0 thinking, 1 right, 2 wrong, 3 pass; a comment uses 1 after a right answer and 3 after a wrong one.

**Sounds:** `se2` a member joins, `se3` next turn, `se93` a member has answered. Tunes: `ds_quiz_bgm_title`, `_select`, `_squventure`, `_squventure2`, `_result`. No use was found for `ds_quiz_se0` to `se22`, `ds_quiz_voiceNN` and `exvoiceNN`.

## Talk (Rei only), `data/talk.json`
Up to five tries: a random word she has learned and its category, then the first pattern in order that fits (-1 fits anything). The pair of lines comes from the `column` of her mood (0 to 11). If nothing fits, she says nothing.

## Word conversations, `data/mentalcare.json`
- Typed words are compared without regard to width, capitals, spaces and long marks (`ー － -`).
- Question nodes with `mood` answer by her mood, 0 to 11.
- The family question: the first time, in mood 5, she replies `answer:family.0` when favour is 100 or more, else `answer:family.1`.
- You can go back one question. Going back from the first one cancels. The first question is `question:root`.
- The word entry screen (`0x5e [2]`) sets register 19: 0 left, 1 typed a word, 2 took the suggested topic, 3 chose a word she does not know. The suggestion is random 150; 1 to 99 is a topic.

## Moods and dates, `data/rules.json`
- **Mood:** the first rule in `moods` that fits, otherwise 1. Mood 7 (ill) comes first, when stat 12 is above stat 22 (`sick`).
- **Outfits:** the picture number in `pictures` is the mood minus 1. `own` lists the moods with a picture of their own.
- **Dates:** look up the date drawn for this game before the fixed one. Days that run past the end of a month go into the next.

## PC endings switch
The PC version's job endings use its own table, and a result `pc_d…` starts that script. The Shinji and Gendo endings are chosen in `scr_ea061`, the weddings at the end of each ending script.

## Text window (PS2), used in `web/js/`
- Big window: 20-point letters, 23 per row down, 450 wide, 4 rows. Small window: 16-point, 19 down, 360 wide, 3 rows. Both hold 22 full-width letters in a row.
- One letter every 3 frames. Closing marks may stick out at the end of a row (`StrKinsokuLine`, `0x195f70`).
