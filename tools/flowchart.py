"""The flowchart of both stories, for the Album menu. Writes data/flowchart.json, and ui_text.py takes its titles.

A chapter is one page: its scenes in the order they come, read like a text. `a|b` are two ways the story can go; they
stand below each other. ROUTES has the chapters whose lines cross, with a place [column, row] for each scene and its
lines written out. ANY has the scenes that come by chance, and ENDINGS the endings by what decides them.

  python3 tools/flowchart.py

A scene is { script, title, pictures, from, to, angel, how, when }: `title` is the id of its text, `pictures` are the album's
of it, `from` and `to` the days it can come (none for what the player starts or what comes by chance), `angel` marks a
battle, `how` is the text that says what it needs, and `when` is what to set to play it on its own. A line is [scene, scene, side it leaves, side it enters, row]: a line that
goes on in a lower row runs through the gap above that row. The days were read from the scripts (eventcheck00 and 01),
from the dates in rules.json, and from whole campaigns that played by themselves.
"""
import json
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / 'data'
COLUMNS = 4

# script: (first day, last day or None, title)
SCENES = {
    # Rei
    'scr_ea001': ((4, 2), None, 'レイとの出会い'),
    'scr_ea002': ((4, 10), None, '新学年'),
    'scr_ea003': ((4, 24), None, '遠足の前日'),
    'scr_ea004': ((5, 1), (5, 6), '第三使徒サキエル'),
    'scr_ea005': ((5, 8), None, 'シンジの転入'),
    'scr_ea006': ((5, 22), (5, 26), '第四使徒シャムシエル'),
    'scr_ea007': ((5, 27), None, 'シンジの家出'),
    'scr_ea008': ((6, 7), None, '新しいＩＤカード'),
    'scr_ea009': ((6, 8), None, 'ＩＤカードを渡す'),
    'scr_ea010': ((6, 12), (6, 16), '第五使徒ラミエル'),
    'scr_ea011': ((6, 19), None, '進路相談'),
    'scr_ea012': ((6, 26), (7, 1), '第六使徒ガギエル'),
    'scr_la001': ((7, 3), None, 'レイと登校'),
    'scr_ea014': ((7, 7), None, '七夕'),
    'scr_ea015': ((7, 10), None, '期末試験'),
    'scr_ea016': ((7, 14), None, '水泳大会'),
    'scr_ea017': ((7, 19), None, '終業式'),
    'scr_ea070': ((7, 19), None, '通知表'),
    'scr_ea018': ((7, 21), None, '夏休みの補習'),
    'scr_ea019': ((8, 5), None, '第七使徒イスラフェル'),
    'scr_ea020': ((8, 7), None, 'ミサトの家へお迎え'),
    'scr_ea021': ((8, 11), None, 'イスラフェルへの反撃'),
    'scr_ea022': (None, None, '夏のコミケ'),
    'scr_ea023': ((8, 19), None, '夏祭り'),
    'scr_ea091': ((8, 19), None, '夏祭りの帰り道'),
    'scr_ea024': ((9, 1), None, '二学期'),
    'scr_ea025': ((9, 11), (9, 13), '第八使徒サンダルフォン'),
    'scr_ea027': ((9, 13), None, '修学旅行'),
    'scr_ea026': ((9, 12), (9, 15), '温泉'),
    'scr_ea028': ((9, 25), (9, 29), '第九使徒マトリエル'),
    'scr_ea029': ((10, 7), None, '体育祭'),
    'scr_ea030': ((10, 16), (10, 20), '第十使徒サハクィエル'),
    'scr_ea030e': ((10, 16), (10, 20), '屋台でラーメン'),
    'scr_ea031': ((10, 30), None, '劇の台本'),
    'scr_ea032': ((11, 3), None, '文化祭'),
    'scr_ea033': ((11, 6), (11, 11), '第十一使徒イロウル'),
    'scr_ea034': ((11, 14), None, '零号機の暴走'),
    'scr_ea035': ((11, 15), None, 'お母さんみたい'),
    'scr_ea067': ((11, 23), None, '手作りクッキー'),
    'scr_ea036': ((11, 27), (12, 2), '第十二使徒レリエル'),
    'scr_la002': ((11, 27), (12, 2), 'シンジの病室'),
    'scr_la003': ((12, 11), None, '教室の騒ぎ'),
    'scr_ea038': ((12, 21), None, '極秘の訓練'),
    'scr_ea039': ((12, 23), None, '「ありがとう」'),
    'scr_ea040': ((12, 24), None, 'クリスマスイブ'),
    'scr_ea042': (None, None, '冬のコミケ'),
    'scr_ea043': ((12, 31), None, '年越しそば'),
    'scr_ea044': ((1, 1), None, '初詣'),
    'scr_ea086': ((1, 1), None, '年賀状'),
    'scr_ea045': ((1, 9), None, '三学期'),
    'scr_ea046': ((1, 12), None, '第十三使徒バルディエル'),
    'scr_ea047': ((1, 13), None, 'エヴァを降りるシンジ'),
    'scr_ea048': ((1, 15), None, '第十四使徒ゼルエル'),
    'scr_ea049': ((1, 15), None, '入院したレイ'),
    'scr_ea050': ((2, 13), None, 'シンジの帰還'),
    'scr_ea051': ((2, 14), None, 'バレンタインデー'),
    'scr_ea052': ((2, 19), (2, 24), '第十五使徒アラエル'),
    'scr_ea054': ((3, 14), None, 'ホワイトデー'),
    'scr_ea055': ((3, 23), None, '修了式'),
    'scr_ea056': ((3, 24), None, '第十六使徒アルミサエル'),
    'scr_ea057': ((3, 25), None, '失われた記憶'),
    'scr_ea058': ((3, 27), None, 'ターミナルドグマ'),
    'scr_ea059': ((3, 28), None, 'フィフスチルドレン'),
    'scr_ea062': ((3, 30), None, '最後の別れ'),
    'scr_ea060': ((3, 30), None, '最後の使者カヲル'),
    'scr_ea061': ((3, 30), None, '人類補完計画'),
    'scr_ea063': (None, None, '海で救助'),
    'scr_ea064': (None, None, '流されたビキニ'),
    'scr_ea065': (None, None, 'レイとサンオイル'),
    'scr_ea066': (None, None, 'バカンスの帰り道'),
    'scr_ea068': (None, None, '通りがかりの結婚式'),
    'scr_ea069': (None, None, '買い物中のミサト'),
    'scr_ea071': (None, None, 'レイの家出'),
    'scr_ea072': (None, None, '「可愛い」'),
    'scr_ea073': (None, None, '触れた手'),
    'scr_ea075': (None, None, '買い食い'),
    'scr_ea078a': (None, None, '肩たたき'),
    'scr_ea078b': (None, None, 'お針子'),
    'scr_ea078c': (None, None, '抱きつき'),
    'scr_ea079': (None, None, '好みのタイプ'),
    'scr_ea082': (None, None, '行ってみたい場所'),
    'scr_ea083': (None, None, '学校の話'),
    'scr_ea084': (None, None, '物思いにふけるレイ'),
    'scr_ea089': (None, None, '街での出会い'),
    'scr_ea090': (None, None, 'けがの手当て'),
    'scr_ea092': (None, None, 'あーんして'),
    'scr_ea093': (None, None, '銭湯'),
    'scr_ea094': (None, None, '映画館で居眠り'),
    'scr_ea095': (None, None, '映画館の出来事'),
    'scr_ea096': (None, None, 'アニマルワールド'),
    'scr_ea097': (None, None, 'スリルワールド'),
    'scr_ea098': (None, None, 'ファンタジーワールド'),
    'scr_ea099': (None, None, 'アスレチックワールド'),
    # Asuka
    'scr_es001': ((6, 10), None, 'アスカの保護者'),
    'scr_es002': ((6, 24), None, '来日の知らせ'),
    'scr_es003': ((6, 25), None, 'アスカのお迎え'),
    'scr_es004': ((6, 25), None, 'アスカとの出会い'),
    'scr_es004a': ((6, 25), None, '第六使徒ガギエル'),
    'scr_es004b': ((6, 25), None, 'これからよろしく'),
    'scr_es005': ((7, 3), None, '学校に転入'),
    'scr_es006': ((7, 7), None, '七夕'),
    'scr_es008': ((7, 10), None, '期末試験'),
    'scr_es007': ((7, 14), None, '水泳大会'),
    'scr_es009': ((7, 19), None, '終業式'),
    'scr_es053': ((7, 19), None, '通知表'),
    'scr_es010': ((7, 24), None, '夏休みの補習'),
    'scr_es011': ((8, 5), None, '第七使徒イスラフェル'),
    'scr_es012': ((8, 5), None, 'ユニゾン作戦'),
    'scr_es013': ((8, 7), None, '特別訓練'),
    'scr_es014': ((8, 8), None, '訓練の見学'),
    'scr_es015': ((8, 8), None, '逃げ出したアスカ'),
    'scr_es016': ((8, 10), None, '二人きりの夜'),
    'scr_es017': ((8, 11), None, 'イスラフェルへの反撃'),
    'scr_es018': (None, None, '夏のコミケ'),
    'scr_es019': ((8, 19), None, '夏祭り'),
    'scr_es020': ((8, 19), None, '夏祭りの帰り道'),
    'scr_es021': ((9, 1), None, '二学期'),
    'scr_es022': ((9, 2), None, 'ショッピング'),
    'scr_es023': ((9, 5), None, 'プールサイド'),
    'scr_es024': ((9, 11), (9, 13), '第八使徒サンダルフォン'),
    'scr_es026': ((9, 13), None, '修学旅行'),
    'scr_es025': ((9, 14), (9, 15), '温泉'),
    'scr_es027': ((9, 25), (9, 29), 'ネルフの迷路'),
    'scr_es028': ((9, 25), (9, 29), '停電'),
    'scr_es029': ((9, 25), (9, 29), '第九使徒マトリエル'),
    'scr_es030': ((10, 7), None, '体育祭'),
    'scr_es031': ((10, 10), None, 'ハーモニクステスト'),
    'scr_es032': ((10, 12), None, 'ミサトの昇進祝い'),
    'scr_es033': ((10, 16), (10, 20), '第十使徒サハクィエル'),
    'scr_es034': ((10, 16), (10, 20), '屋台でラーメン'),
    'scr_es035': ((10, 23), None, '授業で作ったもの'),
    'scr_es036': ((10, 30), None, '劇の配役'),
    'scr_es037': ((11, 3), None, '文化祭'),
    'scr_es038': ((11, 6), (11, 11), '模擬体の実験'),
    'scr_es039': ((11, 6), (11, 11), '第十一使徒イロウル'),
    'scr_es040': ((11, 14), None, '零号機の暴走'),
    'scr_es041': ((11, 16), None, 'デートの頼み'),
    'scr_es042': ((11, 17), None, 'デートの朝'),
    'scr_es043': ((11, 17), None, 'ファーストキス'),
    'scr_es044': ((11, 25), None, 'シンジのシンクロ率'),
    'scr_es045': ((11, 27), (12, 2), '第十二使徒レリエル'),
    'scr_es046': ((11, 27), (12, 2), 'ディラックの海'),
    'scr_es047': ((11, 27), (12, 2), 'シンジの意識回復'),
    'scr_es049': ((12, 11), None, '夫婦喧嘩'),
    'scr_es050': ((12, 16), None, '加持とミサト'),
    'scr_es051': ((12, 21), None, '丘の上のヒカリ'),
    'scr_es054': ((12, 24), None, 'クリスマスイブ'),
    'scr_es056': (None, None, '冬のコミケ'),
    'scr_es057': ((12, 31), None, '年越しそば'),
    'scr_es058': ((1, 1), None, '初詣'),
    'scr_es059': ((1, 1), None, '年賀状'),
    'scr_es062': ((1, 12), None, '第十三使徒バルディエル'),
    'scr_es063': ((1, 13), None, 'エヴァを降りるシンジ'),
    'scr_es064': ((1, 15), None, '第十四使徒ゼルエル'),
    'scr_es065': ((2, 13), None, 'シンジの帰還'),
    'scr_es067': ((2, 13), None, '継母の電話'),
    'scr_es066': ((2, 13), None, '加持の話'),
    'scr_es068': ((2, 14), None, 'バレンタインデー'),
    'scr_es069': ((2, 23), None, '第十五使徒アラエル'),
    'scr_es070': ((2, 23), None, 'うずくまるアスカ'),
    'scr_es071': ((2, 24), None, '帰らないアスカ'),
    'scr_es073': ((3, 14), None, 'ホワイトデー'),
    'scr_es076': ((3, 24), None, '第十六使徒アルミサエル'),
    'scr_es077': ((3, 25), None, 'アスカの失踪'),
    'scr_es078': ((3, 28), None, 'アスカ発見'),
    'scr_es079': ((3, 29), None, 'フィフスチルドレン'),
    'scr_es080': ((3, 30), None, '最後の使者カヲル'),
    'scr_es081': ((3, 30), None, '最後の言葉'),
    'scr_es082': ((3, 30), None, '目覚める弐号機'),
    'scr_es083': ((3, 30), None, '人類補完計画'),
    'scr_es084': ((3, 29), None, '補完のない世界'),
    'scr_es100': (None, None, '海辺のお弁当'),
    'scr_es101': (None, None, '海辺のナンパ'),
    'scr_es102': (None, None, 'アスカとサンオイル'),
    'scr_es103': (None, None, '遊園地の出来事１'),
    'scr_es104': (None, None, '遊園地の出来事２'),
    'scr_es105': (None, None, '迷子'),
    'scr_es106': (None, None, '映画館の出来事１'),
    'scr_es107': (None, None, '映画館の出来事２'),
    'scr_es108': (None, None, '映画館の出来事３'),
    'scr_es109': (None, None, '街でミサトと'),
    'scr_es110': (None, None, '公園でゴミ拾い'),
    'scr_es111': (None, None, '街での出会い'),
    'scr_es112': (None, None, '街でミサトと加持１'),
    'scr_es113': (None, None, '街でミサトと加持２'),
    'scr_es114': (None, None, 'アスカの将来'),
    'scr_es116': (None, None, '学校帰りの寄り道１'),
    'scr_es117': (None, None, '学校帰りの寄り道２'),
    'scr_es118': (None, None, '物思いにふけるアスカ'),
    'scr_es119': (None, None, '銭湯'),
    'scr_es120': (None, None, '「可愛い」'),
    'scr_es121': (None, None, '学校の怪談'),
    'scr_es122': (None, None, '好みのタイプ'),
    'scr_es123': (None, None, 'バカンスの帰り道'),
    'scr_es124': (None, None, '帰り道'),
    # both
    'e085': (None, None, '冷蔵庫のビール'),
    'e076': (None, None, 'ウインドーショッピング'),
    'a002_injured': (None, None, '学校でけが'),
}
ANGELS = """scr_ea004 scr_ea006 scr_ea010 scr_ea012 scr_ea019 scr_ea021 scr_ea025 scr_ea028 scr_ea030 scr_ea033 scr_ea036
    scr_ea046 scr_ea048 scr_ea052 scr_ea056 scr_ea060 scr_es004a scr_es011 scr_es017 scr_es024 scr_es029 scr_es033 scr_es039
    scr_es045 scr_es062 scr_es064 scr_es069 scr_es076 scr_es080""".split()

# What a scene needs, where the story can go more than one way.
HOW = {
    'scr_ea027': '使徒が９月１３日に来た場合',
    'scr_ea026': '使徒が９月１１日か１２日に来た場合',
    'scr_es026': '使徒が９月１３日に来た場合',
    'scr_es025': '使徒が９月１１日か１２日に来た場合',
    'scr_ea022': '７月２日から８月６日までにアニメイトでカタログを買い、街へ行く',
    'scr_es018': '７月２日から８月６日までにアニメイトでカタログを買い、街へ行く',
    'scr_ea042': '１２月３日から２４日までにアニメイトでカタログを買い、街へ行く',
    'scr_es056': '１２月３日から２４日までにアニメイトでカタログを買い、街へ行く',
    'scr_ea030e': 'レイが重傷を負わなかった場合',
    'scr_es066': '丘の上でヒカリと話し、加持と親しい場合',
    'scr_es077': 'アスカの精神が２００に届かない場合',
    'scr_es081': 'アスカが失踪した場合',
    'scr_es084': '加持の話を聞き、アスカに一番好かれている場合',
    'scr_da37': 'シンジと一番親しく、協調性が２５０以上',
    'scr_da38': 'シンジと一番親しく、協調性が２５０未満',
    'scr_da39': 'ゲンドウと一番親しく、協調性が２５０以上',
    'scr_da40': 'ゲンドウと一番親しく、協調性が２５０未満',
    'scr_ds28': 'シンジと一番親しい',
    'scr_ds27': '加持と一番親しい',
    'scr_da33': 'ほとんどのエンディングの後、一番好かれていて、協調性が２５０以上',
    'scr_da34': 'ほとんどのエンディングの後、一番好かれていて、協調性が２５０未満',
    'scr_da35': '不良のエンディングの後、一番好かれている場合',
    'scr_da36': 'アニメ好きのエンディングの後、一番好かれている場合',
    'scr_ds23': 'ほとんどのエンディングの後、一番好かれていて、協調性が２５０以上',
    'scr_ds24': 'ほとんどのエンディングの後、一番好かれていて、協調性が２５０未満',
    'scr_ds25': 'アニメ好きのエンディングの後、一番好かれている場合',
    'scr_ds26': '「補完のない世界」の後',
    # for all of a group
    'fan': 'アニメ好きになった場合',
    'rough': '不良になった場合',
    'other': 'ほかのエンディングに当てはまらない場合',
    'pc': 'エンディングの音声の設定がPC版で、この能力が一番高い場合',
    'pc_d023': 'エンディングの音声の設定がPC版で、不良になった場合',
    'pc_d025': 'エンディングの音声の設定がPC版で、協調性が３００以上の場合',
}

# (name of the page, its scenes in order). `4-5` are its months.
ROUTES = {
    'rei': [
        ('4-5', 'ea001 ea002 ea003 ea004 ea005 ea006 ea007'),
        ('6-7', 'ea008 ea009 ea010 ea011 ea012 la001 ea014 ea015 ea016 ea017 ea070 ea018'),
        ('8-9', 'ea019 ea020 ea021 ea022 ea023 ea091 ea024 ea025 ea027|ea026 ea028'),
        ('10-11', 'ea029 ea030 ea030e ea031 ea032 ea033 ea034 ea035 ea067 ea036 la002'),
        ('12-1', 'la003 ea038 ea039 ea040 ea042 ea043 ea044 ea086 ea045 ea046 ea047 ea048 ea049'),
        ('2-3', 'ea050 ea051 ea052 ea054 ea055 ea056 ea057 ea058 ea059 ea062 ea060 ea061'),
    ],
    'asuka': [
        ('6-7', 'es001 es002 es003 es004 es004a es004b es005 es006 es008 es007 es009 es053 es010'),
        ('8-8', 'es011 es012 es013 es014 es015 es016 es017 es018 es019 es020'),
        ('9-9', 'es021 es022 es023 es024 es026|es025 es027 es028 es029'),
        ('10-10', 'es030 es031 es032 es033 es034 es035 es036'),
        ('11-11', 'es037 es038 es039 es040 es041 es042 es043 es044 es045 es046 es047'),
        ('12-1', 'es049 es050 es051 es054 es056 es057 es058 es059 es062 es063 es064'),
        ('2-2', 'es065 es067 es066 es068 es069 es070 es071'),
        ('3-3', {
            'at': {
                'es073': (0, 0), 'es076': (1, 0), 'es077': (2, 0), 'es078': (3, 0),
                'es079': (1, 1),
                'es084': (0, 2), 'es080': (1, 2), 'es081': (2, 2), 'es082': (3, 2),
                'ds26': (0, 3), 'es083': (3, 3),
            },
            'lines': [
                'es073 es076 right left', 'es076 es077 right left', 'es077 es078 right left', 'es076 es079 bottom top',
                'es078 es079 bottom right', 'es078 es083 right right', 'es079 es084 left top', 'es079 es080 bottom top',
                'es080 es081 right left', 'es081 es082 right left', 'es082 es083 bottom top', 'es084 ds26 bottom top',
            ],
        }),
    ],
}
ANY = {
    'rei': """ea075 ea078a ea078b ea078c ea079 ea072 ea082 ea083 ea084 ea073 ea071 ea090 ea092 ea068 ea069 ea089 ea093
        ea063 ea064 ea065 ea096 ea097 ea098 ea099 ea094 ea095 ea066 e085 e076 a002_injured""",
    'asuka': """es120 es122 es114 es118 es121 es116 es117 es124 es110 es109 es112 es113 es111 es119 es100 es101 es102 es103
        es104 es105 es106 es107 es108 es123 e085 e076 a002_injured""",
}
ENDINGS = {
    'rei': [
        [('with', 'da37 da38 da39 da40'), ('wits', 'da01 da02 da03 da04 da05'), ('body', 'da06 da07 da08 da09 da10'),
         ('empathy', 'da11 da12 da13 da14 da15'), ('morals', 'da16 da17 da18 da19 da20')],
        [('charm', 'da21 da22 da23 da24 da25 da30'), ('fan', 'da26 da27 da32'), ('rough', 'da28 da29'), ('other', 'da31'),
         ('wedding', 'da34 da33 da35 da36')],
        [('pc.strength', 'pc_d001 pc_d002 pc_d003 pc_d004'), ('pc.knowledge', 'pc_d007 pc_d008'), ('pc.moral', 'pc_d009 pc_d012'),
         ('pc.beauty', 'pc_d014 pc_d015 pc_d016'), ('pc.sense', 'pc_d019'), ('pc.mood', 'pc_d023 pc_d025')],
    ],
    'asuka': [
        [('with', 'ds28 ds27'), ('wits', 'ds01 ds02 ds03'), ('body', 'ds04 ds05 ds06'), ('empathy', 'ds07 ds09'), ('will', 'ds08'),
         ('morals', 'ds10 ds11 ds12')],
        [('charm', 'ds13 ds14 ds15 ds20'), ('fan', 'ds16 ds17 ds22'), ('rough', 'ds18 ds19'), ('other', 'ds21'),
         ('wedding', 'ds23 ds24 ds25 ds26')],
    ],
}
GROUPS = {
    'with': '一番親しい人', 'wits': '知識と知能', 'body': '身体能力と反射能力', 'empathy': '感受能力', 'will': '精神防壁', 'morals': 'モラル', 'charm': 'フェロモン',
    'fan': 'アニメ好き', 'rough': '不良', 'other': 'その他', 'wedding': '結婚式',
    'pc.strength': 'PC版 身体', 'pc.knowledge': 'PC版 知識', 'pc.moral': 'PC版 モラル', 'pc.beauty': 'PC版 フェロモン', 'pc.sense': 'PC版 感受能力',
    'pc.mood': 'PC版 その他',
}


# What a scene needs before it, where it would end at once without: something that happened, her abilities, a
# word she was taught, or the day.
# `from` starts it after its first lines, which let it come only on one day in twenty. For the scenes that the album has,
# replays.json knows this already.
CUTE = {'stats': {4: 120, 5: 120, 8: 120, 11: 100, 15: 80}, 'from': 7}  # her best mood
NEEDS = {
    'scr_ea008': {'stats': {15: 80}}, 'scr_ea011': {'flags': {62: 1}}, 'scr_ea018': {'flags': {107: 1}},
    'scr_ea050': {'flags': {63: 1}}, 'scr_ea054': {'flags': {5: 1}}, 'scr_ea072': CUTE, 'scr_ea082': {'stats': {8: 150}, 'words': [{'word': 56, 'path': [4, 0]}]},
    'scr_es051': {'flags': {238: 1}}, 'scr_es065': {'flags': {219: 1}}, 'scr_es111': {'date': [10, 10]},
    'scr_es114': {'stats': {11: 300}}, 'scr_es120': CUTE, 'scr_es121': {'from': 16}, 'a002_injured': {'flags': {101: 1}},
}

PICTURES = {}
for _entries in json.loads((DATA / 'album.json').read_text()).values():
    for _entry in _entries:
        if _entry.get('picture') and _entry.get('script'):
            PICTURES.setdefault(_entry['script'], []).append(_entry['picture'])


def full(name):
    """scr_ea001 for ea001; the scenes that both have are called as they are."""
    return name if name in SCENES or name.startswith('pc_') else f'scr_{name}'


def scene(name, group=''):
    script = full(name)
    how = next((key for key in (script, group, group.split('.')[0]) if key in HOW), None)
    pictures = PICTURES.get(script)
    first, last, _ = SCENES.get(script, (None, None, None))
    return {k: v for k, v in {
        'script': script, 'title': f'ui:flow.{script}' if script in SCENES else f'album:{pictures[0]}', 'pictures': pictures,
        'from': first and list(first), 'to': last and list(last), 'angel': script in ANGELS or None, 'how': how and f'ui:flow.how.{how}',
        'when': NEEDS.get(script),
    }.items() if v is not None}


def chain(names):
    """Scenes one after another in rows of COLUMNS, and the lines between them."""
    at, lines = {}, []
    column = row = deepest = 0
    before = []
    for step in names.split():
        ways = step.split('|')
        if column == COLUMNS:
            column, row = 0, deepest + 1
        for i, name in enumerate(ways):
            at[name] = (column, row + i)
            deepest = max(deepest, row + i)
            lines += [(a, name, 'right', 'left', row) for a in before]
        before = ways
        column += 1
    return at, lines


def chapter(name, content):
    if isinstance(content, str):
        at, lines = chain(content)
    else:
        at = content['at']
        lines = [(*line.split(), None) for line in content['lines']]
    order = list(at)
    return {
        'name': name,
        'scenes': [{**scene(n), 'at': list(place)} for n, place in at.items()],
        'lines': [[order.index(a), order.index(b), out, into] + ([row] if at[b][0] <= at[a][0] and row is not None else []) for a, b, out, into, row in lines],
    }


def pages(girl):
    result = [chapter(*page) for page in ROUTES[girl]]
    result.append({'name': 'any', 'scenes': [scene(n) for n in ANY[girl].split()]})
    for n, groups in enumerate(ENDINGS[girl], 1):
        result.append({'name': f'end.{n}', 'groups': [{'name': name, 'scenes': [scene(n, name) for n in names.split()]} for name, names in groups]})
    return result


PAGES = {
    '4-5': '4～5月', '6-7': '6～7月', '8-9': '8～9月', '10-11': '10～11月', '12-1': '12～1月', '2-3': '2～3月',
    '8-8': '8月', '9-9': '9月', '10-10': '10月', '11-11': '11月', '2-2': '2月', '3-3': '3月',
    'any': '日常', 'end.1': 'ED 1', 'end.2': 'ED 2', 'end.3': 'ED 3',
}
TEXTS = {
    **{f'flow.page.{name}': title for name, title in PAGES.items()},
    **{f'flow.{script}': title for script, (_, _, title) in SCENES.items()},
    **{f'flow.how.{script}': how for script, how in HOW.items()},
    **{f'flow.group.{name}': title for name, title in GROUPS.items()},
}


def main():
    chart = {girl: pages(girl) for girl in ROUTES}
    (DATA / 'flowchart.json').write_text(json.dumps(chart, ensure_ascii=False, separators=(',', ':')))
    for girl, chapters in chart.items():
        count = [sum(len(group['scenes']) for group in page.get('groups', [page])) for page in chapters]
        print(f'{girl}: {sum(count)} scenes on {len(count)} pages')


if __name__ == '__main__':
    main()
