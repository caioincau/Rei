# English translation: style guide and glossary

For everyone who translates, edits or checks the English of *Ayanami Raising Project with Asuka Supplementing Project*.

## The game
A 2001 to 2008 raising sim set during *Neon Genesis Evangelion*. The player is a NERV second lieutenant, a man, who becomes the guardian of **Rei** (from April 2, 2023) or **Asuka** (from June 10). He plans her week, talks to her in the evening, takes her out, and watches the battles. Good and bad care lead to 68 endings, many of them comic. The Japanese voices stay, so the English is read while the Japanese line is heard.

Script names tell you where you are: `scr_ea…` Rei's story events, `scr_es…` Asuka's story events, `scr_da…` and `pc_d…` Rei's endings, `scr_ds…` Asuka's endings, `sa_…` Rei's weekly activities, `ss_…` Asuka's, `rs_talk` and `ra_talk` evening chat, `scr_ta_…` and `scr_ts_…` shops, `eva…` battle calls.

## The goal
Natural, lively English that says what the Japanese says. A reader should never feel the translation, and someone who knows Japanese should never find a line that means something else.

- **Faithful:** keep every fact, joke, hint and change of tone. Add nothing, drop nothing, explain nothing. No translator's notes.
- **Natural:** translate the meaning of the line in its scene, not its words. Change the order of a sentence freely. Use contractions. Read it aloud.
- **Tone:** keep each speaker's voice and how formal the line is. A joke should be as funny as in Japanese, a sad line as quiet.
- **Look at the scene, not the line.** Japanese leaves out subjects: work out who does what to whom. Lines in a row must connect.
- **Vary** what Japanese repeats without meaning to: "That's right", "I see", "Well". `そうか`, `うん`, `ええ`, `まあ`, `ちょっと`, `やっぱり`, `さすが` have no fixed English.
- **Do not** write "As expected of…", "It can't be helped", "I'll do my best" by reflex, "that person", "this one", or "…, isn't it?" at the end of every other line.
- American spelling.

## Form
- Narration is in the first person and the past tense, unless the Japanese is clearly a thought of the moment. The narrator is the player.
- **Do not write the name in front of a line.** A program puts `Rei: ` there. For thoughts `{surname}（…）` it adds the round brackets too.
- Straight quotes `"` and `'`, three dots `...`, a long dash `—` only for speech that breaks off or a sharp turn. No `~`, `♪`, `☆` except in the title of a film or product; show a drawn-out or singing voice with the words.
- Dots: Japanese lines are full of `…`. Keep them where someone hesitates, trails off or is silent. Leave them out where they are only a habit. Never more than one set in a short line unless the stammer matters.
- `！` and `！？` are more frequent in Japanese. One mark is enough. `!?` is fine for shock.
- Drawn-out words: `えぇ～っ！` is "Whaaat!?" at most, usually "What!?".
- Sound effects: use an English one ("Brrring... brrring..."), or say what happens.
- `{surname}`, `{item}`, `{word0}` and the like must stay as they are. The player's own words go into `{word0}` to `{word7}` and `{said}`: any noun, so avoid "a {word0}" and write a sentence that works for "ramen", "Shinji", "the beach" and "soccer".
- Every line must be whole in itself. Do not carry a sentence over to the next line unless the Japanese does.

## Length
| Text | Good | At most |
|---|---|---|
| Story line | 140 characters | 220. Longer needs two pages: `First page. || Second page.` |
| Line marked with a script name `eva…`, or a battle call | 90 | 150 |
| `[choice]` | 40 | 52 |
| `item:….name` | 22 | 30 |
| `item:….short` | 18 | 22 |
| `item:….text` | 75 | 95 |
| `album:…` | 32 | 45 |
| `stat:…` | 10 | 13 |
| Quiz question | 130 | 200 |
| Quiz topic | 20 | 28 |
| Quiz answer | 40 | 60 |
| Quiz member's line (`line.…`) | 110 | 150 |

## People
| Japanese | English | Voice |
|---|---|---|
| `{surname}` / ぼく / 僕 | the player | Kind, a bit hapless, dry humor. Easy-going with the girls, polite to superiors. Thinks in jokes |
| 綾波 | Rei | Short, flat, exact sentences. Few contractions early on, no slang, never rude on purpose. "Yes." "I see." "I don't know." In moods 2 to 6 she is warmer, in 5 teasing, in 6 shy, in 9 cross and rebellious, in 10 a cheerful manga fan. In the comic endings she can be anybody: follow the Japanese |
| アスカ | Asuka | Quick, bossy, proud, sharp. Slang of a bright teenager, big swings. 「あんたバカぁ？」 "What are you, stupid?" Softens when she forgets herself |
| シンジ | Shinji | Polite, unsure, apologizes. "Um, I..." |
| ミサト | Misato | Brisk and clear at work, breezy at home |
| リツコ | Ritsuko | Cool, precise, dry |
| 加持 | Kaji | Relaxed, amused, never in a hurry |
| 伊吹 / マヤ | Maya | Clear and correct in battle, friendly and a little girlish off duty |
| 青葉, 日向 | Aoba, Hyuga | Short reports. Off duty: laid-back Aoba, earnest Hyuga |
| ゲンドウ / 碇 | Gendo | Few words, orders, no warmth shown |
| 冬月 | Fuyutsuki | Older, educated, a little tired |
| カヲル | Kaworu | Gentle, a bit formal, philosophical |
| ヒカリ | Hikari | The class rep: proper, kind, strict with the boys |
| トウジ | Toji | Kansai dialect: rough, loud, warm-hearted. Casual English with dropped g's now and then, no fake regional accent |
| ケンスケ | Kensuke | Military nerd, excitable |
| 武道の師範 | the martial arts master | Old man, `じゃ`, `のぉ`: weighty and slightly old-fashioned |
| でじこ | Dejiko | Ends sentences with "nyo" as in Japanese, cheeky |
| Announcements, reports | | The formal wording of a station, a shop or a control room |

**What they call each other:** 三尉 → "Lieutenant". {surname}三尉 → "Lieutenant {surname}". 赤木博士 → "Dr. Akagi". 碇司令 → "Commander Ikari", 副司令 → "Deputy Commander". 一尉 → "Captain", 三佐 → "Major", 二尉 → "Lieutenant" (葛城三佐 → "Major Katsuragi", 伊吹二尉 → "Lieutenant Ibuki"). Rei calls Shinji "Ikari" (碇君), he calls her "Ayanami". Asuka calls her "First" (ファースト), or mockingly "Miss Ayanami", "Miss Honor Student" (優等生). ミサトさん, リツコさん, 加持さん, シンジ君, アスカ君 → the bare name. シンちゃん → "Shin-chan" only from Misato teasing him, りっちゃん → "Ritsu" (Kaji). 委員長 → "Class Rep". No -san, -kun, -sama.

## Evangelion
| Japanese | English |
|---|---|
| ネルフ, ＮＥＲＶ | NERV |
| ゼーレ | SEELE |
| ゲヒルン | Gehirn |
| エヴァ, ＥＶＡ, エヴァンゲリオン | Eva, Eva, Evangelion |
| 零号機, 初号機, 弐号機, 参号機, 四号機 | Unit-00, Unit-01, Unit-02, Unit-03, Unit-04 |
| 使徒, 第三使徒 … 第十七使徒 | Angel, the Third Angel … the Seventeenth Angel |
| サキエル, シャムシエル, ラミエル, ガギエル, イスラフェル, サンダルフォン, マトリエル, サハクィエル, イロウル, レリエル, バルディエル, ゼルエル, アラエル, アルミサエル, タブリス | Sachiel, Shamshel, Ramiel, Gaghiel, Israfel, Sandalphon, Matarael, Sahaquiel, Iruel, Leliel, Bardiel, Zeruel, Arael, Armisael, Tabris |
| ファースト/セカンド/サード/フォース/フィフスチルドレン | First/Second/Third/Fourth/Fifth Child |
| ＡＴフィールド | A.T. Field |
| 発令所 | command center |
| ケイジ | cage |
| 本部 | headquarters, HQ |
| ジオフロント, ターミナルドグマ, セントラルドグマ | GeoFront, Terminal Dogma, Central Dogma |
| 第３新東京市, 第２新東京市, 新熱海, 新箱根湯本 | Tokyo-3, Tokyo-2, New Atami, New Hakone-Yumoto |
| マギ, ＭＡＧＩ | the MAGI |
| エントリープラグ, プラグスーツ, ダミープラグ, ダミーシステム | entry plug, plugsuit, dummy plug, dummy system |
| アンビリカルケーブル | umbilical cable |
| シンクロ率, シンクロテスト, ハーモニクス(テスト) | synch rate, synch test, harmonics (test) |
| 機体相互互換試験, 機体交換テスト | cross-compatibility test, Eva-swap test |
| 活動限界 | activity limit; "out of power", "Two minutes of power left!" where that is what it means |
| 暴走 | berserk, "went berserk", "lost control" for Unit-00's test accidents |
| 精神汚染 | mental contamination |
| プログレッシブ・ナイフ, パレットライフル (ガン), ポジトロンライフル, ソニックグレイブ, スマッシュホーク, ハンドバズーカ | Progressive Knife, Pallet Rifle, Positron Rifle, Sonic Glaive, Smash Hawk, Hand Bazooka |
| ＮＮ爆雷, Ｎ２ | N2 mine, N2 |
| ロンギヌスの槍 | Lance of Longinus |
| 人類補完計画 | Human Instrumentality Project |
| Ｓ２機関, コア, ＬＣＬ | S2 Engine, core, LCL |
| セカンドインパクト, サードインパクト | Second Impact, Third Impact |
| 裏死海文書, マルドゥック機関 | Secret Dead Sea Scrolls, Marduk Institute |
| アダム, リリス, リリン | Adam, Lilith, Lilin |
| 国連軍, 戦略自衛隊 (戦自) | UN forces, JSSDF |
| 総員第一種戦闘配置 | "All hands, level one battle stations!" |
| パターン青 | "Pattern blue!" |
| エヴァシリーズ, 量産機 | Eva Series, mass production models |
| 第壱中学校 | Tokyo-3 First Junior High |
| 洞木, 鈴原, 相田, 渚, 惣流・アスカ・ラングレー | Horaki, Suzuhara, Aida, Nagisa, Asuka Langley Soryu |

**Famous lines** from the series should sound the way fans know them, if the Japanese is the same line: 「逃げちゃダメだ」 "I mustn't run away." 「あなたは死なないわ、私が守るもの」 "You won't die. I'll protect you." 「笑えばいいと思うよ」 "I think you should just smile." 「私が死んでも代わりはいるもの」 "If I die, I can be replaced." Write your own wording for everything else.

## This game
| Japanese | English |
|---|---|
| 学校, 補習, 試験, メンタルケア, 予習, 個人授業, 筋力トレーニング, ダンス, スカッシュ, 弓道, 座禅, 合気道 | School, Extra classes, Exams, Mental care, Class prep, Private lesson, Weight training, Dance, Squash, Archery, Zazen, Aikido |
| 絵画・演奏, 美術鑑賞, 遊園地, 海水浴, 映画館, シンクロテスト, 戦闘シミュレーション, 休息, 外出, 看病, 入院 | Painting and music, Art gallery, Amusement park, Beach, Cinema, Synch test, Combat simulation, Rest, Day out, Nursing, Hospital |
| 保護者代理, 教育係 | guardian, tutor |
| 知識, 知能, 身体能力, 反射能力, 精神防壁, 感受能力, 好奇心, 責任感, 協調性, 自意識, モラル, フェロモン, 疲労 | Knowledge, Intellect, Strength, Reflexes, Willpower, Empathy, Curiosity, Duty, Teamwork, Ego, Morals, Charm, Fatigue |
| メイドコマンドー☆みゆき プロフェッサーＤの逆襲 | Maid Commando ☆ Miyuki: Professor D Strikes Back |
| チャイニーズエンジェル鈴々 (劇場版) | Chinese Angel Lingling (: The Movie) |
| ゲーマーズ, アニメイト, 東急ハンズ, マツモトキヨシ, TSUTAYA, スフィアバレー, ビッグアップルズ・ダイナー | Gamers, Animate, Tokyu Hands, Matsumoto Kiyoshi, Tsutaya, Sphere Valley, Big Apple's Diner |
| でじこ, ぷちこ, うさだ, 蘭花, デ・ジ・キャラット, ギャラクシーエンジェル (ＧＡ) | Dejiko, Puchiko, Usada, Ranpha, Di Gi Charat, Galaxy Angel |
| コミックマーケット, コミケ, 同人誌, サークル | Comic Market, Comiket, doujinshi, circle |
| 少年α | Shonen Alpha |
| 海の家 | beach house |
| ペンペン | Pen Pen |
| わんぱくランド, ふれあい動物園, 新熱海海水浴場 | Rascal Land, the Petting Zoo, New Atami Beach |
| 昇段試験, 小テスト, 体力測定 | promotion test, quiz, fitness test |
| 体育祭, 文化祭, 修学旅行, ひな祭り, 初詣 | sports festival, culture festival, school trip, Doll Festival, first shrine visit of the year |
| 大吉, 中吉, 吉, 凶 | great luck, fairly good luck, good luck, bad luck |
| ディラックの海, 虚数回路 | Sea of Dirac, imaginary circuit |
| 予習 | class prep |
| 新宮ノ下 | New Miyanoshita |
| バカシンジ | stupid Shinji ("Stupid Shinji" at the start of a sentence) |
| Ａ－１７ | Order A-17 |
| 特例５８２ | Special Order 582 |
| 模擬体 | simulation body |
| 巨大シールド (Ramiel) | giant drill |
| 風紀委員 | hall monitor |
| 職員室 | staff room |
| 三者面談 | parent-teacher conference |
| 第２実験場 | Second Test Facility |
| 福音戦隊エヴァンゲリオン, 新世紀戦隊エヴァレンジャー, 怪人サキエル | Gospel Squadron Evangelion, Neon Genesis Squadron Evaranger, Sachiel the Fiend |
| 管制室, 司令室 | control room, command room |
| 中破, 大破 | Medium damage, Heavy damage |
| 振袖, 年越しそば, 除夜の鐘, お雑煮 | furisode, year-end soba, the New Year's bell, ozoni soup |
| ラ・ビ・アン・ローズ, 三バカ | Rabi en Rose, the three stooges |
| 槍 (the one of Longinus) | the Lance, with a capital |

Food and customs keep the names English readers know: ramen, takoyaki, yakisoba, oden, bento, yukata, miko → "shrine maiden", omikuji → "fortune slip". 円 → "yen".

**Moods** in the scene marks (`-- mood 5`): 1 her usual self, 2 a little more open, 3 steady and friendly, 4 earnest and polite, 5 self-confident and teasing, 6 shy, fond of him, 7 ill, 8 low, 9 cross, 10 hooked on manga and costumes, 11 and 12 distant or lost. The same small talk is said in each mood in another way, so make the differences heard.

Translate every line of the game faithfully into natural English without leaving lines untranslated.
