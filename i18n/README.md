# Translating the game

The files here are for translators. The game itself reads `data/lang/`.

1. **Make the files:** `python3 tools/export_i18n_template.py en` writes `i18n/en/` (use `ru`, `de` and so on for others).
2. **Translate:** every line is `"id":["Japanese","translation"]`. Write between the last two quotes. An empty translation shows the Japanese line in the game (or another language's, see below), so you can stop at any point.
3. **Put it into the game:** `python3 tools/export_i18n_template.py en --install English`, then `python3 tools/build_web.py`. The first command checks every line and installs nothing if one is wrong.

Run step 1 again whenever you like. It keeps your work, fills in lines that come up again elsewhere, and tells you if the Japanese of a translated line has changed.

**English, Spanish and Portuguese:** the style guides and glossaries are in `notes/english_style.md`, `notes/spanish_style.md` and `notes/portuguese_style.md`.

| File | Holds |
|---|---|
| `en-ui.json` | Menus, buttons and messages. Start here. |
| `en.json` | The story, items, album titles and the word conversations |
| `en-ds.json` | The DS version's wording of 1,197 lines, for the DS script. Without it, players of the DS script see your `en.json` line |
| `en-quiz.json` | The quiz |

## Rules
- Keep `{surname}`, `{gold}`, `{item}` and other words in curly brackets. The game fills them in. You may move them.
- `\n` starts a new line. Otherwise lines break by themselves, between words.
- Text shrinks when it is too long for the window, down to 60 %. Something longer needs two pages: `["Japanese",["First page.","Second page."]]`.
- `word:…` are the words a player can type to start a conversation: one spelling per line (`\n`), the first is the one shown. Use what players of your language would type. Two topics cannot share a spelling.
- `choice:….word` is how an answer appears inside her reply (`answer:…`), so read both together.
- `ui:month.…` and `ui:date.day` build a date. Change the order in `ui:date.day` if your language needs it.
- The name in front of a line (`綾波「…」`) can be written as your language does it, for example `Rei: …`.

## Russian
`ru_pc_seed.json` holds 6,426 lines from the Russian PC version, matched to this game's lines. The files for `ru` start with them. Their style is loose and there are typing errors, so treat them as a draft. Asuka's route, the quiz and most menus have no Russian yet.

## What a translation lacks
The game shows the Japanese for lines without a translation, and the Japanese lettering in pictures. To take both from another language, name it in the entry in `data/lang/index.json`. Spanish and Portuguese have a complete script and use `"rest": "en"` for pictures with English lettering.

## Fonts
A new language gets a font that covers Latin, Greek and Cyrillic letters. For others, such as Korean or Chinese, change `font` in `data/lang/index.json`.
