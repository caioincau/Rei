"""The DS version's extra passages, put into the PS2 scenes for the "DS" script option.

The DS adds some 500 lines, mostly to the angel battles. align_ds_text.py matches the lines both versions
have; whatever the DS has in between becomes a passage, translated to PS2 instructions:

  0xa4 [target]         go to target unless the DS script is chosen
  0xa5 [n, last]        for the DS battle view: play film n of the map, whose `last` frames keep repeating
                        (1: the film stops there, 0: it goes away). n -1: no film

Where the DS replaced PS2 lines rather than adding to them, the DS script skips those. Lines the DS only
dropped stay. Battle gauges and map markers are left out of the passages: the PS2 scene goes on driving them.
"""
import itertools
import re
from collections import Counter, defaultdict
from difflib import SequenceMatcher

import align_ds_text as text

ONLY_DS, FILM = 0xa4, 0xa5
MAPS = {0x77, 0x78}  # DS instructions: open the battle map, change it. The PS2 scene does the same at the same places
FILMS = {0x7b: lambda n, last: (n, last), 0x7c: lambda: (-1, 0)}
# DS instruction -> PS2 instruction, where the arguments are the same.
SAME = {0x03: 0x03, 0x09: 0x16, 0x0b: 0x0b, 0x0c: 0x0c, 0x0e: 0x1a, 0x10: 0x1e, 0x14: 0x1f, 0x15: 0x20, 0x1a: 0x11,
        0x1b: 0x17, 0x1c: 0x18}
# All pairs seen side by side in scenes both versions play alike; the arguments may differ.
LIKE = {
    0x00: 0x00, 0x03: 0x03, 0x04: 0x04, 0x05: 0x05, 0x06: 0x06, 0x07: 0x13, 0x08: 0x14, 0x09: 0x16, 0x0a:
    0x0a, 0x0b: 0x0b, 0x0c: 0x0c, 0x0d: 0x19, 0x0e: 0x1a, 0x0f: 0x1b, 0x10: 0x1e, 0x11: 0x1c, 0x13: 0x45,
    0x14: 0x1f, 0x15: 0x20, 0x16: 0x0d, 0x17: 0x0e, 0x19: 0x10, 0x1a: 0x11, 0x1b: 0x17, 0x1c: 0x18, 0x1f:
    0x25, 0x20: 0x26, 0x25: 0x2b, 0x26: 0x2c, 0x27: 0x2d, 0x2f: 0x35, 0x30: 0x36, 0x31: 0x37, 0x33: 0x39,
    0x36: 0x3d, 0x37: 0x3e, 0x38: 0x3f, 0x39: 0x40, 0x3a: 0x41, 0x3b: 0x42, 0x3c: 0x43, 0x3e: 0x46, 0x3f:
    0x47, 0x41: 0x49, 0x42: 0x4a, 0x43: 0x4b, 0x44: 0x4c, 0x47: 0x4f, 0x48: 0x50, 0x4a: 0x52, 0x4d: 0x54,
    0x4e: 0x55, 0x4f: 0x56, 0x50: 0x57, 0x52: 0x59, 0x53: 0x5a, 0x54: 0x5b, 0x56: 0x5d, 0x58: 0x5f, 0x5a:
    0x61, 0x5b: 0x62, 0x5c: 0x63, 0x5d: 0x64, 0x5e: 0x65, 0x60: 0x69, 0x62: 0x6a, 0x63: 0x6b, 0x65: 0x6c,
    0x6d: 0x77, 0x6e: 0x78, 0x6f: 0x79, 0x70: 0x7a, 0x79: 0x87, 0x7a: 0x8e, 0x7d: 0x8c, 0x7e: 0x99, 0x7f:
    0x81, 0x80: 0x82, 0x81: 0x83, 0x82: 0x84, 0x83: 0x85, 0x84: 0x86, 0x86: 0x90, 0x8f: 0x67, 0x90: 0x13,
}
CONTROL = {0x00, 0x01, 0x04, 0x05, 0x06, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x3b, 0x3c, 0x3d, 0x41, 0x42, 0x43, 0x44, 0x58}
PS2_CONTROL = {0x00, 0x01, 0x04, 0x05, 0x06, 0x3d, 0x3e, 0x3f, 0x40, 0x41, 0x42, 0x43, 0x44, 0x49, 0x4a, 0x4b, 0x4c, 0x5f}
FACES, STAGE, MAP_SLOT = {0x13, 0x14, 0x15, 0x16}, 11, 13
CARD = 'バックアップメモリ', 'システムデータをセーブ'  # the DS cartridge's own save messages
# The word lessons are matched by topic instead: see add_words.
ELSEWHERE = {'sa_ment', 'ss_ment'}


class Translator:
    def __init__(self, op_class, maps, pictures):
        self.Op, self.maps, self.pictures = op_class, maps, pictures

    def __call__(self, code, args):
        """One DS instruction as a PS2 one, or None for what a passage leaves out."""
        Op, first = self.Op, args[0] if args else None
        if code in SAME:
            return Op(SAME[code], *args)
        if code == 0x07 or code == 0x90:
            return Op(0x13, 3, 3, self.maps['faces'][str(first)])
        if code == 0x08:
            return Op(0x14, 3, 3, [self.maps['faces'][str(n)] for n in args])
        if code == 0x11:
            same = self.maps['voices'][str(first)]
            return Op(0x1c, int(same.removeprefix('voice')) if same else f'ds_voice{first}')
        if code == 0x0d:
            return Op(0x19, int(self.maps['music'][str(first)].removeprefix('bgm')), 1)
        if code == 0x0f:
            return Op(0x1b, self.pictures['se'][first], 0)
        if code == 0x16:
            return Op(0x0d, self.maps['pictures'][str(first)])
        if code == 0x79:
            return Op(0x87, STAGE, self.pictures['stage'][first], 320, 212, 15, 1, 1)
        if code == 0x7a:
            return Op(0x8e, STAGE, self.pictures['stage'][first])
        if code == 0x1f:
            return Op(0x8d, STAGE)
        if code == 0x7d:
            return Op(0x8c, STAGE, 0, *args)
        if code == 0x7e:
            return Op(0x99, STAGE, *args, 2, 2, 0)
        if code == 0x8f:
            return Op(0x67, self.pictures['movie'][first], 320, 224)
        return None


def key(op):
    if op.code == 0x0b:
        return id(op)  # goes with the line before it, never matched by itself
    if op.code in (0x0a, 0x3d):
        return op.code, op.text
    if op.code in (0x1c, 0x1b, 0x0d, 0x19):
        return op.code, op.args[0]
    if op.code in (0x87, 0x8e):
        return op.code, op.args[1]
    if op.code in (0x13, 0x14):
        return op.code, str(op.args[2])
    return op.code, None


def learn(pairs, voices):
    """Which battle picture, film and sound the DS numbers stand for, from the scenes both versions play alike."""
    votes = defaultdict(lambda: defaultdict(Counter))
    for ds, ps2 in pairs:
        kept = [op for op in ps2 if not (op.code == 0x1c and isinstance(op.args[0], str))]  # without the PC's voices
        a = [(0x0a, text.plain(op.text)) if op[0] == 0x0a else (0x1c, voices[str(op[1][0])]) if op[0] == 0x11
             else LIKE.get(op[0], -op[0]) for op in ds]
        b = [(0x0a, text.plain(op.text)) if op.code == 0x0a else (0x1c, f'voice{op.args[0]}') if op.code == 0x1c
             else op.code for op in kept]
        for i, j, size in SequenceMatcher(None, a, b, False).get_matching_blocks():
            for (code, args, *_), op in zip(ds[i:i + size], kept[j:j + size]):
                if code in (0x79, 0x7a):
                    votes['stage'][args[0]][op.args[1].lower()] += 1
                elif code == 0x8f:
                    votes['movie'][args[0]][op.args[0].lower()] += 1
                elif code == 0x0f:
                    votes['se'][args[0]][op.args[0]] += 1
    found = {kind: {n: c.most_common(1)[0][0] for n, c in numbers.items()} for kind, numbers in votes.items()}
    # The DS pictures are in the PS2 order with some left out, so evenly numbered neighbours tell the ones between.
    stage = found['stage']
    assert [stage[n] for n in sorted(stage)] == sorted(stage.values())
    known = sorted(stage)
    for a, b in zip(known, known[1:]):
        first = int(stage[a][4:])
        if int(stage[b][4:]) - first == b - a:
            stage |= {n: f'b_ev{first + n - a:03}' for n in range(a, b)}
    return found


class DsOp(tuple):
    """(code, args) of the DS, with the text of a line."""
    text = None


def ds_script(archive, name):
    out, places = [], {}
    for at, code, args in archive.decode(name):
        op = DsOp((code, args))
        if code in (0x0a, 0x36):
            line = next(a for a in args if isinstance(a, str))
            op.text = text.CODE.sub(lambda m: text.CODES[m[0]], line.replace('\r', '').replace('\\r', '')).replace('\\n', '\n').rstrip('　')
        places[at] = len(out)
        out.append(op)
    return out


def state(ops, end):
    """What is on screen just before an instruction, going by the ones above it."""
    faces, stage, back = {}, None, None
    for op in ops[:end]:
        if op.code in (0x13, 0x14):
            faces[op.args[0]] = op
        elif op.code == 0x15:
            faces.pop(op.args[0], None)
        elif op.code in (0x16, 0x26):
            faces = {}
        elif op.code == 0x87 and op.args[0] == STAGE:
            stage = op
        elif op.code == 0x8d and op.args[0] == STAGE:
            stage = None
        elif op.code in (0x0d, 0x0e, 0x45):
            back = op
    return faces, stage, back


def soon(ops, start):
    """The staging that follows, up to the next line or branch."""
    out = []
    for op in ops[start:]:
        if op.code == 0x0a or op.code in PS2_CONTROL:
            break
        out.append(op)
    return out


def passage(Op, new, ops, resume, name, count, strings):
    """Finish a passage: windows opened before lines, line ids, and the screen put back as the PS2 scene expects it."""
    out, window, used = [], True, set()
    for op in new:
        if op.code == 0x0a:
            if not window:
                out.append(Op(0x09))
            window = True
            op.args = [f'{name}:{count}']
            strings[op.args[0]] = op.text
            count += 1
        elif op.code == 0x0c:
            window = False
        used.add('face' if op.code in FACES else 'stage' if op.code in (0x87, 0x8d, 0x8e) else 'back' if op.code == 0x0d else op.code)
        out.append(op)
    faces, stage, back = state(ops, resume)
    ahead = soon(ops, resume)
    copy = lambda op: Op(op.code, *op.args)
    if 'back' in used and back and not any(op.code in (0x0d, 0x0e, 0x45) for op in ahead):
        out.append(copy(back))
    if 'stage' in used and not any(op.code in (0x87, 0x8d) and op.args[0] == STAGE for op in ahead):
        out.append(copy(stage) if stage else Op(0x8d, STAGE))
    if 'face' in used:
        change = next((op for op in ahead if op.code in FACES), None)
        if not (change and (change.code == 0x16 or change.args[0] == 3)):
            out += [Op(0x16), *map(copy, faces.values())]
    if any(slot != 3 for slot in faces) and any(op.code in (0x13, 0x14) for op in out):
        out.insert(next(i for i, op in enumerate(out) if op.code in (0x13, 0x14)), Op(0x16))
    if not window:
        out.append(Op(0x09))
    return out, count


ASK = '{surname}「『%s』という言葉は知ってるかい？」'
NEW_TOPICS = range(50, 100)


def add_words(Op, ops, archive, strings, translate):
    """Rei's word lessons: the DS's fifty new topics, and its way of being offered a word.

    The PS2 has the player type a word. The DS picks one of its 99 topics, or none, and then Rei gives a
    general answer. The master has both: the entry screen (0x5e [2]) sets register 19 to
      0  leave    1  a word was typed    2  "suggest a word" picked a topic    3  it picked none
    and the word is {said}. Returns the word of every topic, as the DS spells it.
    """
    ds, places = [], {}
    for at, code, args in archive.decode('sa_ment'):
        places[at] = len(ds)
        ds.append((code, args))

    def line(i):
        return text.CODE.sub(lambda m: text.CODES[m[0]], ds[i][1][0].replace('\r', ''))

    first = next(i for i, (code, _) in enumerate(ds) if code == 0x39)
    listed = itertools.takewhile(lambda op: op[0] == 0x39, ds[first + 1:])
    questions = {args[0]: places[args[1]] for _, args in listed}
    asks = re.compile(re.escape(ASK).replace('%s', '(.+)'))
    words = {n: asks.fullmatch(line(i))[1] for n, i in questions.items()}
    assert sorted(words) == list(range(1, 100))

    numbers = itertools.count()

    def say(words_said):
        name = f'sa_ment@ds:{next(numbers)}'
        strings[name] = words_said
        op = Op(0x0a, name)
        op.text = words_said
        return op

    # Landmarks in the PS2 script.
    entry = next(i for i, op in enumerate(ops) if op.code == 0x5e and op.args == [2])
    leave, lookup, clear = ops[entry + 1:entry + 4]
    assert [leave.code, lookup.code, clear.code] == [0x4b, 0x6e, 0x3f] and leave.args[:3] == [19, 0, 0]
    call = next(i for i in range(entry, len(ops)) if ops[i].code == 0x05)
    answer, count = ops[call].args[0], ops[call + 1]  # Rei's general answer by mood; then up to three words
    assert count.args == [3, 3, 1, 1]
    otaku = next(op.args[3] for op in ops[ops.index(answer):] if op.code == 0x4b and op.args[:3] == [0, 0, 10])
    menu = lambda op: [ops[ops.index(op) + k].args[1] for k in (1, 2, 3)]
    likes = menu(otaku.args[-1])          # she would watch it, play it, read it
    plain = next(op for op in ops[ops.index(otaku):] if op.code == 0x3f)

    new = []
    for n in NEW_TOPICS:
        branch = []
        for at in range(questions[n] + 3, len(ds)):  # what follows the question
            code, args = ds[at]
            if code == 0x04:
                assert ds[places[args[0]]] == (0x41, [2, 2, 1, 1]), n
                break
            branch.append(say(line(at)) if code == 0x0a else translate(code, args))
        assert all(branch) and [op.code for op in branch] == [0x14, 0x1c, 0x0a, 0x0b, 0x0c], n
        ops.insert(call_list_end(ops, entry), Op(0x40, n, branch[0]))
        new += [*branch[:-1], Op(0x16), branch[-1], Op(0x04, count)]  # the PS2's replies put her face away

    ask = [say('{surname}「この言葉はどうかな？」'), Op(0x0b), Op(0x0c)]
    reply = [Op(0x05, answer), Op(0x04, count)]
    reply_otaku = [Op(0x05, plain), Op(0x04, count)]
    known = [[say('{surname}「これは%sの言葉だな…」' % kind), Op(0x0b), Op(0x0c), Op(0x05, like), Op(0x04, count)]
             for kind, like in zip(('アニメ', 'ゲーム', 'マンガ'), likes)]
    pick = [Op(0x3f), *(Op(0x40, i, lines[0]) for i, lines in enumerate(known)), Op(0x43, 3)]
    general = [Op(0x59, 0), Op(0x4b, 0, 1, 10, ask[0]), Op(0x5f, 20, pick[0]), *ask,
               Op(0x59, 0), Op(0x4b, 0, 0, 10, reply_otaku[0]), *reply, *reply_otaku, *pick, *sum(known, [])]

    # The question is asked aloud for an offered word, and always with the DS script.
    asked = [say(ASK % '{said}'), Op(0x0b), Op(0x0c)]
    ops[entry + 3:entry + 3] = [Op(0x4b, 0, 0, 0, clear), Op(0x4b, 19, 0, 2, asked[0]), Op(ONLY_DS, clear), *asked]
    ops.insert(entry + 2, Op(0x4b, 19, 0, 3, general[0]))
    ops += new + general
    return words


def call_list_end(ops, start):
    """Just past the last jump of the first jump list after `start`."""
    i = next(i for i in range(start, len(ops)) if ops[i].code == 0x40)
    while ops[i].code == 0x40:
        i += 1
    return i


def add(archives, groups, strings, maps, Op):
    """Insert the DS-only passages of both routes. Returns the counts and the report of each,
    and the words of the lessons."""
    for route in archives:
        for script in groups[route].values():
            for op in script:
                if op.code in (0x0a, 0x3d):
                    op.text = strings[op.args[op.code == 0x3d]]
    sources = {route: {name: ds_script(archive, name) for name in sorted(archive.entries) if name in groups[route]}
               for route, archive in archives.items()}
    pairs = [(ds, groups[route][name]) for route, scripts in sources.items() for name, ds in scripts.items()]
    found = learn(pairs, maps['voices'])
    translate, twins = Translator(Op, maps, found), map_twins(pairs)
    report = {route: add_route(route, archives[route], sources[route], groups, strings, translate, twins) for route in archives}
    return report, add_words(Op, groups['rei']['sa_ment'], archives['rei'], strings, translate), battle_art(sources, found, twins)


def battle_art(sources, found, twins):
    """The DS's own picture or film for each of the PS2's battle pictures and movies."""
    movies = {}
    for scripts in sources.values():
        for ops in scripts.values():
            for (code, args, *_), (after, film, *_) in zip(ops, ops[1:]):
                if code == 0x8f and after == 0x60 and args[0] in found['movie']:
                    assert movies.setdefault(found['movie'][args[0]], film[0]) == film[0]
    pictures = {name: f'ds_cut{n:03}' for n, name in sorted(found['stage'].items()) if n < 167}
    return {'pictures': pictures | {name: f'ds_radar_bg{n}' for name, n in sorted(twins.items())},
            'movies': {name: f'ds_cut{n:03}' for name, n in sorted(movies.items())}}


def map_twins(pairs):
    """The DS's number for each PS2 battle map. Both versions go through the same maps in the same order."""
    votes = defaultdict(Counter)
    for ds, ps2 in pairs:
        numbers = [args[0] for code, args, *_ in ds if code in MAPS]
        names = [op.args[1].lower() for op in ps2 if is_map(op)]
        if len(numbers) == len(names):
            for n, name in zip(numbers, names):
                votes[name][n] += 1
    twins = {name: n for name, numbers in votes.items() for n in numbers}
    assert all(len(numbers) == 1 for numbers in votes.values()) and len(set(twins.values())) == len(twins), votes
    return twins


def is_map(op):
    return op.code in (0x87, 0x8e) and op.args[0] == MAP_SLOT


def films_of(Op, ds, ds_at, ops, at, home, twins, total):
    """Where the DS plays a film of its battle map: [(PS2 instruction, 1 for after it, new instruction)].

    By the lines around it, and always between the same two changes of the map.
    """
    ds_maps = [i for i, (code, *_) in enumerate(ds) if code in MAPS]
    ps2_maps = [i for i, op in enumerate(ops) if is_map(op)]
    same = {}
    for i, j, size in SequenceMatcher(None, [ds[i][1][0] for i in ds_maps], [twins.get(ops[i].args[1].lower()) for i in ps2_maps],
                                      False).get_matching_blocks():
        same |= zip(ds_maps[i:i + size], ps2_maps[j:j + size])
    out, leaving = [], []
    for i, (code, args, *_) in enumerate(ds):
        if code not in FILMS:
            continue
        before = [j for j, line in enumerate(ds_at) if line < i]
        after = [j for j, line in enumerate(ds_at) if line > i and j in home]
        last = next((j for j in reversed(before) if j in home), None)
        if last is not None and not any(ds[k][0] in CONTROL for k in range(ds_at[last], i)):
            place = at[home[last][-1]] + 1
            place += ops[place].code == 0x0b
        elif after:
            place = at[home[after[0]][0]]
        else:
            leaving.append(i)
            continue
        opened = max((mine for theirs, mine in same.items() if theirs < i), default=None)
        changed = min((mine for theirs, mine in same.items() if theirs > i), default=None)
        moved = min(max(place, 0 if opened is None else opened + 1), len(ops) if changed is None else changed)
        total['films moved to their map'] += moved != place
        if moved == changed or place == moved and ops[moved].code == 0x0a:
            out.append((ops[moved], 0, Op(FILM, *FILMS[code](*args))))
        else:
            out.append((ops[moved - 1], 1, Op(FILM, *FILMS[code](*args))))
        total['map films'] += 1
    if leaving:  # one fight ends with one of two films, by how it went
        a, b = leaving
        test, first, skip, second = ds[a - 1:b + 1]
        assert (test[0], skip[0]) == (0x43, 0x04)
        end = next(i for i in range(at[-1], len(ops)) if ops[i].code == 0x0c) + 1
        first, second = (Op(FILM, *film[1]) for film in (first, second))
        out += [(ops[end - 1], 1, op) for op in (Op(0x4b, *test[1][:3], second), first, Op(0x04, ops[end]), second)]
        total['map films'] += 2
    return out


def add_route(route, archive, sources, groups, strings, translate, twins):
    Op, voices, scripts = translate.Op, translate.maps['voices'], groups[route]
    report, total = [], Counter()
    for name, ds in sources.items():
        if name in ELSEWHERE:
            continue
        ops = scripts[name]
        plain_ops = [[op.code, *op.args] for op in ops]
        new, old = text.ds_lines(archive, name, voices), text.ps2_lines(plain_ops, strings)
        if not new or not old:
            continue
        ds_at = [i for i, op in enumerate(ds) if op[0] in (0x0a, 0x36)]
        at = [i for i, op in enumerate(ops) if op.code in (0x0a, 0x3d)]
        pairs = text.align(old, new)
        home = {j: a for a, b in pairs for j in b if a}
        lone = {a[0] for a, b in pairs if not b}
        films = films_of(Op, ds, ds_at, ops, at, home, twins, total)
        jumped = {id(t) for script in scripts.values() for op in script for t in op.targets()}
        jobs, j = [], 0
        while j < len(new):
            if j in home:
                j += 1
                continue
            last = j
            while last + 1 < len(new) and last + 1 not in home:
                last += 1
            span, j = (j, last), last + 1
            lines = [new[k][0] for k in range(span[0], span[1] + 1)]
            if any(new[k][2] for k in range(*span)) or lines[0].startswith(CARD):
                total['skipped lines'] += len(lines)
                report.append(f'{route} {name}: left out {lines}')
                continue
            jobs.append((span, lines))
        edits = []
        for (a, b), lines in jobs:
            begin = ds_at[a - 1] + 1 if a else 0
            begin += ds[begin][0] == 0x0b
            finish = ds_at[b + 1] if b + 1 < len(new) else len(ds)
            branch = [i for i in range(begin, ds_at[a]) if ds[i][0] in CONTROL and ds[i][0] != 0x05]
            if a and not branch and not new[a - 1][2]:
                line = home[a - 1][-1]
                low = at[line] + 1
                low += ops[low].code == 0x0b
                high = at[line + 1] if line + 1 < len(old) else len(ops)
                skip = line + 1
                while skip in lone:  # PS2 lines the DS put its own in place of
                    skip += 1
                follows = home.get(b + 1, [None])[0] == skip
                if follows and skip > line + 1:
                    high = at[skip]
            elif b + 1 < len(new):
                line = home[b + 1][0]
                begin, high = max(branch, default=begin - 1) + 1, at[line]
                low = at[line - 1] + 1 if line else 0
                cut = [i for i in range(low, high) if ops[i].code in PS2_CONTROL or id(ops[i]) in jumped]
                low, follows, skip = max(cut, default=low), False, None
                low += ops[low].code in PS2_CONTROL
            else:
                report.append(f'{route} {name}: no place for {lines}')
                total['skipped lines'] += len(lines)
                continue
            stop = [i for i in range(low, high) if ops[i].code in PS2_CONTROL]
            high = min(stop, default=high)
            finish = min([i for i in range(ds_at[b] + 1, finish) if ds[i][0] in CONTROL], default=finish)
            theirs = []
            for op in ds[begin:finish]:
                mine = Op(0x0a, None) if op[0] == 0x0a else translate(op[0], [text_free(x) for x in op[1]])
                if mine:
                    mine.text = op.text
                    theirs.append(mine)
            ours = ops[low:high]
            blocks = SequenceMatcher(None, [key(op) for op in theirs], [key(op) for op in ours], False).get_opcodes()
            for tag, i1, i2, j1, j2 in blocks:
                if tag == 'equal' or not any(op.code == 0x0a for op in theirs[i1:i2]):
                    continue
                part = theirs[i1:i2]
                while part[-1].code != 0x0b:  # staging for the line after it, which the PS2 has its own of
                    part.pop()
                if not any(op.code == 0x0a for op in ours[j1:j2]):
                    j2 = j1
                else:
                    while j2 > j1 and ours[j2 - 1].code != 0x0b:
                        j2 -= 1
                edits.append((low + j1, low + j2, part))
        assert len({e[0] for e in edits}) == len(edits), name
        count, tag, built = 0, f'{name}@ds' if route == 'rei' or name not in groups['rei'] else f'{name}@ds-{route}', []
        for start, end, part in sorted(edits, key=lambda e: e[0]):
            added, count = passage(Op, part, ops, end, tag, count, strings)
            built.append((start, end, added))
        for start, end, added in reversed(built):
            total['passages'] += 1
            total['lines'] += sum(op.code == 0x0a for op in added)
            replaced = [strings[op.args[0]] for op in ops[start:end] if op.code == 0x0a]
            total['replaced PS2 lines'] += len(replaced)
            after = ops[end]
            if end > start:
                added = [Op(ONLY_DS, ops[start]), *added, Op(0x04, after)]
            else:
                added = [Op(ONLY_DS, after), *added]
            before = next((strings[op.args[0]] for op in reversed(ops[:start]) if op.code == 0x0a), 'the start')
            report.append(f'\n{route} {name}, after {before}')
            report += [f'  - {line}' for line in replaced] + [f'  + {strings[op.args[0]]}' for op in added if op.code == 0x0a]
            ops[start:start] = added
        for anchor, after, new_op in reversed(films):
            ops.insert(ops.index(anchor) + after, new_op)
        placed = {op.text for _, _, part in edits for op in part if op.code == 0x0a}
        for _, lines in jobs:
            for line in lines:
                if line not in placed:
                    total['lost lines'] += 1
                    report.append(f'{route} {name}: lost {line}')
    return total, report


def text_free(value):
    return value - 0x10000 if isinstance(value, int) and value > 0x7fff else value
