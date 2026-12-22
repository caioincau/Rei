# Pictures for the image generator

All fifteen are finished and in the game (December 22, 2026). `to_do/` has the untouched Japanese originals. To redo one:

1. Give the generator the picture from `to_do/` with the wording below.
2. Save the result here, next to this file, under the same name, such as `english_pictures/ed021.png`. Any size is fine as long as the whole picture is there in the same proportions.
3. Put it in the game:

```bash
work/venv/bin/python tools/english_art.py && work/venv/bin/python tools/build_assets.py
```

Only the areas with words are taken from the new picture, so the rest of the scene stays as it was drawn. The areas are listed in `PARTS` in `tools/english_art.py`. Japanese always keeps the original.

For all of them:

> Replace only the Japanese text with the English text given. The letters lie flat on the sign, paper or cloth: same vanishing point, slant and folds as the Japanese text they replace, and upright on that surface, not turned on their side. Keep the drawing, the colours, the lighting and everything else exactly as they are.

## Lettering that did not follow its surface

| Picture | Where | Japanese | English | Style |
|---|---|---|---|---|
| `ed021` | Yellow label on the pink lunch poster | 新発売 | NEW! | Black, thin border around the label |
| `ed021` | Next to the label, from top to bottom | ミニうなぎ弁当 | Mini Eel Bento | Small, dark brown |
| `ed021` | Bottom left of the poster | おどろきの低価格 | Amazingly low price! | Rounded, dark red |
| `ed021` | Red snack bag in the shopping bag | ポテ(トチップス) | CHIPS | Fat green letters with a yellow outline |
| `ed017` | The two small signs on the glass doors | 自動扉 | AUTO DOOR | Heavy black on brown, one word above the other |
| `ed017` | Top left of the game poster | 天使、再び | ANGELS RETURN | White serif, one word above the other |
| `ed017` | The game's name on the poster | GALAXY ANGEL | GALAXY WARS | Silver, underlined |
| `ed017` | Bottom of the poster | 8月22日 | AUG 22 | Yellow with a black outline |
| `ed017` | Coloured strips on the poster, and the line above the logo | スタンダードパック, プレミアムパック, スペシャルパック; Windows専用ソフト | STANDARD PACK, PREMIUM PACK, SPECIAL PACK; FOR WINDOWS | Tiny white letters |
| `am004` | The two pink lanterns | ラーメン | RAMEN, one letter below the other | Red on the round lantern |
| `am004` | The red curtain, one panel each | とんこつ, then ラ ー メ ン | PORK, then R, A, M, EN | Dark red brush letters, all of one size |
| `ae031` | The white sash | 祝 3佐昇進 祝 | CONGRATS, MAJOR! | Red with a black outline, following the folds; the arm covers part of it |
| `ed015` | The green book cover | 元祖 エヴァンゲリオン 第弐十七話 | THE ORIGINAL EVANGELION, Episode 27 | Black, three lines, bent like the cover |
| `ae017` | The orange panel, seen from behind | 音声 | VOICE, mirrored like SOUND ONLY below it | Orange, parallel to the panel's lines |
| `ae052` | The clear trash bag | 第3新東京市 指定ゴミ袋 | TOKYO-3 CITY OFFICIAL TRASH BAG | Grey print, two lines, following the bulge |
| `am044` | The arched wooden sign, partly behind the rabbit | ふれあい(広場) | PETTING ZOO | Yellow painted letters along the arch |
| `ac006` | The lower half of the white board on the left | 新刊 | NEW BOOK | Red marker |
| `ad033` | The newspaper: its name | 日経産業新聞 | THE INDUSTRY DAILY | Narrow serif |
| `ad033` | The black headline, and the line below it | 新日鉄、MPEG2… and a line about a decoder chip | NIPPON STEEL: MPEG2, then Decoder chip on sale soon | White on black, then black on white |
| `ad033` | The small print around them | Unreadable print | Unreadable English print | Newspaper print |
| `ad033` | Label on the green dish soap bottle | A made-up brand name | SPARKLE | Hand-drawn letters, red and blue |

## Lettering that was missing or incomplete

| Picture | Where | Japanese | English | Style |
|---|---|---|---|---|
| `ac002` | Pink paper strip on the bamboo, left of the middle | 天の川ながれぼし | Milky Way, falling star | Thin handwriting in pencil, from top to bottom |
| `ac002` | Yellow paper strip at the top right | …たまつり, the start is cut off | Star Festival | The same handwriting |
| `ac016` | White board on the shrine's counter | おみくじ, お守り and prices | FORTUNES 100 yen, CHARMS 100 yen | Black brush letters, leaning with the board |
| `ae082` | Magazine cover | グルメ in red, small lines around it | GOURMET, the small lines as unreadable print | Bold red magazine title |
| `ed008` | Tub at the left, behind the desk | 中華そ(ば) in dark red squares | RAMEN | Yellow letters in the dark red squares |
| `ed008` | The two notes on the wall | 打ち合わせ PM8:00〜, 担当より TELあり | Meeting 8:00 PM, Editor called | Black marker, quick handwriting |
| `h006` | Notices on the school wall | Blurred handwriting | Blurred English handwriting | Leave them as blurred as they are |
