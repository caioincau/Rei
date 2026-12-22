"""Compile every script into data/: the PS2 routes, the DS endings and the two PC-only scenes.

  scripts_rei.json     Rei's route      (AYA.SCD, with the PC protagonist's voices)
  scripts_asuka.json   Asuka's route    (ASUKA.SCD)
  scripts_extra.json   scr_da32 and scr_ds22 from the DS, e085 and e013 from the PC
  scripts_battle.json  the developers' battle test menu (BATTLE.SCD)
  scripts_title.json   title and staff roll (TITLE.SCD)
  lang/ja.json         all their text, by string id

A script is a list of instructions, [opcode, arguments...], in the PS2 script language
(notes/ps2_scd_opcodes.txt). In the arguments:
  - a jump is an instruction number in the same script, or "script:number" in another;
  - text is a string id: "script:n" is the nth line of a script. Where another archive holds a
    different version of a script, its changed lines are "script@asuka:n" and so on;
  - a voice (0x1c) is a PS2 voice number, or an asset id. Protagonist voices are "pc_v...". A second
    argument is the PC version's own recording of the same line;
  - pictures and sounds are named as in assets/manifest.json. "ROOM" is the girl's room.
"""
import json
import re
import sys
from difflib import SequenceMatcher
from pathlib import Path

import export_tables
import nds_images as nds
import pc_endings
import pc_scenes
from decode_scd import LAYOUT as PS2_LAYOUT, LAYOUT_DS, Archive

LAYOUT = PS2_LAYOUT | pc_scenes.OURS
ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'data'
VOICE_NAMES = [line.strip()[:-4].lower() for line in (ROOT / 'notes/ps2_afs_voice.txt').read_text().splitlines()]
VOICE_NUMBER = {name: n for n, name in enumerate(VOICE_NAMES)}
PC_VOICES = ROOT / 'notes/pc_voices.json'  # from align_protag_voices.py

ENDS = {0x00, 0x01, 0x02, 0x04, 0x06}  # nothing runs on past these
CALLS = {0x05, 0x40, 0x60}             # the jump comes back, or is stored for a later one
TEXT = {0x0a: 0, 0x3d: 1, 0x74: 1}     # which argument is text
ASSET = {0x0d: 0, 0x0e: 0, 0x13: 2, 0x23: 1, 0x24: 1, 0x45: 0, 0x67: 0, 0x87: 1, 0x8e: 1}

# How the game fills in text (EmbeddingString, 0x1b5750). `\r` is skipped there, so it is dropped here.
CODES = {r'\1': '{surname}', r'\2': '{firstname}', r'\3': '{gold}', r'\4': '{price}', r'\i': '{item}', r'\d': '{outfit}'}
CODES |= {f'${n}': f'{{word{n}}}' for n in range(8)} | {f'R{n}': f'{{number{n}}}' for n in range(4)}
CODE = re.compile('|'.join(map(re.escape, CODES)))


class Op:
    """One instruction. A jump argument is the Op it goes to, so scripts can be edited before numbering."""

    def __init__(self, code, *args):
        self.code, self.args = code, list(args)

    def targets(self):
        return [a for a in self.args if isinstance(a, Op)]


def signed(value):
    return value - 0x10000 if value > 0x7fff else value


def load(archive):
    """{script: [Op]} for one archive. Scripts that run on into the next one get an explicit jump."""
    order = sorted(archive.entries, key=archive.entries.get)
    at, scripts = {}, {}
    for name in order:
        scripts[name] = []
        for offset, code, args in archive.decode(name):
            at[offset] = Op(code, *args)
            scripts[name].append(at[offset])
    for op in at.values():
        for i, kind in enumerate(archive.layout[op.code]):
            if kind == 'a':
                op.args[i] = at[op.args[i]]
            elif kind == 'v':
                op.args[i] = signed(op.args[i])
    for name, following in zip(order, order[1:]):
        if scripts[name][-1].code not in ENDS:
            scripts[name].append(Op(0x04, scripts[following][0]))
    return scripts


def assemble(lines, scripts):
    """Ops from a pc_scenes list: labels and 'script:n' become Ops, PS2 voice names become numbers."""
    ops, labels, waiting = [], {}, []
    for code, *args in lines:
        if code == 'label':
            waiting.append(args[0])
            continue
        op = Op(code, *args)
        labels |= dict.fromkeys(waiting, op)
        waiting = []
        if code == 0x1c and args[0] in VOICE_NUMBER:
            op.args[0] = VOICE_NUMBER[args[0]]
        ops.append(op)
    for op in ops:
        for i, kind in enumerate(LAYOUT[op.code]):
            if kind == 'a':
                name = op.args[i]
                if ':' in name:
                    script, n = name.split(':')
                    op.args[i] = scripts[script][int(n)]
                elif name in waiting:
                    op.args[i] = name  # a label after the last line: insert() ties it to what follows
                else:
                    op.args[i] = labels[name]
    return ops, waiting


def insert(script, index, lines, scripts):
    """Put lines in front of an instruction. Jumps to that instruction run them too."""
    ops, after = assemble(lines, scripts)
    here = script[index]
    rest = Op(here.code, *here.args)
    here.code, here.args = ops[0].code, ops[0].args
    ops = [here, *ops[1:], rest]
    for op in ops:
        op.args = [rest if isinstance(a, str) and a in after else a for a in op.args]
    script[index:index + 1] = ops


# --- The DS endings -------------------------------------------------------------

DS_SAME = {0x00: 0x00, 0x04: 0x04, 0x05: 0x05, 0x0a: 0x0a, 0x0b: 0x0b, 0x0c: 0x0c, 0x0e: 0x1a, 0x15: 0x20, 0x1a: 0x11,
           0x1b: 0x17, 0x1c: 0x18, 0x20: 0x26, 0x26: 0x2c, 0x43: 0x4b, 0x4a: 0x52, 0x5b: 0x62}


def from_ds(archive, name, scripts):
    """Translate one DS script. Jumps to other scripts go to the PS2 script of the same name."""
    maps = json.loads((ROOT / 'notes/ds_map.json').read_text())
    source = load(archive)
    new = {}
    for op in source[name]:
        value = op.args[0] if op.args else None
        if op.code == 0x11:
            same = maps['voices'][str(value)]  # none when only the DS has it
            new[op] = Op(0x1c, int(same.removeprefix('voice')) if same else f'ds_voice{value}')
        elif op.code == 0x0d:
            new[op] = Op(0x19, int(maps['music'][str(value)].removeprefix('bgm')), 0)
        elif op.code == 0x16:
            new[op] = Op(0x0d, maps['pictures'][str(value)] or f'ds_bg{value}')
        else:
            new[op] = Op(DS_SAME[op.code], *op.args)
    start = {ops[0]: script for script, ops in source.items()}
    for op in new.values():
        op.args = [(new.get(a) or scripts[start[a]][0]) if isinstance(a, Op) else a for a in op.args]
    return list(new.values())


def add_ending(script, number, ending):
    """Add one more ending to the list a route picks from by number."""
    last = max(i for i, op in enumerate(script) if op.code == 0x40)
    assert script[last].args[0] == number - 1
    script.insert(last + 1, Op(0x40, number, ending[0]))


# --- The developers' battle test menu --------------------------------------------

def fix_battle_voices(battle, routes):
    """BATTLE.SCD was made for an older voice archive. Lines it shares with the routes give the new numbers."""
    def spoken(ops):
        out, voice = [], None
        for op in ops:
            if op.code == 0x1c:
                voice = op
            elif op.code == 0x0a:
                out.append((op.args[0].lstrip('\r'), voice))
                voice = None
        return out

    seen = {}
    for name, ops in battle.items():
        for route in routes:
            if name not in route:
                continue
            old, new = spoken(ops), spoken(route[name])
            for a, b, size in SequenceMatcher(None, [t for t, _ in old], [t for t, _ in new], False).get_matching_blocks():
                for (_, v), (_, w) in zip(old[a:a + size], new[b:b + size]):
                    if v and w:
                        seen.setdefault(v.args[0], []).append(w.args[0] - v.args[0])
    shift = {old: max(set(moves), key=moves.count) for old, moves in seen.items()}
    known, unsure = sorted(shift), []
    voices = [op for ops in battle.values() for op in ops if op.code == 0x1c]
    for op in voices:
        old = op.args[0]
        if old not in shift:
            below = [k for k in known if k < old][-1:]
            above = [k for k in known if k > old][:1]
            near = {shift[k] for k in below + above}
            if len(near) > 1:
                unsure.append(old)
            shift[old] = shift[(below or above)[0]]
        op.args[0] = old + shift[old]
    return len(voices), sum(1 for v in shift.values() if v), sorted(set(unsure))


# --- Scenes the discs hold but never reach ----------------------------------------

def spoken_at(ops, voice, nth=0):
    """Where the nth use of a voice is: a sturdier address than an instruction number."""
    return [i for i, op in enumerate(ops) if op.code == 0x1c and op.args[0] == voice][nth]


def restore(rei, asuka):
    """Reconnect lines that both the PS2 and DS scripts skip by a slip, or that the PC version plays."""
    def before(ops, voice, code, nth=0):
        i = spoken_at(ops, voice, nth)
        return next(k for k in range(i, -1, -1) if ops[k].code == code)

    # Asuka in hospital with an injury: two jumps go to the lines for an illness instead,
    # so the injury scenes never play and she is never discharged.
    hospital = asuka['ss_hosp']
    stay, obey = before(hospital, 1636, 0x0a, 1), before(hospital, 1637, 0x0a, 1)
    assert [hospital[stay - 2].args[2], hospital[stay - 2].code, hospital[stay - 1].code] == [0, 0x4b, 0x04]
    hospital[stay - 2].args[3], hospital[stay - 1].args[0] = hospital[stay], hospital[obey]

    # Asuka at the sea: a stray jump skips her reaction to being caught out, one for each mood.
    sea = asuka['ss_sea']
    moods = next(i for i in range(spoken_at(sea, 1727), len(sea)) if sea[i].code == 0x59)
    assert sea[moods - 1].code == 0x04
    del sea[moods - 1]

    # Asuka's 10th Angel: Eva-00's defence is given to Eva-01, so it stays at 0. The DS has this right.
    angel = asuka['scr_es033']
    defence = next(i for i, op in enumerate(angel) if op.code == 0x84 and op.args[0] == 0) + 1
    assert angel[defence].code == 0x85 and angel[defence].args == [1, 60]
    angel[defence].args[0] = 0

    # Asuka lost in thought: two of four random replies point at the same silent one.
    thinking = asuka['scr_es118']
    alone = before(thinking, 7322, 0x14)
    silent = [op for op in thinking[:alone] if op.code == 0x40][-2:]
    assert silent[0].args[1] is silent[1].args[1] and [op.args[0] for op in silent] == [2, 3]
    silent[0].args[1] = thinking[alone]

    # Bad school reports: the PC version answers differently below 50 favour. The PS2 holds both sets of
    # replies for each girl but always uses the first.
    for ops, voice in ((rei['scr_ea070'], 5979), (asuka['scr_es053'], 3506)):
        choices = [op for op in ops[:spoken_at(ops, voice)] if op.code == 0x3d][-3:]
        ends = [i for i, op in enumerate(ops) if op.code == 0x04 and i > ops.index(choices[0].args[2])][:6]
        # Each reply is followed by its colder version: reply, jump, colder reply, jump.
        pairs = [(choice.args[2], ops[close + 1]) for choice, close in zip(choices, ends[::2])]
        for warm, cold in pairs:
            assert warm.code == cold.code == 0x0a and ops.index(warm) < ops.index(cold)
            at = ops.index(warm)
            ops[at:at + 1] = [warm, Op(0x4b, 0, 3, 50, cold), Op(warm.code, *warm.args)]
            warm.code, warm.args = 0x52, [0, 15]

    # Rei's five questions, asked one at a time from a random one on: the search for one she has not asked yet
    # counts in register 3 but looks at register 1, so once all five are asked the game hangs. The random start
    # is also one too high.
    questions = rei['scr_ea083']
    start, test = (next(op for op in questions if op.code == code) for code in (0x4e, 0x4b))
    assert start.args == [2, 0, 6] and test.args[:3] == [1, 4, 5]
    start.args[2], test.args[0] = 5, 3

    # Christmas Eve on the way home with Rei, at 100 to 119 favour: the scene fades out, but its end is missing on
    # both discs. It ran on into the one for 120 and more, 17 lines of it on a black screen. The two scenes for
    # less than 100 and for more, earlier that evening, are parted by an end.
    evening = rei['scr_ea040']
    more = next(i for i, op in enumerate(evening) if op.code == 0x5b and op.args == [39, 4])
    assert [op.code for op in evening[more - 3:more]] == [0x0c, 0x18, 0x26]
    assert any(op.code == 0x4b and op.args[:3] == [0, 4, 120] and op.args[3] is evening[more] for op in evening)
    evening.insert(more, Op(0x00))

    # Rei hurt in the 14th angel's attack: the PC version has the visit that night. The PS2 has it too, but
    # goes straight to the next day in hospital. Its own ending, a discharge two days later, stays unused.
    visit, battle = rei['scr_ea049'], rei['scr_ea048']
    days = next(i for i, op in enumerate(visit) if op.code == 0x46)
    visit[days:days] = [Op(0x0c), Op(0x18, 40, 0), Op(0x00)]
    tomorrow = max(i for i, op in enumerate(battle) if op.code == 0x46)
    assert battle[tomorrow + 1].args[0] is rei['sa_hosp'][0]
    battle.insert(tomorrow, Op(0x05, visit[0]))

    # One of Rei's lines in ending 29 is labelled as the player's and left silent; the PC version has her voice.
    ending = rei['scr_da29']
    line = next(i for i, op in enumerate(ending) if op.code == 0x0a and 'そんな先の事判んないよ' in op.args[0])
    ending[line].args[0] = ending[line].args[0].replace('\\1「', '綾波「')
    ending.insert(line, Op(0x1c, 'pc_v224018'))


def outfits(costumes):
    """Places in `scr_ra_cos`: 0 changes her into item 16, an item's number is what is said about it afterwards."""
    off = next(i for i, op in enumerate(costumes) if op.code == 0x0a and 'を脱いで' in op.args[0])
    change = costumes[off - 3]
    assert change.code == 0x55
    places = {0: change}
    for op in costumes:
        if op.code == 0x4b and op.args[:2] == [16, 0] and op.args[3] is not op:
            start = costumes.index(op.args[3])
            called = next(i for i in range(start, len(costumes)) if costumes[i].code == 0x05 and costumes[i].args[0] is change)
            places[op.args[2]] = costumes[called + 1]
    return places


# --- Text and numbering -----------------------------------------------------------

FIXES = []


def clean(text, where):
    text = text.replace('\r', '')
    assert '{' not in text and '}' not in text, where
    text = CODE.sub(lambda m: CODES[m[0]], text)
    if '\\' in text:  # the game would print the backslash
        FIXES.append(f'{where}: stray backslash removed from {text!r}')
        text = text.replace('\\', '')
    return text


def texts(ops):
    return [op for op in ops if op.code in TEXT]


def name_strings(name, ops, version, bases, strings):
    """Give every text of a script its id. `bases` hold earlier versions of the script: [ids and texts]."""
    lines = texts(ops)
    for op in lines:
        i = TEXT[op.code]
        op.text = clean(op.args[i], name)
    menu = []
    for op in ops:  # labels are padded to one width: keep the width, drop the padding
        if op.code == 0x3d:
            menu.append(op)
        elif op.code == 0x3e and menu:
            if any(m.text != m.text.rstrip('　') for m in menu):
                assert len({len(m.text) for m in menu}) == 1, name
                op.args.append(len(menu[0].text))
            for m in menu:
                m.text = m.text.rstrip('　')
            menu = []
    ids = [None] * len(lines)
    for base in bases:
        match = SequenceMatcher(None, [t for _, t in base], [op.text for op in lines], False)
        for a, b, size in match.get_matching_blocks():
            for k in range(size):
                ids[b + k] = ids[b + k] or base[a + k][0]
    tag = f'{name}@{version}' if bases else name
    for n, op in enumerate(lines):
        ids[n] = ids[n] or f'{tag}:{n}'
        strings.setdefault(ids[n], op.text)
        assert strings[ids[n]] == op.text, ids[n]
        op.args[TEXT[op.code]] = ids[n]
    return list(zip(ids, (op.text for op in lines)))


def number(scripts, others=()):
    """Scripts as plain lists, with each jump as an instruction number or 'script:number'."""
    place = {op: (name, i) for group in (*others, scripts) for name, ops in group.items() for i, op in enumerate(ops)}

    def argument(op, i, name):
        a = op.args[i]
        if isinstance(a, Op):
            script, n = place[a]
            return n if script == name else f'{script}:{n}'
        if ASSET.get(op.code) == i and a != 'ROOM':
            return a.lower()
        return [face.lower() for face in a] if op.code == 0x14 and i == 2 else a

    return {name: [[op.code, *(argument(op, i, name) for i in range(len(op.args)))] for op in ops] for name, ops in scripts.items()}


def unreached(groups):
    """Instructions no path leads to, from the title screen or a loaded save."""
    where = {op: (ops, i) for scripts in groups.values() for ops in scripts.values() for i, op in enumerate(ops)}
    # The album opens e013, and an option swaps the PC endings in, so nothing in the scripts leads to those.
    todo = [groups['title']['main'][0]] + [ops[0] for name, ops in groups['extra'].items() if name == 'e013' or name.startswith('pc_')]
    seen = set()
    while todo:
        op = todo.pop()
        if op in seen:
            continue
        seen.add(op)
        todo += op.targets()
        if op.code == 0x01:
            todo.append(groups[{'aya': 'rei'}.get(op.args[0], op.args[0])][op.args[1]][0])
        elif op.code not in ENDS and op.code not in (0x3e, 0x41, 0x42, 0x43, 0x44) or op.code in (0x42, 0x44):
            ops, i = where[op]
            todo.append(ops[i + 1])
    return seen


# --- PC voices ----------------------------------------------------------------------

DISC_VOICES = {name: i for i, name in enumerate(VOICE_NAMES) if name}


def pc_voice(name):
    """The asset for a PC voice. The PS2 disc holds many it never plays; those need no second copy."""
    return DISC_VOICES.get(name, f'pc_{name}')


def add_pc_voices(rei, voices):
    """Put the protagonist's voices before their lines, and the PC takes beside the PS2 ones."""
    done = 0
    for name, ops in rei.items():
        out, last = [], None
        for op in ops:
            if op.code == 0x0a and op.args[0] in voices['protagonist']:
                assert last is None, op.args[0]
                speak = Op(0x1c, pc_voice(voices['protagonist'][op.args[0]]))
                # A jump to the line must play its voice too.
                op.code, speak.code = speak.code, op.code
                op.args, speak.args = speak.args, op.args
                out.append(op)
                op, done = speak, done + 1
            elif op.code == 0x0a and op.args[0] in voices['takes']:
                take = voices['takes'][op.args[0]]
                if len(last.args) == 1:  # lines that share one voice instruction share the take
                    last.args.append(pc_voice(take) if isinstance(take, str) else [pc_voice(v) for v in take])
                done += 1
            last = op if op.code == 0x1c else None if op.code == 0x0a else last
            out.append(op)
        ops[:] = out
    assert done == len(voices['protagonist']) + len(voices['takes']), done


def add_ds_passages(groups, strings):
    import ds_scenes  # it uses the text matcher, which reads this module
    maps = json.loads((ROOT / 'notes/ds_map.json').read_text())
    archives = {route: Archive(file, nds.read(file)) for route, file in (('rei', 'aya.scd'), ('asuka', 'asuka.scd'))}
    return ds_scenes.add(archives, groups, strings, maps, Op)


def add_costumes(routes):
    """The DS put Nia and Yoko in place of two game costumes; the master keeps all four, so the scenes about
    those two costumes answer to the new ones as well."""
    added = 0
    for scripts, old, new in ((routes[0], 85, export_tables.NIA), (routes[1], 89, export_tables.YOKO)):
        for ops in scripts.values():
            for i in range(len(ops) - 1, -1, -1):
                op, after = ops[i], ops[i + 1:i + 2]
                if op.code == 0x4b and op.args[1:3] == [0, old]:        # is it this costume?
                    ops.insert(i + 1, Op(0x4b, op.args[0], 0, new, op.args[3]))
                elif op.code == 0x79 and op.args[1] == old:             # does the player carry it?
                    test = after[0]
                    assert test.code == 0x4b and test.args[:3] == [op.args[0], 1, 0]
                    ops[i + 2:i + 2] = [Op(0x79, op.args[0], new), Op(0x4b, *test.args)]
                else:
                    continue
                added += 1
    assert added == 9, added


def build(finished=True):
    """Everything, as Ops. Unfinished leaves out what is matched to these lines: PC voices and DS passages."""
    groups = {route: load(Archive(f'{file}.SCD')) for route, file in
              (('rei', 'AYA'), ('asuka', 'ASUKA'), ('battle', 'BATTLE'), ('title', 'TITLE'))}
    rei, asuka = groups['rei'], groups['asuka']
    report = {'battle voices': fix_battle_voices(groups['battle'], (rei, asuka))}

    groups['extra'] = extra = {
        'scr_da32': from_ds(Archive('aya.scd', nds.read('aya.scd')), 'scr_da32', rei),
        'scr_ds22': from_ds(Archive('asuka.scd', nds.read('asuka.scd')), 'scr_ds22', asuka),
    }
    add_ending(rei['scr_ea061'], 31, extra['scr_da32'])
    add_ending(asuka['scr_es083'], 21, extra['scr_ds22'])
    places = rei | {'wear': outfits(rei['scr_ra_cos'])}
    for name, lines in (pc_scenes.SCENES | pc_endings.load()).items():
        extra[name] = assemble(lines, places)[0]
    restore(rei, asuka)
    everything = rei | extra
    insert(rei['sunday'], 0, pc_scenes.MORNING, everything)
    insert(rei['scr_ta_main'], 0, pc_scenes.SHOPS, everything)
    menu = next(i for i, op in enumerate(rei['sunday_loop']) if op.code == 0x28)
    insert(rei['sunday_loop'], menu, pc_scenes.RETURN, everything)
    town, school = rei['scr_ta_main'], rei['sa_sch']
    insert(town, next(i for i, op in enumerate(town) if op.code == 0x17), pc_scenes.WINDOW, everything)
    insert(rei['sa_inputsch'], 0, pc_scenes.SCHEDULE, everything)
    chances = [i for i, op in enumerate(school[:90]) if op.code == 0x5f]
    assert [school[i].args[0] for i in chances] == [5, 2, 2] and school[chances[-1] + 1].code == 0x59
    insert(school, chances[-1] + 1, pc_scenes.SCHOOL, everything)

    add_costumes((rei, asuka))

    strings, ids = {}, {}
    for version, scripts in (('rei', rei), ('ds', extra), ('asuka', asuka), ('battle', groups['battle']), ('title', groups['title'])):
        for name, ops in scripts.items():
            bases = [ids[v, name] for v in ('rei', 'asuka', 'battle') if (v, name) in ids]
            ids[version, name] = name_strings(name, ops, version, bases, strings)
    reached = unreached(groups)
    report['unreached'] = {route: {name: [op.args[TEXT[op.code]] for op in texts(ops) if op not in reached] for name, ops in scripts.items()}
                           for route, scripts in groups.items()}
    if finished:
        add_pc_voices(rei, json.loads(PC_VOICES.read_text()))
        report['ds'], report['words'], report['battle'] = add_ds_passages(groups, strings)
    return groups, strings, report


def write(path, value, by_line=True):
    """JSON with one script, or one string, per line, so changes are easy to compare."""
    path.parent.mkdir(parents=True, exist_ok=True)
    dump = lambda v: json.dumps(v, ensure_ascii=False, separators=(',', ':'))
    path.write_text('{\n' + ',\n'.join(f'{dump(str(k))}:{dump(v)}' for k, v in value.items()) + '\n}\n', encoding='utf-8')


def main():
    groups, strings, report = build()
    for route, scripts in groups.items():
        others = {'rei': [groups['extra']], 'asuka': [groups['extra']], 'extra': [groups['rei'], groups['asuka']]}.get(route, [])
        out = number(scripts, others)
        write(DATA / f'scripts_{route}.json', out)
        lost = sum(map(len, report['unreached'][route].values()))
        lines = sum(len(texts(ops)) for ops in scripts.values())
        print(f'{route}: {len(out)} scripts, {sum(map(len, out.values()))} instructions, {lines} texts ({lost} never reached)')
    files, table_text, quiz_text, revised = export_tables.export(groups, strings, report['words'], VOICE_NUMBER)
    assert not set(strings) & set(table_text)
    write(DATA / 'lang/ja.json', strings | table_text)
    write(DATA / 'lang/ja-quiz.json', quiz_text)
    write(ROOT / 'notes/ds_table_text.json', revised)  # align_ds_text.py puts these into ja-ds.json
    files['battle'] = report['battle']
    for name, table in files.items():
        write(DATA / f'{name}.json', table)
    voices, moved, unsure = report['battle voices']
    print(f'{len(strings)} script strings, {len(table_text)} from tables, {len(quiz_text)} in the quiz; battle test voices: {voices} lines, {moved} numbers corrected, unsure {unsure}')
    print('\n'.join(FIXES))
    for route, (total, _) in report['ds'].items():
        print(f'DS passages, {route}: ' + ', '.join(f'{v} {k}' for k, v in total.items()))
    (ROOT / 'notes/ds_passages.txt').write_text('\n'.join(line for _, lines in report['ds'].values() for line in lines) + '\n')
    notes = {route: {name: ids for name, ids in scripts.items() if ids} for route, scripts in report['unreached'].items()}
    write(ROOT / 'notes/unreached_text.json', notes)


if __name__ == '__main__':
    sys.exit(main())
