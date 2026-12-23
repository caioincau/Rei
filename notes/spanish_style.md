# Spanish translation: style guide and glossary

For everyone who translates, edits or checks the Spanish of *Ayanami Raising Project with Asuka Supplementing Project*.
`english_style.md` describes the game, the characters and the tone. All of that holds here too. This file has what is different in Spanish.

## The goal
Natural, lively Spanish that says what the Japanese says. The English is there to help with the meaning and with who speaks to whom, but it is not the original: where the two differ, follow the Japanese. A reader should never feel the translation, neither from Japanese nor from English.

- **Neutral Latin American Spanish.** `tú` and `ustedes`, never `vosotros`, never `vos`. No word that only one country uses: not `vale`, `tío`, `guay`, `coger`, `ordenador`, `piso`, `chido`, `órale`, `che`, `pibe`. Use `computadora`, `celular`, `auto`, `departamento`, `boleto`, `lindo`, `genial`, `enojarse`, `papas`, `jugo`.
- **Faithful:** keep every fact, joke, hint and change of tone. Add nothing, drop nothing, explain nothing. No translator's notes.
- **Not word for word from English:** no `¿eh?` for every "huh", no `realmente` for every "really", no gerunds or passives where Spanish has a plain verb, no `yo`, `tú`, `ella` where the verb says it already. Possessives are rarer than in English: "Se lavó las manos".
- **Jokes and puns** may use one that Spanish already has for the same thing. Keep the relevant Japanese word in the dialogue when the joke depends on its sound.
- Read it aloud. Each speaker keeps a voice of their own.

## Coverage
The Spanish script includes the full story and the DS variants. Preserve the meaning and tone of each Japanese line, including adult themes and blunt language. Keep a page blank only when the Japanese page is blank.

## Tú and usted
Japanese shows politeness in the verb, Spanish in this. Keep it the same through a scene.

| Who | To whom | |
|---|---|---|
| The player | Rei, Asuka, Shinji, Hikari, Toji, Kensuke, children | tú |
| The player | Misato, Ritsuko, Kaji, Gendo, Fuyutsuki, Maya, teachers, trainers, strangers | usted |
| The player | Aoba, Hyuga | tú, and they to him |
| Rei | the player, and every adult | usted |
| Rei | Shinji, Asuka, classmates, children | tú |
| Asuka | everybody, the player and Kaji too | tú. Usted only to Gendo and Fuyutsuki, or as mockery |
| Shinji, Hikari, Toji, Kensuke | adults, the player too | usted |
| The pupils | each other | tú |
| Misato, Ritsuko, Kaji, Gendo, Fuyutsuki | the player, the pilots, the operators, each other | tú. To Gendo everyone says usted, except Fuyutsuki |
| Maya | the player, and her superiors | usted |
| Kaworu | the player: usted. Shinji, Rei, Asuka: tú | |
| The martial arts master | everybody | tú |
| Art teacher, sports trainer, homeroom teacher | the player: usted. The girls: tú | |
| Clerks, waitresses, announcements | customers | usted |
| Several people at once | | ustedes |

**The endings** (`scr_da…`, `scr_ds…`, `pc_d…`) tell of other lives. A couple, a married pair or old friends say `tú` to each other, and so does Rei then. In a job where they hardly know each other, or where the Japanese stays polite, it is `usted`. Decide once for each ending.

**Menus and messages of the game** speak to the player with `tú`: "¿Quieres guardar la partida?" Buttons are infinitives or nouns: "Guardar", "Opciones".

The player is a man, Rei and Asuka are girls: `cansado`, `cansada`.

## Form
- **Do not write the name in front of a line.** A program puts `Rei: ` there, and the brackets around a thought.
- Narration is in the first person and the past tense (`pretérito` and `imperfecto`, not `he hecho`), unless the Japanese is clearly a thought of the moment.
- Always open what you close: `¿…?`, `¡…!`. Together: `¿¡Qué!?`. The mark opens where the question does: "Asuka, ¿estás ahí?"
- One `!` is enough. Straight quotes `"` and `'`, three dots `...`. A long dash `—` only for speech that breaks off or a sharp turn. No `~`, `♪`, `☆` except in the title of a film or product. No `«»`.
- `...` at the start of a line: "...Sí." with a capital, as in the English.
- Accents on capitals too: `Ángel`, `¡Ánimo!`. `solo` and `este` without one.
- Titles in Spanish have one capital, at the start: "La casa de Misato", not "La Casa De Misato". Months and days are lower case: `7 de julio`, `lunes`. Ranks too: `teniente`, `comandante Ikari`.
- Numbers: `20,000 yenes`, `3.5`, `400 %`. Time: `10:30`.
- Drawn-out words: "¿Quééé?" at most. A stammer repeats the first letter: "N-no", "¿Q-qué?"
- Sound effects are Spanish ones: "Riiing... riiing...", "¡Bip, bip, bip!", "toc, toc", "clic", "¡Pum!", "¡Achís!", "Ja, ja, ja", "Je, je", "Mmm", "Uf", "Ay".
- `{surname}`, `{item}`, `{word0}` and the like stay as they are; you may move them. Nobody knows the gender or number of what goes into `{item}`, `{word0}` and `{said}`, so do not put `el`, `la`, `un`, `una` before them or an adjective after: "Compraste: {item}", "¿Quieres llevarte {item}?", "Quiero conocer... {word0}".
- Every line must be whole in itself. Do not carry a sentence over to the next line unless the Japanese does.
- `\n` only where the English has one, and only if it is useful in Spanish too.
- Two pages: `First page. || Second page.` Where the English has two, Spanish has two as well.

## Length
Spanish runs longer than English. Say it shorter where you can; letters shrink when a text is too long.

| Text | Good | At most |
|---|---|---|
| Story line | 150 characters | 230. Longer needs two pages |
| Battle call, script `eva…` | 95 | 155 |
| `[choice]`, a short line without a speaker that is an answer to pick | 42 | 55 |
| `item:….name` | 24 | 32 |
| `item:….short` | 18 | 22 |
| `item:….text` | 80 | 100 |
| `album:…` | 34 | 46 |
| `stat:…` | 10 | 13 |
| Quiz question | 140 | 215 |
| Quiz topic | 22 | 30 |
| Quiz answer | 42 | 62 |
| Quiz member's line (`line.…`) | 115 | 155 |

## People
Voices as in `english_style.md`. In Spanish:

- **Rei:** short, exact sentences: "Sí." "Entiendo." "No lo sé." No slang.
- **Asuka:** quick and bossy. 「あんたバカぁ？」 "¿Eres idiota o qué?" バカシンジ is "Shinji, idiota" when she calls him, "el idiota de Shinji" when she speaks about him. 「チャーンス」 "¡Es mi oportunidad!"
- **Shinji:** "Eh, yo..." and "Perdón."
- **Toji:** loud and colloquial, words cut short now and then (`pa'`, `na'`, `'tá`), no accent of any one country. He calls a teacher "profe".
- **The martial arts master:** weighty, a little old-fashioned.
- **Dejiko:** "nyo" at the end of a sentence, as in Japanese.
- **Reports and announcements:** the formal wording of a station, a shop or a control room.

| Japanese | Spanish |
|---|---|
| 三尉, {surname}三尉, 二尉 | teniente, teniente {surname}, teniente (伊吹二尉: teniente Ibuki) |
| 葛城一尉, 葛城三佐 | capitana Katsuragi, mayor Katsuragi |
| 赤木博士 | doctora Akagi |
| 碇司令, 副司令 | comandante Ikari, subcomandante |
| 碇君, 綾波 (Shinji and Rei) | Ikari, Ayanami |
| ファースト (Asuka of Rei) | la Primera; mockingly "la señorita Ayanami", "la alumna modelo" (優等生) |
| 委員長 | delegada |
| シンちゃん, りっちゃん | Shin-chan (Misato teasing him), Ritsu (Kaji) |
| 先生 | profesora, profesor; profe from cheeky pupils; doctor, doctora; maestro, maestra for artists and authors |
| ミサトさん, 加持さん, シンジ君 | the bare name. No -san, -kun, -sama |
| ペンペン | Pen Pen |

## Evangelion
| Japanese | Spanish |
|---|---|
| ネルフ, ゼーレ, ゲヒルン | NERV, SEELE, Gehirn. No article: "el cuartel general de NERV" |
| エヴァ, エヴァンゲリオン | el Eva, los Evas; Evangelion |
| 零号機, 初号機, 弐号機, 参号機, 四号機 | la Unidad 00, la Unidad 01, 02, 03, 04 |
| 使徒, 第三使徒 … 第十七使徒 | Ángel, el Tercer Ángel, Cuarto, Quinto, Sexto, Séptimo, Octavo, Noveno, Décimo, Undécimo, Duodécimo, Decimotercer, Decimocuarto, Decimoquinto, Decimosexto, Decimoséptimo |
| サキエル, シャムシエル, ラミエル, ガギエル, イスラフェル, サンダルフォン, マトリエル, サハクィエル, イロウル, レリエル, バルディエル, ゼルエル, アラエル, アルミサエル, タブリス | Sachiel, Shamshel, Ramiel, Gaghiel, Israfel, Sandalphon, Matarael, Sahaquiel, Iruel, Leliel, Bardiel, Zeruel, Arael, Armisael, Tabris |
| ファースト/セカンド/サード/フォース/フィフスチルドレン, チルドレン | la Primera Elegida (Rei), la Segunda Elegida (Asuka), el Tercer Elegido (Shinji), el Cuarto Elegido (Toji), el Quinto Elegido (Kaworu), los Elegidos |
| ＡＴフィールド | el Campo A.T. |
| 発令所, 管制室, 司令室 | centro de mando, sala de control, sala de mando |
| ケイジ | el hangar |
| 本部 | cuartel general |
| ジオフロント, ターミナルドグマ, セントラルドグマ | el GeoFront, la Terminal Dogma, la Central Dogma |
| 第３新東京市, 第２新東京市, 新熱海, 新箱根湯本, 新宮ノ下 | Tokio-3, Tokio-2, Nueva Atami, Nueva Hakone-Yumoto, Nueva Miyanoshita |
| マギ | las MAGI |
| エントリープラグ | la cápsula de inserción |
| プラグスーツ | el plugsuit |
| ダミープラグ, ダミーシステム | el Dummy Plug, el sistema Dummy |
| アンビリカルケーブル | el cable umbilical |
| シンクロ率, シンクロテスト | el índice de sincronización, la prueba de sincronización |
| ハーモニクス(テスト) | (la prueba de) armónicos |
| 機体相互互換試験, 機体交換テスト | la prueba de compatibilidad cruzada, la prueba de intercambio de Evas |
| 活動限界 | el límite de actividad; "sin energía", "¡Quedan dos minutos de energía!" where that is what it means |
| 暴走 | perder el control, "está fuera de control" |
| 精神汚染 | contaminación mental |
| 起動, 発進, 出撃 | activación, ¡Lanzamiento! / ¡Eva, despegue!, salir a combatir |
| プログレッシブ・ナイフ, パレットライフル (ガン), ポジトロンライフル, ソニックグレイブ, スマッシュホーク, ハンドバズーカ | el Cuchillo Progresivo, el Rifle de Paletas, el Rifle de Positrones, la Lanza Sónica, el Hacha Demoledora, la Bazuca de Mano |
| ＮＮ爆雷, Ｎ２ | la mina N2, N2 |
| ロンギヌスの槍, 槍 | la Lanza de Longinus, la Lanza |
| 人類補完計画 | el Proyecto de Complementación Humana; 補完 alone: la Complementación |
| Ｓ２機関, コア, ＬＣＬ | el Motor S2, el núcleo, el LCL |
| セカンドインパクト, サードインパクト | el Segundo Impacto, el Tercer Impacto |
| 裏死海文書, マルドゥック機関 | los Manuscritos Secretos del Mar Muerto, el Instituto Marduk |
| アダム, リリス, リリン | Adán, Lilith, los Lilim |
| 国連軍, 戦略自衛隊 (戦自) | las fuerzas de la ONU, las Fuerzas Estratégicas de Autodefensa |
| 総員第一種戦闘配置 | "¡Todo el personal, a sus puestos de combate, nivel uno!" |
| パターン青 | "¡Patrón azul!" |
| エヴァシリーズ, 量産機 | la Serie Eva, las unidades de producción en masa |
| 第壱中学校 | la Primera Secundaria de Tokio-3 |
| ディラックの海, 虚数回路 | el Mar de Dirac, circuito imaginario |
| 模擬体, 第２実験場 | cuerpo de simulación, Segunda Sala de Pruebas |
| Ａ－１７, 特例５８２ | Orden A-17, Orden Especial 582 |
| 巨大シールド (Ramiel) | taladro gigante |
| 中破, 大破 | Daño medio, Daño grave |

**Famous lines** should sound the way fans know them: 「逃げちゃダメだ」 "No debo huir." 「あなたは死なないわ、私が守るもの」 "Tú no vas a morir. Yo te protegeré." 「笑えばいいと思うよ」 "Creo que basta con que sonrías." 「私が死んでも代わりはいるもの」 "Si muero, hay quien me reemplace." 「知らない天井だ」 "Un techo desconocido."

## This game
| Japanese | Spanish |
|---|---|
| 学校, 補習, 試験, メンタルケア, 予習, 個人授業, 筋力トレーニング, ダンス, スカッシュ, 弓道, 座禅, 合気道 | Escuela, Clases extra, Exámenes, Cuidado mental, Preparar clases, Clase particular, Pesas, Baile, Squash, Arquería, Zazen, Aikido |
| 絵画・演奏, 美術鑑賞, 遊園地, 海水浴, 映画館, シンクロテスト, 戦闘シミュレーション, 休息, 外出, 看病, 入院 | Pintura y música, Museo de arte, Parque de diversiones, Playa, Cine, Prueba de sincronización, Simulación de combate, Descanso, Salida, Atención médica, Hospital |
| 知識, 知能, 身体能力, 反射能力, 精神防壁, 感受能力, 好奇心, 責任感, 協調性, 自意識, モラル, フェロモン, 疲労 | Conocimiento, Inteligencia, Fuerza, Reflejos, Voluntad, Empatía, Curiosidad, Deber, Cooperación, Ego, Moral, Encanto, Fatiga |
| 知力, 体力, 精神, 感性 | Intelecto, Cuerpo, Mente, Sensibilidad |
| 保護者代理, 教育係 | tutor (legal), instructor |
| Status, Talk, Goods, Costume, Town, Schedule, System | Estado, Hablar, Objetos, Ropa, Ciudad, Agenda, Sistema |
| セーブ, ロード, セーブデータ | guardar, cargar, partida guardada |
| 三佐への昇進, 昇段試験, 小テスト, 体力測定 | ascenso a mayor, examen de grado, prueba corta, prueba de aptitud física |
| 期末試験, 一学期, 二学期, 三学期, 終業式, 修了式, 通知表 | exámenes finales, primer, segundo, tercer trimestre, ceremonia de cierre, fin de curso, boleta de calificaciones |
| 体育祭, 文化祭, 修学旅行, 水泳大会, 三者面談 | festival deportivo, festival cultural, viaje escolar, competencia de natación, reunión con el tutor |
| 夏祭り, 七夕, ひな祭り, 初詣, 年賀状 | festival de verano, Tanabata, Festival de las Muñecas, la primera visita del año al santuario, tarjetas de Año Nuevo |
| 大吉, 中吉, 吉, 凶 | gran fortuna, fortuna media, buena fortuna, mala fortuna |
| メイドコマンドー☆みゆき プロフェッサーＤの逆襲 | Maid Commando ☆ Miyuki: El contraataque del Profesor D |
| チャイニーズエンジェル鈴々 (劇場版) | Chinese Angel Lingling (: La película) |
| ゲーマーズ, アニメイト, 東急ハンズ, マツモトキヨシ, TSUTAYA, スフィアバレー, ビッグアップルズ・ダイナー | Gamers, Animate, Tokyu Hands, Matsumoto Kiyoshi, Tsutaya, Sphere Valley, Big Apple's Diner |
| でじこ, ぷちこ, うさだ, 蘭花, デ・ジ・キャラット, ギャラクシーエンジェル (ＧＡ) | Dejiko, Puchiko, Usada, Ranpha, Di Gi Charat, Galaxy Angel |
| コミックマーケット, コミケ, 同人誌, サークル | Comic Market, el Comiket, doujinshi, círculo |
| 少年α | Shonen Alpha |
| 海の家 | el puesto de la playa |
| わんぱくランド, ふれあい動物園, 新熱海海水浴場 | Travesuralandia, el Zoológico Interactivo, la playa de Nueva Atami |
| 風紀委員, 職員室 | encargado de disciplina, sala de profesores |
| 福音戦隊エヴァンゲリオン, 新世紀戦隊エヴァレンジャー, 怪人サキエル | Escuadrón Evangelio Evangelion, Escuadrón del Nuevo Siglo Evaranger, el monstruo Sachiel |
| 振袖, 年越しそば, 除夜の鐘, お雑煮 | furisode, soba de fin de año, las campanadas de Año Nuevo, sopa ozoni |
| ラ・ビ・アン・ローズ, 三バカ | Rabi en Rose, los tres chiflados |
| 銭湯, 温泉 | baño público, aguas termales |

Food and customs keep the names anime fans know: ramen, takoyaki, yakisoba, oden, bento, yukata, manga, cosplay. 巫女 is "sacerdotisa", おみくじ is "papelito de la suerte", 円 is "yen, yenes". Songs: "A Cruel Angel's Thesis" and "Soul's Refrain" keep these names.
