"""The scenes that only the PC version has, written in the PS2 script language. Its endings are in pc_endings.py.

The Japanese is what the voices say, not a translation of the Russian text. Lines the PC version
leaves without a voice are marked `unvoiced`, and their wording is ours.
Rei's lines are on the PS2 disc, unused, so they play from there. The protagonist's are PC-only.
"""

# One picture per PS2 mood, in the lists the PS2 scenes use for the same PC portraits.
# e085 only plays in mood 9 (delinquent), so the ninth picture is the one that shows.
CALM = ['fa000', 'fa012', 'fa012', 'fa012', 'fa005', 'fa005', 'fa019', 'fa026', 'fa040', 'fa033']
SMIRK = ['fa000', 'fa013', 'fa013', 'fa013', 'fa006', 'fa006', 'fa020', 'fa027', 'fa041', 'fa034']
TONGUE = ['fa001', 'fa014', 'fa014', 'fa014', 'fa007', 'fa007', 'fa021', 'fa028', 'fa042', 'fa035']
STARTLED = ['fa003', 'fa017', 'fa017', 'fa017', 'fa010', 'fa010', 'fa024', 'fa031', 'fa045', 'fa038']
DOWN = ['fa002', 'fa015', 'fa015', 'fa015', 'fa008', 'fa008', 'fa022', 'fa029', 'fa043', 'fa036']
SHY = ['fa000', 'fa055', 'fa055', 'fa055', 'fa060', 'fa060', 'fa055', 'fa056', 'fa060', 'fa057']
HURT = ['fa004', 'fa018', 'fa018', 'fa018', 'fa011', 'fa011', 'fa025', 'fa032', 'fa046', 'fa039']

SEEN, SHOPPED = 400, 401  # new game flags; the PS2 scripts stop at 310
ASKED_AFTER, WISH, WISHED = 402, 403, 404  # school scene seen; how the wish ended (0 none); which item
SOCIABLE, IN_LOVE, INJURED, DELINQUENT, OTAKU = 2, 6, 8, 9, 10
SHINJI_AT_SCHOOL = 101  # a PS2 flag
SE_CROWD = 71  # se006

# Instructions the PS2 language lacks. Its own stop at 0x9f.
OURS = {
    0xa0: 'v',   # register: 1 if there is something she wants and room for it; the item goes to register 16
    0xa1: 'v',   # 1 shows the item in register 16 with its name and price, 0 puts it away
    0xa2: 'v',   # register: 1 if there is money for the item in register 16
    0xa3: 'vv',  # flag, register: keep a register's value in a flag
    0xa4: 'a',   # go there unless the DS script is chosen (ds_scenes.py)
    0xa5: 'vv',  # a film of the DS battle view's map (ds_scenes.py)
}
SE_FRIDGE, SE_SLAP, SE_GULP = 110, 111, 158  # se044, se045, se090
MORALS, FAVOUR = 10, 15


def player(text, voice=None):
    return ([(0x1c, f'pc_{voice}')] if voice else []) + [(0x0a, f'\\1「{text}」'), (0x0b,)]


def rei(text, face, voice=None):
    speak = [(0x1c, voice)] if voice else []  # a PS2 recording's name; the compiler looks up its number
    return [(0x14, 3, 3, face), *speak, (0x0a, f'綾波「{text}」'), (0x0b,), (0x16,)]


def narrate(text, voice=None):
    return ([(0x1c, voice)] if voice else []) + [(0x0a, text), (0x0b,)]


def pupil(name, text, face, voice=None):
    return [(0x13, 3, 3, face), *([(0x1c, voice)] if voice else []), (0x0a, f'{name}「{text}」'), (0x0b,)]


def result(morals, favour):
    """Morals change on screen; favour changes silently, as in the PS2 scenes."""
    return [(0x0c,), (0x25,), (0x63,), (0x64, MORALS, 0, morals, morals), (0x39, 1),
            (0x63,), (0x64, FAVOUR, 0, favour, favour), (0x65,), (0x00,)]


# A string in the last place of a jump or choice is a label; ('label', name) marks one.
E085 = [
    (0x4f, SEEN, 1), (0x12, 3, 20, 310), (0x09,),
    *player('うん、何か喉が渇いたな', 'v085001'),
    *player('レイ、何か冷たいものあるかい？', 'v085002'),
    *rei('…冷蔵庫', CALM, 'v085003'),
    *player('勝手にもらうよ', 'v085004'),
    (0x1b, SE_FRIDGE, 0),
    *rei('あっ…', STARTLED, 'v085005'),
    (0x22, 128, 200), (0x23, 0, 'ac030'),
    *player('こ、これは…', 'v085006'),
    (0x3c,), (0x3b, 125, 140),
    (0x3d, 0, '叱る', 'scold'), (0x3d, 1, '理解を示す', 'understand'), (0x3d, 2, '飲む', 'drink'),
    (0x3e, -1, -1),

    ('label', 'scold'),
    (0x1b, SE_SLAP, 0),
    *narrate('ゴツンッ！'),  # unvoiced
    *rei('痛い…', HURT, 'v085007'),
    *player('ほら、中学生が酒なんて飲んでいいと思ってるのか！？', 'v085008'),
    *rei('…思ってる', CALM, 'v085009'),
    *player('な、なに！？もう一度言ってみろ！', 'v085010'),
    *rei('…何でもない', CALM, 'v085011'),
    *player('なに！？', 'v085012'),
    *rei('…ごめんなさい', TONGUE, 'v085013'),
    *result(morals=1, favour=-1),

    ('label', 'understand'),
    *player('まあ、レイも思春期だしな…', 'v085014'),
    *rei('…', HURT),  # unvoiced
    *player('酒がいいとは言えないけど、まあ、いろいろなことに興味を持つのはいいことだ', 'v085016'),
    *player('特にレイの場合はね', 'v085017'),
    *rei('…三尉', STARTLED, 'v085018'),
    *player('ん？', 'v085019'),
    *rei('…意外と話せる', SMIRK, 'v085020'),
    *result(morals=-1, favour=1),

    ('label', 'drink'),
    *player('レイ、気が利くじゃないか。ビールを用意しておくなんて', 'v085021'),
    *rei('えっ…', STARTLED, 'v085022'),
    *player('それじゃあ、遠慮なく', 'v085023'),
    (0x25,), (0x1b, SE_GULP, 0),
    *narrate('ゴクッ、ゴクッ、ゴクッ…'),  # unvoiced
    *narrate('あっという間に缶を飲み干した。'),  # unvoiced
    *player('ああ～っ！', 'v085024'),
    *rei('それ、私の…', HURT, 'v085025'),
    *player('おっ、なんだ、まさかレイのだったのか？', 'v085026'),
    *rei('…', CALM),  # unvoiced
    *result(morals=-1, favour=-1),
]

# An album extra. The PC version cuts it short when her fourth line would need more sociability; this is the full talk.
E013 = [
    (0x45, 'ROOM', 1, 1), (0x12, 3, 20, 310), (0x09,),
    *player('今日の学校はどうだった？', 'v013001'),
    *rei('弐号機パイロットが来たわ', CALM, 'v013002'),
    *player('ああ、アスカ君も転入してきたんだ。友達になれるといいね', 'v013003'),
    *rei('同じようなこと言ってた', CALM, 'v013004'),
    *player('アスカ君が？', 'v013005'),
    *rei('その方が、都合がいいって', CALM, 'v013006'),
    (0x0c,), (0x18, 40, 0), (0x00,),
]

# The shop window: Rei stops in front of something she wants.
E076 = [
    (0x12, 3, 20, 310), (0x0d, 'h004'), (0x17, 40), (0x1b, SE_CROWD, 1), (0x09,),
    *player('あれ、いつの間にかレイがいない。隣を歩いていたはずなのに', 'v076001'),
    *narrate('振り返ると、レイは店のショーウインドウをじっと見つめていた。'),  # unvoiced
    *player('レイ、どうしたんだい？', 'v076002'),
    *rei('あれ…', SHY, 'v076003'),
    (0xa1, 1),
    *narrate('レイが指さしたのは、ショーウインドウの中の\\iだった。'),  # unvoiced, two PC lines
    *player('気に入ったの？', 'v076004'),
    *rei('…', SHY),  # unvoiced
    *narrate('レイはうなずいて、真剣な目で僕を見た。'),  # unvoiced
    *player('（これは、おねだりされているんだろうか？）', 'v076006'),
    (0x3c,), (0x3b, 455, 200),
    (0x3d, 0, '買ってあげる', 'buy'), (0x3d, 1, '甘やかさない', 'refuse'),
    (0x3e, -1, -1),

    ('label', 'buy'),
    *player('よし、買ってあげよう', 'v076007'),
    *rei('…本当？', SHY, 'v076008'),
    *player('ほんとさ', 'v076009'),
    (0xa2, 0), (0x4b, 0, 0, 0, 'poor'),
    # Item 77 is the swimsuit, which she only wears at the sea; the PC version leaves it out here too.
    (0x4b, 16, 3, 70, 'thing'), (0x4b, 16, 5, 85, 'thing'), (0x4b, 16, 0, 77, 'thing'),

    (0x4f, WISH, 1),
    (0x7a, 16), (0x78, 16), (0x77, 16), (0x39, 1), (0xa1, 0),
    *narrate('僕たちは店に入り、レイは服のサイズを合わせた。', 'v076010'),
    *narrate('出来上がった服をうれしそうに受け取ると、うちに帰り着くまで、ずっと抱きしめたままでいた。'),
    (0x04, 'home'),

    ('label', 'thing'),
    (0x4f, WISH, 2),
    *narrate('僕は店に入り、目当てのものを買って、レイに手渡した。', 'pc_v076017'),
    (0x7a, 16), (0x78, 16), (0x77, 16), (0x39, 1), (0xa1, 0),
    *rei('…うれしい', SMIRK, 'v076018'),
    *player('よっぽど欲しかったんだな', 'v076019'),
    *rei('あの…', SMIRK, 'v076020'),
    *player('なんだい？', 'v076021'),
    *rei('開けても…いい？', SMIRK, 'v076022'),
    *player('ここで？うちまで待てないのかい？', 'v076023'),
    *rei('…じゃあ、早く帰りましょ', SHY, 'v076024'),
    *narrate('レイは僕の手を取って、引っぱるように歩き出した。'),  # unvoiced
    (0x04, 'home'),

    ('label', 'poor'),
    (0x4f, WISH, 3),
    *narrate('\\iの値段は\\4円…。僕の財布には、\\3円しか入っていない。'),  # unvoiced, two PC lines
    *player('買ってあげたいんだけど、今手持ちのお金が少ないんだ', 'v076029'),
    *rei('…別にいいの', CALM, 'v076030'),
    *player('本当に？', 'v076031'),
    *rei('…ええ', CALM, 'v076032'),
    (0xa1, 0),
    # unvoiced
    *narrate('そうは言っても、レイはやっぱり欲しかったようだ。帰り道、彼女はひと言も口をきかなかった。'),
    (0x04, 'home'),

    ('label', 'refuse'),
    (0x4f, WISH, 4),
    *player('まあ、頑張ってお小遣いをためるんだね', 'v076038'),
    *rei('別にいいの。見てただけ', CALM, 'v076039'),
    *player('それじゃ、帰ろうか', 'v076040'),
    *rei('…', DOWN),  # unvoiced
    (0xa1, 0),

    ('label', 'home'),
    (0xa3, WISHED, 16), (0x0c,), (0x1e,), (0x18, 40, 0), (0x00,),
]

WEARABLE = [70, 71, 72, 73, 74, 75, 76, 78, 79, 80, 81, 82, 83, 84, 85]

# Back home, when he sits down to plan the week. Ends with 1 in register 0 if she changed clothes,
# since the PC version then goes back to the room instead of on to the schedule.
E076_HOME = [
    (0x50, 0, WISH), (0x50, 16, WISHED), (0x4f, WISH, 0), (0x12, 3, 20, 310),
    (0x4b, 0, 0, 2, 'thing'), (0x4b, 0, 0, 3, 'poor'), (0x4b, 0, 0, 4, 'refused'),

    (0x55, 0), (0x4c, 16, 0, 0, 'end'),  # she already has it on
    (0x09,),
    *player('それじゃあ、来週のスケジュールを…レイ？', 'v076011'),
    *rei('…待って', SHY, 'v076012'),
    *player('なんだい？', 'v076013'),
    *rei('ちょっと待ってて', SHY, 'v076014'),
    *narrate('そう言うと、レイは足早に部屋の奥へ入っていった。'),  # unvoiced
    *narrate('…数分後。'),  # unvoiced
    (0x05, 'wear:0'),
    *rei('お待たせ', SHY, 'v076015'),
    *rei('一番に見てもらいたかったの…', SHY, 'v076016'),
    # The PS2 has something to say about each outfit; the PC version goes on to the same lines.
    *[line for item in WEARABLE for line in
      [(0x4b, 16, 1, item, f'not {item}'), (0x05, f'wear:{item}'), (0x04, 'worn'), ('label', f'not {item}')]],
    ('label', 'worn'), (0x0c,), (0x47, 0, 1), (0x00,),

    ('label', 'thing'),
    (0x09,),
    *player('それじゃあ、来週のスケジュールを…レイ？', 'v076011'),
    *narrate('家に帰るなり、レイは\\iの包みを開けはじめていた。'),  # unvoiced
    *player('レイ、聞いてる？', 'v076025'),
    *rei('三尉…', SHY, 'v076026'),
    *player('ん、なに？', 'v076027'),
    *rei('ありがとう…。私、大切にするわ…', SMIRK, 'v076028'),
    (0x04, 'end'),

    ('label', 'poor'),
    (0x09,),
    *player('それじゃあ、来週のスケジュールを…レイ？', 'v076011'),
    *rei('…', DOWN),  # unvoiced
    *player('聞いてる？', 'v076034'),
    *rei('あっ、はい', CALM, 'v076035'),
    *player('何考えてたの？', 'v076036'),
    *rei('別に…別に何も考えてない…', DOWN, 'v076037'),
    (0x04, 'end'),

    ('label', 'refused'),
    (0x09,),
    *player('それじゃあ、来週のスケジュールを…レイ？', 'v076011'),
    *rei('…', DOWN),  # unvoiced
    *player('聞いてる？', 'v076034'),
    *rei('…', DOWN),  # unvoiced
    *player('何か言いたいことがあったら…', 'v076044'),
    *rei('…聞こえてます', DOWN, 'v076045'),

    ('label', 'end'), (0x0c,), (0x47, 0, 0), (0x00,),
]

# A school day while she is injured: Hikari or Shinji asks after her, once. All voiced on the PS2 disc.
REI_HURT = 'fa026'
A002 = [
    (0x3f,), (0x40, 0, 'hikari'), (0x40, 1, 'shinji'), (0x43, 2),

    ('label', 'hikari'),
    (0x4f, ASKED_AFTER, 1),
    *pupil('ヒカリ', '綾波さん、ケガの方は大丈夫？', 'fh003', 'v311056'),
    *pupil('綾波', '大丈夫だから、気にしないで', REI_HURT, 'v311057'),
    *pupil('ヒカリ', 'ならいいんだけど、不自由なことがあったら言ってね', 'fh003', 'v311058'),
    *pupil('ヒカリ', '鈴原もこき使っていいから', 'fh004', 'v311059'),
    *pupil('トウジ', 'なんでワシやねん！', 'ff002', 'v311060'),
    (0x16,), (0x00,),

    ('label', 'shinji'),
    (0x50, 0, SHINJI_AT_SCHOOL), (0x4b, 0, 1, 1, 'nobody'),
    (0x4f, ASKED_AFTER, 1),
    *pupil('シンジ', '綾波、大丈夫？', 'fb011', 'v311061'),
    *pupil('綾波', '何が？', REI_HURT, 'v311062'),
    *pupil('シンジ', 'あっ、何がって、そのケガのことに決まってるじゃないか', 'fb011', 'v311063'),
    *pupil('シンジ', '本当に、何か困ったことがあったら声をかけてよ', 'fb010', 'v311064'),
    *pupil('綾波', '気にしないで。慣れてるもの', REI_HURT, 'v311065'),
    *pupil('シンジ', '気にしないでって言われても、そんなわけにもいかないよ', 'fb003', 'v311066'),
    *pupil('綾波', '…', REI_HURT),  # unvoiced
    ('label', 'nobody'), (0x16,), (0x00,),
]

SCENES = {'e085': E085, 'e013': E013, 'e076': E076, 'e076_home': E076_HOME, 'a002_injured': A002}

# Where e085 comes in: the PC version plays it on the way back from the shops on a Sunday,
# if she is in the delinquent mood and it has not been seen. Shopping resets each morning.
MORNING = [(0x4f, SHOPPED, 0)]                       # start of `sunday`
SHOPS = [(0x4f, SHOPPED, 1)]                         # start of `scr_ta_main`
RETURN = [                                           # `sunday_loop`, before her command menu opens
    (0x50, 0, SHOPPED), (0x4b, 0, 1, 1, 'skip'),
    (0x50, 0, SEEN), (0x4b, 0, 1, 0, 'skip'),
    (0x59, 0), (0x4b, 0, 1, DELINQUENT, 'skip'),
    (0x05, 'e085:0'), (0x04, 'sunday_loop:0'),
    ('label', 'skip'),
]

# Where e076 comes in: on the way into town, one time in ten, if she is sociable, in love or an otaku,
# her morals are 50 or less and no wish is waiting for its scene at home. It takes the place of the trip.
WINDOW = [                                           # `scr_ta_main`, before the picture fades in
    (0x59, 0), (0x4b, 0, 0, SOCIABLE, 'mood'), (0x4b, 0, 0, IN_LOVE, 'mood'), (0x4b, 0, 1, OTAKU, 'skip'),
    ('label', 'mood'),
    (0x50, 0, WISH), (0x4b, 0, 1, 0, 'skip'),
    (0x52, 0, MORALS), (0x4b, 0, 5, 50, 'skip'),
    (0x5f, 10, 'chance'), (0x04, 'skip'),
    ('label', 'chance'),
    (0xa0, 0), (0x4b, 0, 0, 0, 'skip'),
    (0x05, 'e076:0'), (0x00,),
    ('label', 'skip'),
]
SCHEDULE = [                                         # start of `sa_inputsch`
    (0x50, 0, WISH), (0x4b, 0, 0, 0, 'skip'),
    (0x05, 'e076_home:0'), (0x4b, 0, 0, 1, 'sunday_loop:0'),
    ('label', 'skip'),
]
SCHOOL = [                                           # `sa_sch`, after the other chance meetings
    (0x59, 0), (0x4b, 0, 1, INJURED, 'skip'),
    (0x50, 0, ASKED_AFTER), (0x4b, 0, 1, 0, 'skip'),
    (0x05, 'a002_injured:0'),
    ('label', 'skip'),
]
