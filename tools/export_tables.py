"""The data tables of the PS2 and DS programs, as JSON. compile_master.py runs this and adds the text to ja.json.

  items.json       113 items: the PS2's 111, and the DS costumes of Nia (Rei) and Yoko (Asuka)
  rules.json       for each girl: starting stats, moods, outfits, shops, gifts she wishes for, event dates;
                   how Rei's furnished room picks its picture; the lines the DS recorded again
  endings.json     every ending, and the rules that choose one: the PS2's with the DS's, and the PC's
  album.json       the pictures of each album section, and the extras
  mentalcare.json  the words Rei knows, and the questions she asks about others
  talk.json        her phone messages about learned words
  quiz.json        the DS quiz: its 63 rounds, levels, contestants and their lines (text: lang/ja-quiz.json)

Text ids: item:N.short|name|text, stat:N, album:PICTURE, word:N (one spelling per line, the first is shown),
question:NODE, choice:LIST.N and choice:LIST.N.word, answer:LIST, talk:N.M.her|you, quiz:...
In answers and messages {said} is the word in question and {topicN} the choice made at step N.
"""
import datetime
import json
import re
import struct
from difflib import get_close_matches
from pathlib import Path

import nds_images as nds
import pc_endings
from decode_scd import Archive

ROOT = Path(__file__).resolve().parent.parent
GIRLS = 'rei', 'asuka'
NIA, YOKO = 111, 112             # the new items: the DS has them in place of items 85 and 89
REPLACED = {85: NIA, 89: YOKO}
STATS = 24


class Program:
    """A game program's data, by address."""

    def __init__(self, data, segments):
        self.data, self.segments = data, segments

    def at(self, address):
        for start, size, offset in self.segments:
            if start <= address < start + size:
                return address - start + offset
        return None

    def read(self, form, address, count=1):
        return struct.unpack_from(f'<{count}{form}', self.data, self.at(address))

    def u32(self, address):
        return self.read('I', address)[0]

    def text(self, address):
        if not address:
            return None
        start = self.at(address)
        return self.data[start:self.data.index(b'\0', start)].decode('cp932')

    def until(self, address, end):
        """Numbers up to `end`."""
        out = []
        while (n := self.read('i', address + 4 * len(out))[0]) != end:
            out.append(n)
        return out

    def shorts(self, address):
        """Numbers up to the first -1."""
        out = []
        while (n := self.read('h', address + 2 * len(out))[0]) >= 0:
            out.append(n)
        return out


def ps2_program():
    data = (ROOT / 'work/ps2/SLPM_653.34').read_bytes()
    table, count = struct.unpack_from('<I', data, 28)[0], struct.unpack_from('<H', data, 44)[0]
    heads = [struct.unpack_from('<8I', data, table + 32 * i) for i in range(count)]
    return Program(data, [(h[2], h[4], h[1]) for h in heads if h[0] == 1])


def ds_program():
    data = (ROOT / 'work/nds/game.nds').read_bytes()
    offset, _, start, size = struct.unpack_from('<4I', data, 0x20)
    return Program(data, [(start, size, offset)])


PS2, DS = ps2_program(), ds_program()
ds_at = 0x2000000 - 0x4000  # DS tables were found by their place in the ROM; add this for the address


def spoken(text):
    """The program's own codes for names and chosen words."""
    text = text.replace('%sp', '{surname}').replace('%s0', '{said}')
    text = re.sub(r'%s([1-6])', r'{topic\1}', text)
    assert '%' not in text, text
    return text


# --- items, outfits, shops ----------------------------------------------------------

def items(strings, revised):
    out = {}

    def add(n, kind, short, name, text, price, stats, icon):
        out[n] = {'for': ('rei', 'asuka', 'both')[kind], 'price': price,
                  'stats': [list(stats[i:i + 2]) for i in range(0, 8, 2) if stats[i] >= 0], 'icon': icon}
        strings.update({f'item:{n}.short': short, f'item:{n}.name': name, f'item:{n}.text': text})

    for n in range(111):
        at = 0x21b440 + 28 * n
        kind, short, name, text, price = PS2.read('i', at, 5)
        add(n, kind, *map(PS2.text, (short, name, text)), price, PS2.read('b', at + 20, 8), ['itm_icn', n])
    for n in range(111):
        at = ds_at + 0x111ce4 + 28 * n
        short, name, text, _, price = DS.read('i', at, 5)
        short, name, text = map(DS.text, (short, name, text))
        if n in REPLACED:
            girl = 0 if REPLACED[n] == NIA else 1
            add(REPLACED[n], girl, short, name, text, price, DS.read('b', at + 20, 8), [f'ds_item{n:03}'])
            continue
        assert price == out[n]['price'], n
        for part, line in zip(('short', 'name', 'text'), (short, name, text)):
            if line != strings[f'item:{n}.{part}']:
                revised[f'item:{n}.{part}'] = line
    return out


def outfits(girl, listed):
    """{outfit number: its item, and her picture in it for moods 1-11}. Where the game has no picture of her in
    that mood it shows her usual one, and `own` leaves the mood out."""
    out = {}
    worn = PS2.read('h', (0x2163d0, 0x216420)[girl], 40)
    worn = worn[:worn.index(-2)]
    for n in range(1, len(worn)):
        pointers = PS2.read('I', 0x215920 + 0x554 * girl + 44 * (n - 1), 11)
        names = [PS2.text(p) for p in pointers]
        if None in names or worn[n] < 0 and n > 16:
            continue
        out[n] = {'item': worn[n] if worn[n] >= 0 else None, 'pictures': [name.lstrip('!').lower() for name in names],
                  'own': [mood for mood, name in enumerate(names, 1) if name[0] != '!']}
    # The new costumes: the DS drew one picture of Nia, and three of Yoko in the pattern of the costume it replaced.
    otaku = 10
    if girl == 0:
        out[32] = {'item': NIA, 'pictures': ['ds_body312'] * 11, 'own': [otaku]}
    else:
        old = out[23]
        assert old['item'] == 89
        kinds = sorted(set(old['pictures']))
        new = dict(zip(kinds, ('ds_body121', 'ds_body122', 'ds_body123')))
        out[24] = {'item': YOKO, 'pictures': [new[p] for p in old['pictures']], 'own': old['own']}
    assert {o['item'] for o in out.values()} - {None} <= set(listed)
    return out


SHOPS = 'hand', 'game', 'matk', 'tsut', 'anim', 'sphi', 'dinr', 'event', 'belongings', 'outfits'


def shops(girl):
    out = {}
    for shop, name in enumerate(SHOPS[:8]):
        lists = [PS2.shorts(p) for p in PS2.read('I', 0x21b380 + 96 * girl + 12 * shop, 3)]
        assert (len(set(map(tuple, lists))) == 1) == (name != 'anim'), name
        out[name] = lists if name == 'anim' else lists[0]
    out['game'].append((NIA, YOKO)[girl])
    return out


# The anime shop's stock changes for the comic markets: [stock, month, first day, last day], otherwise 0.
ANIME_SHOP = [[1, 7, 2, 31], [1, 8, 1, 6], [2, 12, 3, 24]]


def moods():
    """In the order the game tries them: [mood, [[stat, least, most]...], needs the otaku flag, needs energy]."""
    out, at = [], 0x216520
    while (mood := PS2.read('b', at)[0]) > 0:
        tests = []
        entry = {'mood': mood, 'stats': tests}
        values = PS2.read('h', at + 2, 48)
        for i in range(0, 48, 3):
            stat, least, most = values[i:i + 3]
            if stat < 0 or not (stat or least or most):
                break
            if stat == 0x200:
                entry['flag'] = {'rei': 2, 'asuka': 211}
            elif stat == 0x100:
                entry['rested'] = True
            else:
                tests.append([stat, least, most])
        out.append(entry)
        at += 0x62
    return out


# --- event dates --------------------------------------------------------------------

def dates(girl):
    """The fixed dates, as [group, event, month, day], and the ones a new game draws: each event gets one of its
    `days` by chance, which is saved with the game. A drawn date is looked up before the fixed ones."""
    january, november = [list(PS2.read('B', at, count)) for at, count in ((0x215890, 18), (0x2158a8, 12))]
    table, count = ((0x2178f0, 12), (0x2179f0, 6))[girl]
    moving = [PS2.read('b', table + 6 * n, 6) for n in range(count)]
    drawn = []
    for group, event, month, day, spread, kind in moving:
        if kind == 0:
            days = days_from(month, day, spread)
        elif kind == 1:  # five days after the second event's first possible day, so it never really moves
            days = days_from(moving[1][2], moving[1][3] + 5, 1)
        else:
            days = [[month, day] for day in (january if kind == 2 else november)]
        drawn.append({'event': [group, event], 'days': days})
    fixed, at = [], (0x217940, 0x217a20)[girl]
    while (row := PS2.read('b', at, 4))[0] >= 0:
        fixed.append(list(row))
        at += 4
    return {'fixed': fixed, 'drawn': drawn}


def days_from(month, day, count):
    """The game counts on into the next month."""
    first = datetime.date(2023, month, 1) + datetime.timedelta(day - 1)
    return [[d.month, d.day] for d in (first + datetime.timedelta(n) for n in range(count))]


# What the schedule knows about days (CDayCheck, 0x1ad1d0). A free day starts as rest, a Saturday as the sync test.
CALENDAR = {
    'holidays': [[4, 29], [5, 3], [5, 4], [5, 5], [7, 20], [9, 15], [9, 23], [10, 9], [11, 3], [11, 4], [11, 23],
                 [1, 1], [1, 8], [2, 11], [2, 12], [3, 20]],
    'vacations': [[[4, 1], [4, 9]], [[7, 20], [8, 31]], [[12, 24], [12, 31]], [[1, 1], [1, 8]], [[3, 24], [3, 31]]],
    'usual': {'weekday': 0, 'vacation': 20, 'saturday': 17, 'holiday': 20},
    'marked': [[12, 24], [2, 14], [3, 14]],
    'sick': [22, 23],  # offered besides the others in mood 7
}


def activities(girl):
    """What can be chosen on each kind of day, in the order of the menu."""
    kinds = 'weekday', 'vacation', 'saturday', 'holiday'
    return {kind: PS2.until(0x24aef0 + 256 * girl + 64 * k, 24) for k, kind in enumerate(kinds)}


def rules(listed):
    out = {}
    clothes = {}
    for g, girl in enumerate(GIRLS):
        stock = shops(g)
        clothes[girl] = stock['sphi']
        out[girl] = {
            'stats': [list(PS2.read('h', 0x216460 + 96 * g + 4 * n, 2)) for n in range(STATS)],
            'outfits': outfits(g, listed), 'shops': stock, 'dates': dates(g), 'activities': activities(g)}
    stock = out['rei']['shops']
    out['moods'] = moods()       # the first that fits, otherwise 1
    out['sick'] = {'mood': 7, 'stat': 12, 'over': 22}  # comes before all others: tired beyond her limit
    out['anime_shop'] = ANIME_SHOP
    out['calendar'] = CALENDAR
    # The PC's wish (0xa0): in love she wants clothes, as an otaku anime goods, otherwise any of the three. Never
    # what she owns; when she owns it all, the next list. Asuka has no such scene.
    dresses = [n for n in clothes['rei'] if n >= 70]
    out['wish'] = {'6': [dresses], '10': [stock['anim'][0]], '2': [clothes['rei'], stock['tsut'], stock['hand']]}
    # Her room, once furnished: ay_bg + wallpaper, carpet, curtain, each 0 (none) to 3. The sheets are drawn on top.
    out['room'] = {'asuka': 'h002', 'rei': 'ay_bg', 'wall': [92, 93, 94], 'floor': [101, 102, 103],
                   'curtain': [95, 96, 97], 'bed': [98, 99, 100]}
    return out


# --- endings ------------------------------------------------------------------------

def ending_rules(at, ds_row):
    """First match wins. `highest` has a letter for stats 0-11: 1 = the highest of all is one of these,
    2 = and the highest of the rest is one of these, * = either, x = neither. `least` is for stats 0-11, 19, 20."""
    out = []
    while PS2.read('B', at)[0] != 255:
        out.append(ending_rule(PS2, at))
        at += 72
    out.insert(2, ending_rule(DS, ds_at + ds_row))  # the DS puts its own third
    return out


def ending_rule(program, at):
    number, mood = program.read('b', at, 2)
    highest = program.data[program.at(at + 2):program.at(at + 14)].decode('ascii')
    least = {str(stat): n for stat, n in zip((*range(12), 19, 20), program.read('i', at + 16, 14)) if n >= 0}
    assert set(highest) <= set('12*x'), highest
    return {'ending': number + 1, 'mood': mood, 'highest': highest, 'least': least}


# The PC's choice of the same job endings, for the option "endings: PC". Its numbers fit under the PS2's limit of
# 500 as they are. Strength and knowledge are the mean of two PS2 stats. The otaku and delinquent endings have the
# PS2's conditions, because those two counters run differently on the PC. (Shinji's, Gendo's and the weddings are
# chosen in the scripts.)
PC_RULES = {
    'stats': {'strength': [2, 3], 'knowledge': [0, 1], 'will': [4], 'beauty': [11], 'social': [8], 'moral': [10], 'sense': [5]},
    'rows': [
        {'if': [['mood', '=', 10], [19, '>=', 150], ['sense', '<', 'beauty']], 'ending': 26},
        {'if': [['mood', '=', 10], [19, '>=', 150]], 'ending': 27},
        {'if': [['mood', '=', 9], [20, '>=', 50], ['sense', '<', 'beauty']], 'ending': 'pc_d023'},
        {'if': [['mood', '=', 9], [20, '>=', 50]], 'ending': 29},
        {'if': [['social', '>=', 300], ['knowledge', '<=', 180], ['will', '>', 200]], 'ending': 'pc_d025'},
    ],
    # The highest of these five picks the row (the first when equal); will and social over 200 pick the column:
    # both, only will, only social, neither.
    'columns': {'will': 200, 'social': 200},
    'highest': {'strength': ['pc_d001', 'pc_d002', 'pc_d003', 'pc_d004'], 'knowledge': [2, 3, 'pc_d007', 'pc_d008'],
                'moral': ['pc_d009', 16, 17, 'pc_d012'], 'beauty': [21, 'pc_d014', 'pc_d015', 'pc_d016'],
                'sense': [11, 12, 'pc_d019', 15]},
}


def endings(groups):
    """Everything about endings but their album pictures."""
    out = {}
    for girl, mark in zip(GIRLS, ('da', 'ds')):
        scripts = sorted(name for group in (girl, 'extra') for name in groups[group] if re.fullmatch(rf'scr_{mark}\d\d', name))
        out[girl] = {'scripts': scripts}
    out['rei']['rules'] = ending_rules(0x2169c0, 0x113ce8)
    out['asuka']['rules'] = ending_rules(0x2172c0, 0x113670)
    out['pc'] = {'scripts': sorted(name for name in groups['extra'] if name.startswith('pc_d')), 'rules': PC_RULES}
    for girl, mark in zip(GIRLS, ('da', 'ds')):
        for rule in out[girl]['rules']:
            assert f'scr_{mark}{rule["ending"]:02}' in out[girl]['scripts'], rule
    return out


# --- album --------------------------------------------------------------------------

# The DS gives its album pictures titles. It numbers the little animated scenes 390-402 (Asuka) and 440-455 (Rei).
DS_SCENES = dict(zip([*range(390, 398), *range(399, 403)],
                     ('ae019', 'ae021', 'ae022', 'ae024', 'ae028', 'ae030', 'ae032', 'ae034', 'ae041', 'ae042', 'ae052', 'ae059')))
DS_SCENES |= {440 + n: f'am{n:03}' for n in (0, 1, 3, 8, 9)} | {452 + n: f'am{44 + n:03}' for n in range(4)}
# Pictures only the PS2 album has. These titles are ours, after the DS's.
OUR_TITLES = {'ab062': '最後の別れ７', 'ab063': '最後の別れ８', 'ab065': '最後の別れ９', 'ab067': '最後の別れ１０',
              'ab070': '最後の別れ１１', 'am002': 'エントリープラグをこじ開ける', 'ae102': 'ひとりでお昼ごはん'}


def album(strings, groups, maps):
    lists, at = [], 0x21c070
    for pointer in PS2.read('I', at, 4):
        names = []
        for n in PS2.shorts(pointer):
            entry = PS2.at(0x253a10 + 8 * n) + 1  # the first byte is the folder
            names.append(PS2.data[entry:PS2.data.index(b'\0', entry)].decode('ascii'))
        lists.append(names)
    rei_ends, asuka_ends, rei, asuka = lists

    titles, at = {}, ds_at + 0x70a28
    for _ in range(4):
        while (picture := DS.read('i', at)[0]) >= 0:
            name = DS_SCENES.get(picture) or maps['pictures'][str(picture)] or f'ds_bg{picture}'
            titles[name] = DS.text(DS.u32(at + 4))
            at += 8
        at += 8
    # What the DS adds, where the DS album has it.
    rei_ends.insert(rei_ends.index('ad030') + 1, 'ds_bg108')
    asuka_ends.insert(asuka_ends.index('ed021') + 1, 'ds_bg195')
    rei.insert(0, 'ab045')
    assert not set(titles) - {name for names in lists for name in names}
    titles |= OUR_TITLES

    places = {}
    for route, scripts in groups.items():
        for name, ops in scripts.items():
            for op in ops:
                for arg in op.args:
                    if isinstance(arg, str):
                        places.setdefault(arg.lower(), name)
    out = {}
    for section, names in zip(('rei_endings', 'asuka_endings', 'rei', 'asuka'), lists):
        out[section] = [{'picture': name, 'script': places.get(name)} for name in names]
        strings.update({f'album:{name}': titles[name] for name in names})
    # Only the PC has these: its own scene of Asuka's arrival, in Rei's room without a picture, and 14 endings.
    out['extras'] = [{'picture': None, 'script': 'e013'}]
    out['extras'] += [{'picture': f'pc_{name}', 'script': f'pc_{name}'} for name in pc_endings.TITLES]
    out['extras'] += [{'picture': None, 'movie': name} for name in MOVIES]
    strings['album:e013'] = 'アスカ、来日'
    strings.update({f'album:{name}': title for name, title in MOVIES.items()})
    strings.update({f'album:pc_{name}': title for name, title in pc_endings.TITLES.items()})
    return out


MOVIES = {'eva_op': 'オープニング（PS2版）', 'ds_op': 'オープニング（DS版）', 'staff': 'スタッフロール（PS2版）'}  # no script plays the last one


# --- word lessons and messages --------------------------------------------------------

ROOT_LIST, FAMILY = 0x21b0a0, 0x264910
BY_MOOD = {0x264fe8: 0x21a280, 0x264958: 0x21a1e0, 0x264950: 0x21a140}  # no question: she answers by her mood
FAMILY_ANSWERS = 0x219ee0, 0x219eec
# Rei's PC voices for these questions are on the PS2 disc, unused. {question: voice}
SAME_WORDS = {'あなたの感想は？': 3, 'その人はあなたにとって何？': 5, '男の人？女の人？': 6, 'どんな人？': 7, '何で知ったの？': 9,
              '好きなのね？': 10, 'どんな有名人？': 11, '何のスポーツ？': 14, 'どんな選手？': 15, '何をしている人？': 16,
              'その人、男？女？': 17, '動物？': 19, 'どんなもの？': 23, 'それはあなたにとって何？': 24, 'どうつかうの？': 26,
              'どれくらい好き？': 28, 'なにが必要？': 30, '痛い？': 31, 'どんなスポーツ？': 32, '何が大切？': 33,
              'どんな所？': 34, 'あなたにとってそこは何？': 35}
# The same question in the PC's words, for the option "voices: PC": {question: (voice, words)}
OTHER_WORDS = {'そういうのが好きなの？': (4, 'そういうの好き？'), 'あなたとはどんな関係なの？': (8, 'あなたとは、どんな関係？'),
               'どうして有名なの？': (12, '有名なのは、なぜ？'), 'どう思ってるの？': (13, 'あなたは、どう思うの？'),
               'あなたはその人をどう思ってるの？': (18, 'あなたは、その人のこと好き？'), 'どこにいるの？': (20, 'いるのはどこ？'),
               '怖くはない？': (21, '怖い？'), 'どんな感じなの？': (22, 'どんな感じ？'), 'いつ使うの？': (25, '使うのはいつ？'),
               'どんな仕事なの？': (29, 'どんな仕事？')}


def mental_care(strings, words, voice_number):
    """`words` are the 99 topics as the DS writes them."""
    spellings, at = {}, 0x217b00
    while (topic := PS2.u32(at)):
        # The table writes some long vowels with a minus sign.
        spellings.setdefault(topic, []).append(re.sub('(?<=[ァ-ヶ])－', 'ー', PS2.text(PS2.u32(at + 4))))
        at += 8
    assert sum(map(len, spellings.values())) == 93
    for n in range(1, 100):
        known = spellings.setdefault(n, [])
        if n != 31:  # shown when it is offered, except that the DS renamed the station the PS2 talks about
            known.insert(0, words[n])
        strings[f'word:{n}'] = '\n'.join(dict.fromkeys([*known, words[n]]))

    lists, nodes = {}, {}

    def read_list(at):
        if at in lists:
            return lists[at]
        lists[at] = n = len(lists)
        entry = tables[n] = {'choices': []}
        k = 0
        while (choice := PS2.u32(at)):
            word, child = PS2.u32(at + 4), PS2.u32(at + 8)
            strings[f'choice:{n}.{k}'] = PS2.text(choice)
            if word:
                strings[f'choice:{n}.{k}.word'] = PS2.text(word)
            entry['choices'].append(read_node(child) if child else None)
            at, k = at + 12, k + 1
        if (answer := PS2.u32(at + 4)):
            strings[f'answer:{n}'] = spoken(PS2.text(answer))
            entry['answer'] = True
        assert ('answer' in entry) == (None in entry['choices']), n
        return n

    def read_node(at):
        if at in nodes:
            return nodes[at]
        nodes[at] = n = len(nodes)
        if at in BY_MOOD:
            replies = [spoken(PS2.text(PS2.u32(BY_MOOD[at] + 12 * mood))) for mood in range(12)]
            strings.update({f'answer:mood{n}.{mood}': text for mood, text in enumerate(replies)})
            questions[n] = {'mood': True}
            return n
        question = PS2.text(PS2.u32(at))
        strings[f'question:{n}'] = question
        node = questions[n] = {'list': read_list(PS2.u32(at + 4))}
        if question in SAME_WORDS:
            node['voice'] = voice_number[f'v317{SAME_WORDS[question]:03}']
            used.add(question)
        elif question in OTHER_WORDS:
            number, wording = OTHER_WORDS[question]
            node['pc_voice'] = voice_number[f'v317{number:03}']
            strings[f'question:{n}@pc'] = wording
            used.add(question)
        if at == FAMILY:  # asked the first time in mood 5, she does not ask back
            for k, address in enumerate(FAMILY_ANSWERS):
                strings[f'answer:family.{k}'] = PS2.text(PS2.u32(address))
            node['family'] = {'mood': 5, 'favour': 100}
        return n

    tables, questions, used = {}, {}, set()
    strings['question:root'] = '“{said}”'
    root = read_list(ROOT_LIST)
    assert root == 0 and used == set(SAME_WORDS) | set(OTHER_WORDS), (set(SAME_WORDS) | set(OTHER_WORDS)) - used
    return {'topics': 99, 'typed': sorted(spellings), 'root': root, 'lists': tables, 'questions': questions}


def talk(strings):
    """32 patterns of word category; the first that fits is used. Each has a pair of messages for five groups of moods."""
    out, at = [], 0x257470
    while True:
        pattern = list(PS2.read('b', at, 6))
        columns = PS2.u32(at + 8)
        if not columns:
            break
        n = len(out)
        for m, pair in enumerate(PS2.read('I', columns, 5)):
            assert PS2.u32(pair) and not PS2.u32(pair + 8), (n, m)
            for who, text in zip(('her', 'you'), PS2.read('I', pair, 2)):
                strings[f'talk:{n}.{m}.{who}'] = spoken(PS2.text(text))
        out.append(pattern)
        at += 12
    return {'column': list(PS2.read('i', 0x2551d0, 12)), 'patterns': out}


# --- the DS quiz ----------------------------------------------------------------------

# What the host says, and when.
HOST = {'title': 2170, 'start': 2171, 'quit': 2185, 'round': 2173, 'members': 2174, 'go': 2172, 'pick': 2175, 'question': 2181,
        'right': 2176, 'wrong': 2177, 'pass': 2178, 'clear': 2179, 'time_up': 2180, 'won': 2182, 'lost': 2183,
        'again': 2184, 'prize': 2186, 'bye': 2187}
CONTESTANTS = 'shinji', 'rei', 'asuka', 'misato', 'ritsuko', 'kaji', 'gendo', 'kaworu'


def quiz(strings, maps):
    rounds = json.loads((ROOT / 'work/data/ds_quiz.json').read_text())
    genres = []
    for g in range(7):
        start, normal, ordered = DS.read('h', ds_at + 0x11a808 + 6 * g, 3)
        strings[f'quiz:genre.{g}'] = DS.text(DS.u32(ds_at + 0x119fe8 + 4 * g))
        genres.append({'rounds': [start, normal], 'order': [start + normal, ordered]})
    for r, entry in enumerate(rounds):
        strings[f'quiz:{r}.intro'] = entry['intro']
        for q, question in enumerate(entry['questions']):
            strings[f'quiz:{r}.{q}.topic'] = question['topic']
            strings[f'quiz:{r}.{q}.q'] = question['question']
            strings.update({f'quiz:{r}.{q}.{c}': choice for c, choice in enumerate(question['choices'])})

    levels, at = [], ds_at + 0x11ba0c
    while (first := DS.read('B', at)[0]) != 0xff:
        penalty, seconds = DS.read('B', at + 1)[0], DS.read('H', at + 2)[0]
        rest = DS.u32(at + 4)
        levels.append({'players': first >> 4, 'right': first & 15, 'pass': penalty, 'seconds': seconds,
                       'members': [n - 1 for n in range(1, 9) if rest >> n & 1], 'genres': [g for g in range(7) if rest >> 16 + g & 1],
                       'order': bool(rest >> 31)})
        at += 8

    doing = []
    for n in range(22):
        awake, text = DS.read('I', ds_at + 0x11b500 + 8 * n, 2)
        strings[f'quiz:doing.{n}'] = DS.text(text)
        doing.append(awake)

    members, lines = {}, []
    faces, voices = maps['faces'], maps['voices']
    for m, who in enumerate(CONTESTANTS, 1):
        at = ds_at + 0x11b6ac + 40 * m
        fastest, slowest = DS.read('h', at, 2)
        pace, picks = DS.read('b', at + 4, 2)
        strings[f'quiz:name.{who}'] = DS.text(DS.u32(ds_at + 0x11a26c + 4 * m))
        spans = [DS.read('h', ds_at + 0x11b5b0 + 28 * m + 4 * k, 2) for k in range(7)]
        members[who] = {'face': face(faces, DS.read('h', at + 6)[0] - 1), 'seconds': [fastest / 10, slowest / 10], 'pace': pace,
                        'picks': picks, 'skill': list(DS.read('B', at + 8, 7)), 'hours': list(DS.read('b', at + 15, 24)),
                        'lines': {str(k): list(span) for k, span in enumerate(spans) if span[0] >= 0}}
    total = max(sum(span) for member in members.values() for span in member['lines'].values())
    for n in range(total):
        flags, text = DS.read('I', ds_at + 0x11bcb4 + 8 * n, 2)
        strings[f'quiz:line.{n}'] = DS.text(text).strip()
        voice, to = flags & 0x3fff, flags >> 23 & 15
        lines.append([voices[str(voice)] or f'ds_voice{voice}', face(faces, (flags >> 14 & 0x1ff) - 1)] + ([CONTESTANTS[to - 1]] if to else []))
    host = {when: f'ds_voice{voice}' for when, voice in HOST.items()}
    return {'genres': genres, 'levels': levels, 'host': host, 'members': members, 'doing': doing, 'lines': lines, 'rounds': len(rounds),
            'question_scale': list(DS.read('h', ds_at + 0x1194b0, 10)), 'yen_per_second': 10}


def face(faces, n):
    return faces[str(n)] or f'ds_face{n}'


# --- lines the DS recorded again ------------------------------------------------------

def retakes(groups, strings, voices):
    """{PS2 voice number: the DS's own recording}, for the DS script: Dejiko in the shop, Rei in one ending,
    Misato in two battles."""
    out = {}
    for route, file in (('rei', 'aya.scd'), ('asuka', 'asuka.scd')):
        archive = Archive(file, nds.read(file))
        scripts = groups[route]
        placed = {op.args[0] for ops in (*scripts.values(), *groups['extra'].values()) for op in ops if op.code == 0x1c}
        for name in set(archive.entries) & set(scripts):
            said, voice = {}, None
            for op in scripts[name]:
                if op.code == 0x1c:
                    voice = op.args[0]
                elif op.code == 0x0a:
                    said[strings[op.args[0]]], voice = voice, None
            for _, code, args in archive.decode(name):
                if code == 0x11:
                    voice = args[0]
                elif code == 0x0a and voice is not None:
                    if voices[str(voice)] is None and f'ds_voice{voice}' not in placed:
                        line = re.sub(r'\\[4i]', lambda m: {'\\4': '{price}', '\\i': '{item}'}[m[0]], args[0].replace('\r', ''))
                        theirs = said[get_close_matches(line, said, 1, .4)[0]]
                        assert out.setdefault(theirs, f'ds_voice{voice}') == f'ds_voice{voice}', line
                    voice = None
    return dict(sorted(out.items()))


PLAYER = re.compile(r'\{surname\}[「（『]|ぼく「')


def player_voices(groups, strings):
    """The voices of the player, for the switch that turns them off. The Japanese text says who speaks; a list keeps
    the game from having to read that out of a translation."""
    spoken = {True: set(), False: set()}
    for route, scripts in groups.items():
        for name, ops in scripts.items():
            voices = []
            for op in ops:
                if op.code == 0x1c:
                    voices = [v for arg in op.args for v in (arg if isinstance(arg, list) else [arg])]
                elif op.code == 0x0a:
                    # In the furnishing scene the player speaks without a name in front.
                    player = PLAYER.match(strings[op.args[0]]) or name == 'scr_ra_gds'
                    spoken[bool(player)].update(voices)
                    voices = []
    assert not spoken[True] & spoken[False], spoken[True] & spoken[False]
    return sorted(spoken[True], key=lambda voice: (isinstance(voice, str), voice))


# --------------------------------------------------------------------------------------

def export(groups, script_text, words, voice_number):
    """(files, strings, quiz strings, the DS's wording of table text)."""
    strings, quiz_strings, revised = {}, {}, {}
    maps = json.loads((ROOT / 'notes/ds_map.json').read_text())
    listed = items(strings, revised)
    for n in range(13):  # the rest are never shown
        strings[f'stat:{n}'] = PS2.text(PS2.u32(0x216980 + 4 * n))
    files = {'items': listed, 'rules': rules(listed), 'endings': endings(groups), 'album': album(strings, groups, maps),
             'mentalcare': mental_care(strings, words, voice_number), 'talk': talk(strings), 'quiz': quiz(quiz_strings, maps)}
    files['rules']['ds_voices'] = retakes(groups, script_text, maps['voices'])
    files['rules']['player_voices'] = player_voices(groups, script_text)
    return files, strings, quiz_strings, revised
