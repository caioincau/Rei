"""Check data/ against the discs and the asset manifest. Reads only the finished JSON, not the compiler's own state.

  1  every PS2 instruction is still there, in order, and every jump goes where it went (only known repairs may differ)
  2  every jump, picture, sound, voice, film and string id resolves; no script runs off its end; no text is unused
  3  text holds only known placeholders and characters
  4  the PC-only scenes play the PC script's voices in its order
  5  the tables: items, outfits, rooms, shops, endings, album, word lessons, messages, quiz

Usage: python3 tools/check_data.py [-v]      (-v lists every difference from the discs)
"""
import json
import re
import sys
from collections import Counter, defaultdict
from difflib import SequenceMatcher
from itertools import product
from pathlib import Path

from decode_scd import LAYOUT, Archive

ROOT = Path(__file__).resolve().parent.parent
LAYOUT = LAYOUT | {0xa0: 'v', 0xa1: 'v', 0xa2: 'v', 0xa3: 'vv', 0xa4: 'a', 0xa5: 'vv'}
ARCHIVES = {'rei': 'AYA.SCD', 'asuka': 'ASUKA.SCD', 'battle': 'BATTLE.SCD', 'title': 'TITLE.SCD'}
TEXT = {0x0a: 0, 0x3d: 1, 0x74: 1}
PICTURE = {0x0d: 0, 0x0e: 0, 0x13: 2, 0x23: 1, 0x24: 1, 0x45: 0, 0x67: 0, 0x87: 1, 0x8e: 1}
ENDS = {0x00, 0x01, 0x02, 0x04, 0x06}
CHOICES = {0x3e, 0x41, 0x43}  # they always go to one of the places listed before them
CODES = {'\\1': '{surname}', '\\2': '{firstname}', '\\3': '{gold}', '\\4': '{price}', '\\i': '{item}', '\\d': '{outfit}'}
CODES |= {f'${n}': f'{{word{n}}}' for n in range(8)} | {f'R{n}': f'{{number{n}}}' for n in range(4)}
KNOWN = set(CODES.values()) | {'{said}'} | {f'{{topic{n}}}' for n in range(1, 7)}

# Left out of d014 on purpose: a remark about a schoolgirl's figure.
LEFT_OUT = {f'v2140{n}' for n in range(18, 26)}

# Slips of the original repaired in compile_master.restore(). Any other difference from the discs is a problem.
REPAIRS = {
    'rei scr_da29': 1,     # Rei's line labelled as the player's
    'rei scr_ea083': 7,    # the search for a question she has not asked yet never ended
    'asuka ss_sea': 1,     # a stray jump over her reactions
    'asuka ss_hosp': 2,    # two jumps to the wrong illness
    'asuka scr_es033': 1,  # one fighter's defence given to another
    'asuka scr_es118': 1,  # two replies pointing at the same silent one
}

problems, notes = [], []


def data(name):
    def once(pairs):
        assert len(dict(pairs)) == len(pairs), f'{name}: a key appears twice'
        return dict(pairs)
    return json.loads((ROOT / f'data/{name}.json').read_text(), object_pairs_hook=once)


def expect(good, message):
    if not good:
        problems.append(message)
    return good


# --- 1. against the discs -------------------------------------------------------------

def disc_text(text):
    for code, name in CODES.items():
        text = text.replace(code, name)
    return text.replace('\r', '').replace('\\', '')


def from_disc(route):
    """{script: [[code, args]]} with jumps as (script, number)."""
    archive, place, out = Archive(ARCHIVES[route]), {}, {}
    for name in archive.entries:
        out[name] = []
        for n, (at, code, args) in enumerate(archive.decode(name)):
            place[at] = name, n
            out[name].append([code, list(args)])
    for ops in out.values():
        for op in ops:
            code, args = op
            for i, kind in enumerate(LAYOUT[code]):
                if kind == 'a':
                    args[i] = place[args[i]]
                elif kind == 'v' and args[i] > 0x7fff:
                    args[i] -= 0x10000
                elif kind == 's':
                    if TEXT.get(code) == i:
                        args[i] = disc_text(args[i])
                        if code == 0x3d:
                            args[i] = args[i].rstrip('　')
                    elif PICTURE.get(code) == i and args[i] != 'ROOM':
                        args[i] = args[i].lower()
                elif kind == 'F':
                    args[i] = [face.lower() for face in args[i]]
    return out


def place_of(jump, name):
    if isinstance(jump, int):
        return name, jump
    script, n = jump.split(':')
    return script, int(n)


def signature(code, args, name, strings=None):
    """An instruction without its jumps, to pair the two versions up."""
    out = [code]
    for i, kind in enumerate(LAYOUT[code]):
        if kind == 'a':
            continue
        value = args[i]
        if strings and TEXT.get(code) == i:
            value = f'DS {value}' if '@ds' in value else strings[value]
        out.append(tuple(value) if isinstance(value, list) else value)
    return tuple(out)


def compare(route, scripts, strings):
    disc, count, differs = from_disc(route), Counter(), defaultdict(list)
    expect(set(disc) == set(scripts), f'{route}: scripts differ: {set(disc) ^ set(scripts)}')
    pair, theirs = {}, {}
    for name, ops in disc.items():
        now = scripts[name]
        a = [signature(code, args, name) for code, args in ops]
        b = [signature(op[0], op[1:], name, strings) for op in now]
        if route == 'battle':  # its voices were renumbered
            a, b = [[s if s[0] != 0x1c else (0x1c,) for s in side] for side in (a, b)]
        for start, to, size in SequenceMatcher(None, a, b, False).get_matching_blocks():
            for k in range(size):
                pair[name, start + k] = to + k
                theirs[name, to + k] = start + k
        for i, sign in enumerate(a):
            if (name, i) not in pair:
                count['not found'] += 1
                differs[f'{route} {name}'].append(f'disc instruction {i} is gone or changed: {sign}')
        count['same'] += len(ops)
        count['added'] += len(now) - sum((name, i) in theirs for i in range(len(now)))
    count['same'] -= count['not found']

    def leads_to(here, goal):
        """Does `here` run through added instructions to `goal`?"""
        name, n = here
        return name == goal[0] and n <= goal[1] and all((name, k) not in theirs for k in range(n, goal[1]))

    for name, ops in disc.items():
        for i, (code, args) in enumerate(ops):
            if (name, i) not in pair:
                continue
            now = scripts[name][pair[name, i]]
            for k, kind in enumerate(LAYOUT[code]):
                if kind != 'a':
                    continue
                count['jumps'] += 1
                script, n = args[k]
                if (script, n) not in pair or not leads_to(place_of(now[k + 1], name), (script, pair[script, n])):
                    count['jumps moved'] += 1
                    differs[f'{route} {name}'].append(f'jump at {i} went to {script}:{n}, now {now[k + 1]}')
    for where, found in differs.items():
        notes.extend(f'{where}: {what}' for what in found)
        if len(found) != REPAIRS.get(where, 0):
            problems.extend(f'{where}: {what}' for what in found)
    for where, expected in REPAIRS.items():
        if where.startswith(f'{route} '):
            expect(len(differs[where]) == expected, f'{where}: the repair is missing')
    return count


# --- 2. references --------------------------------------------------------------------

def references(groups, strings, assets):
    used, kinds = set(), defaultdict(set)
    scripts_of = {'rei': ('rei', 'extra'), 'asuka': ('asuka', 'extra'), 'extra': ('extra', 'rei', 'asuka')}

    def find(route, script):
        return next((groups[r][script] for r in scripts_of.get(route, (route,)) if script in groups[r]), None)

    def asset(name, where):
        kinds['asset'].add(name)
        expect(name in assets, f'{where}: no asset {name}')

    for route, scripts in groups.items():
        for name, ops in scripts.items():
            for i, (code, *args) in enumerate(ops):
                where = f'{route} {name}:{i}'
                if not expect(code in LAYOUT, f'{where}: unknown instruction {code:#x}'):
                    continue
                for k, kind in enumerate(LAYOUT[code]):
                    value = args[k]
                    if kind == 'a':
                        script, n = place_of(value, name)
                        target = find(route, script)
                        expect(target is not None and 0 <= n < len(target), f'{where}: jump to {value}')
                    elif TEXT.get(code) == k:
                        used.add(value)
                        expect(value in strings, f'{where}: no text {value}')
                    elif PICTURE.get(code) == k and value != 'ROOM':
                        asset(value, where)
                    elif kind == 'F':
                        expect(len(value) == 10, f'{where}: {len(value)} portraits')
                        for face in value:
                            asset(face, where)
                if code == 0x1c:
                    for voice in args:
                        for one in voice if isinstance(voice, list) else [voice]:
                            asset(one if isinstance(one, str) else f'voice{one}', where)
                elif code in (0x19, 0x1b):
                    asset(f'{"bgm" if code == 0x19 else "se"}{args[0]}', where)
                elif code == 0x01:
                    expect(args[1] in groups[{'aya': 'rei'}.get(args[0], args[0])], f'{where}: loads {args}')
            expect(ops[-1][0] in ENDS | CHOICES or ops[-1][0] == 0x31, f'{route} {name}: runs off its end after {ops[-1]}')
    return used, kinds


# --- 3. text --------------------------------------------------------------------------

def text(strings, revised, quiz):
    for name, value in [*strings.items(), *quiz.items(), *((k, page) for k, v in revised.items() for page in (v if isinstance(v, list) else [v]))]:
        for mark in re.findall(r'\{[^}]*\}?|\}', value):
            expect(mark in KNOWN, f'{name}: unknown placeholder {mark}')
        odd = {c for c in value if (ord(c) < 32 and c != '\n') or c in '\\\ufffd' or 0xe000 <= ord(c) <= 0xf8ff}
        expect(not odd, f'{name}: odd characters {odd}')
        # Half-width katakana is what mis-read bytes look like. (The game itself has a few half-width dots.)
        expect(not re.search('[\uff66-\uff9f]', value), f'{name}: half-width kana in {value!r}')
        expect('%s' not in value or name.startswith('quiz:'), f'{name}: unfilled %s')
    for name in revised:
        expect(name in strings, f'ja-ds: no line {name}')


# --- 4. the PC scenes -----------------------------------------------------------------

def pc_scenes(extra):
    """The voices of each PC-only scene, in order. Rei's play from the PS2 disc under the same names."""
    pc = json.loads((ROOT / 'pc-port/Ayanami Engine/game.json').read_text())
    disc = [line.strip()[:-4].lower() for line in (ROOT / 'notes/ps2_afs_voice.txt').read_text().splitlines()]
    assets = json.loads((ROOT / 'dist/assets/manifest.json').read_text())
    for name, ops in extra.items():
        scene = name.removeprefix('pc_')
        if not (name.startswith('pc_d') or name in ('e085', 'e013')):
            continue
        now = [op[1].removeprefix('pc_') if isinstance(op[1], str) else disc[op[1]] for op in ops if op[0] == 0x1c]
        then = [args.strip().lower() for op, args, *_ in pc[scene]['code'] if op == 'voice']
        silent = [v for v in then if v not in now]
        if [v for v in then if v in now] != now:
            problems.append(f'{name}: voices out of order')
        for voice in set(silent) - LEFT_OUT:
            expect(f'pc_{voice}' not in assets and voice not in disc, f'{name}: {voice} has a recording but is not played')
    return sum(name.startswith('pc_d') for name in extra)


# --- 5. tables ------------------------------------------------------------------------

def tables(groups, strings, quiz_text, assets):
    items, rules, endings, album = map(data, ('items', 'rules', 'endings', 'album'))
    words, talk, quiz = map(data, ('mentalcare', 'talk', 'quiz'))
    used = set()

    def says(name, where=strings):
        used.add(name)
        expect(where.get(name), f'no text {name}')

    def seen(name, where):
        expect(name in assets, f'{where}: no asset {name}')

    expect(list(map(int, items)) == list(range(113)), 'items are not 0-112')
    for n, item in items.items():
        for part in ('short', 'name', 'text'):
            says(f'item:{n}.{part}')
        icon, *frame = item['icon']
        seen(icon, f'item {n}')
        expect(not frame or frame[0] < len(assets[icon]['frames']), f'item {n}: no frame {frame}')
        expect(all(0 <= stat < 24 and change for stat, change in item['stats']), f'item {n}: {item["stats"]}')

    sold = set()
    for girl in ('rei', 'asuka'):
        table = rules[girl]
        expect(len(table['stats']) == 24 and all(0 <= a <= b for a, b in table['stats']), f'{girl}: starting stats')
        for n, outfit in table['outfits'].items():
            expect(len(outfit['pictures']) == 11, f'{girl} outfit {n}')
            for name in outfit['pictures']:
                seen(name, f'{girl} outfit {n}')
        for shop, stock in table['shops'].items():
            for n in sum(stock, []) if shop == 'anim' else stock:
                sold.add(n)
                expect(items[str(n)]['for'] in (girl, 'both'), f'{girl} {shop}: item {n} is for {items[str(n)]["for"]}')
        dresses = {o['item'] for o in table['outfits'].values()} - {None}
        expect(all(items[str(n)]['for'] in (girl, 'both') for n in dresses), f'{girl}: outfit of the other girl')
        fixed = {tuple(row[:2]) for row in table['dates']['fixed']}
        drawn = [tuple(entry['event']) for entry in table['dates']['drawn']]
        expect(len(fixed) == len(table['dates']['fixed']) and len(set(drawn)) == len(drawn), f'{girl}: an event has two dates')
        expect(not fixed & set(drawn), f'{girl}: both fixed and drawn: {fixed & set(drawn)}')
        days = [row[2:] for row in table['dates']['fixed']] + [day for entry in table['dates']['drawn'] for day in entry['days']]
        for month, day in days:
            expect(1 <= month <= 12 and 1 <= day <= (31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31)[month - 1], f'{girl}: {month}-{day}')
    notes.append('items in no shop: ' + ', '.join(strings[f'item:{n}.short'] for n in items if int(n) not in sold))
    for a, b, c in product(range(4), repeat=3):
        seen(f'ay_bg{a}{b}{c}', 'room')
    seen('h002', 'room')
    for name in strings:
        if name.startswith('stat:'):
            used.add(name)

    everything = {name for scripts in groups.values() for name in scripts}
    expect([len(endings[g]['scripts']) for g in ('rei', 'asuka', 'pc')] == [40, 28, 14], 'endings: not 40, 28 and 14')
    for girl, mark in (('rei', 'da'), ('asuka', 'ds')):
        expect(set(endings[girl]['scripts']) <= everything, f'{girl}: ending without a script')
        chosen = [rule['ending'] for rule in endings[girl]['rules']]
        expect(len(set(chosen)) == len(chosen) and set(chosen) == set(range(1, max(chosen) + 1)), f'{girl}: job endings {sorted(chosen)}')
        expect(not {k: v for k, v in endings[girl]['rules'][-1].items() if k == 'least' and v}, f'{girl}: the last ending has conditions')
    rows = endings['pc']['rules']
    chosen = {row['ending'] for row in rows['rows']} | {e for row in rows['highest'].values() for e in row}
    expect(chosen >= set(endings['pc']['scripts']), f'PC endings never chosen: {set(endings["pc"]["scripts"]) - chosen}')
    expect(all(e in everything or f'scr_da{e:02}' in everything for e in chosen), 'PC rules: no such ending')

    for section, entries in album.items():
        for entry in entries:
            if 'movie' in entry:
                seen(entry['movie'], 'album')
            else:
                expect(entry['script'] in everything, f'album {entry}')
            says(f'album:{entry["picture"] or entry.get("script") or entry["movie"]}')
            if entry['picture']:
                seen(entry['picture'], 'album')
        names = [entry['picture'] for entry in entries if entry['picture']]
        expect(len(set(names)) == len(names), f'album {section}: a picture appears twice')
    expect([len(album[k]) for k in ('rei_endings', 'asuka_endings', 'rei', 'asuka', 'extras')] == [40, 28, 78, 71, 18], 'album sizes')
    ends = [entry['script'] for k in ('rei_endings', 'asuka_endings') for entry in album[k]]
    expect(sorted(ends) == sorted(endings['rei']['scripts'] + endings['asuka']['scripts']), 'album: an ending is missing or double')

    spelling = {}
    for n in range(1, words['topics'] + 1):
        says(f'word:{n}')
        for word in strings[f'word:{n}'].split('\n'):
            expect(spelling.setdefault(word, n) == n, f'{word} is two topics')
    # Every way through the questions ends in an answer that only names choices already made.
    paths = 0

    def walk(node, made):
        nonlocal paths
        question = words['questions'][str(node)]
        if question.get('mood'):
            for mood in range(12):
                says(f'answer:mood{node}.{mood}')
            paths += 1
            return
        says(f'question:{node}')
        if 'pc_voice' in question:
            says(f'question:{node}@pc')
        for key in ('voice', 'pc_voice'):
            if key in question:
                seen(f'voice{question[key]}', f'question {node}')
        ask(question['list'], made)

    def ask(n, made):
        nonlocal paths
        table = words['lists'][str(n)]
        for k, child in enumerate(table['choices']):
            says(f'choice:{n}.{k}')
            given = made + [f'choice:{n}.{k}.word' in strings]
            used.add(f'choice:{n}.{k}.word')
            if child is not None:
                walk(child, given)
                continue
            says(f'answer:{n}')
            paths += 1
            for step in map(int, re.findall(r'\{topic(\d)\}', strings[f'answer:{n}'])):
                expect(step <= len(given) and given[step - 1], f'answer {n} uses choice {step}, but the path is {given}')
        expect(len(made) < 6, f'list {n}: more than six steps')

    ask(words['root'], [])
    used.update(('question:root', 'answer:family.0', 'answer:family.1'))
    for n in range(len(talk['patterns'])):
        for column in range(5):
            says(f'talk:{n}.{column}.her')
            says(f'talk:{n}.{column}.you')

    raw = json.loads((ROOT / 'work/data/ds_quiz.json').read_text())
    asked = 0
    for r, entry in enumerate(raw):
        expect(quiz_text[f'quiz:{r}.intro'] == entry['intro'] and len(entry['questions']) == 10, f'quiz round {r}')
        for q, question in enumerate(entry['questions']):
            choices = [quiz_text[f'quiz:{r}.{q}.{c}'] for c in range(4)]
            # One question of the DS offers the same wrong answer twice.
            expect(choices == question['choices'] and choices.count(choices[0]) == 1 and all(choices), f'quiz {r}.{q}: {choices}')
            expect(quiz_text[f'quiz:{r}.{q}.q'] == question['question'] != '', f'quiz {r}.{q}: question')
            asked += 1
    expect(asked == 630, f'{asked} quiz questions')
    covered = [n for genre in quiz['genres'] for start, count in (genre['rounds'], genre['order']) for n in range(start, start + count)]
    expect(sorted(covered) == list(range(63)), 'quiz: rounds are not each in one genre')
    for n, (voice, face, *to) in enumerate(quiz['lines']):
        seen(voice, f'quiz line {n}')
        seen(face, f'quiz line {n}')
        expect(quiz_text.get(f'quiz:line.{n}'), f'quiz line {n}: no text')
        expect(not to or to[0] in quiz['members'], f'quiz line {n}: said to {to}')
    spans = sorted(tuple(span) for member in quiz['members'].values() for span in member['lines'].values())
    expect(sum(count for _, count in spans) == len(quiz['lines']) and all(a + n == b for (a, n), (b, _) in zip(spans, spans[1:])),
           'quiz: members\' lines overlap or leave gaps')
    for who, member in quiz['members'].items():
        expect(quiz_text.get(f'quiz:name.{who}') and len(member['hours']) == 24 and len(member['skill']) == 7
               and max(member['hours']) < len(quiz['doing']) and member['seconds'][0] < member['seconds'][1], f'quiz member {who}')
    for n, level in enumerate(quiz['levels']):
        expect(level['players'] - 1 <= len(level['members']) and level['genres'] and level['seconds'], f'quiz level {n}')
    for when, voice in quiz['host'].items():
        seen(voice, f'quiz host, {when}')
    in_scripts = {v for scripts in groups.values() for ops in scripts.values() for op in ops if op[0] == 0x1c for v in op[1:2]}
    for theirs, voice in rules['ds_voices'].items():
        seen(voice, 'DS voices')
        expect(int(theirs) in in_scripts, f'DS voices: no script plays voice {theirs}')
    players = set(rules['player_voices'])
    for scripts in groups.values():
        for name, ops in scripts.items():
            for op, after in zip(ops, ops[1:]):
                if op[0] == 0x1c and after[0] == 0x0a:
                    line, theirs = strings[after[1]], {v for arg in op[1:] for v in (arg if isinstance(arg, list) else [arg])}
                    mine = line.startswith(('{surname}「', '{surname}（', '{surname}『', 'ぼく「')) or name == 'scr_ra_gds'
                    expect(theirs <= players if mine else not theirs & players, f'{after[1]}: wrong side of the player\'s voices')
    placed = {*in_scripts, *rules['ds_voices'].values(), *quiz['host'].values(), *(line[0] for line in quiz['lines'])}
    spare = {name for name in assets if re.fullmatch(r'ds_voice\d+', name)} - placed
    expect(not spare, f'DS voices nothing plays: {sorted(spare)}')
    return used, paths


def main():
    groups = {route: data(f'scripts_{route}') for route in (*ARCHIVES, 'extra')}
    strings, revised, quiz_text = data('lang/ja'), data('lang/ja-ds'), data('lang/ja-quiz')
    assets = json.loads((ROOT / 'dist/assets/manifest.json').read_text())
    for route in ARCHIVES:
        count = compare(route, groups[route], strings)
        print(f'{route}: {count["same"]} disc instructions kept, {count["not found"]} gone or changed, {count["added"]} added; '
              f'{count["jumps"]} jumps, {count["jumps moved"]} go elsewhere')
    used, kinds = references(groups, strings, assets)
    text(strings, revised, quiz_text)
    scenes = pc_scenes(groups['extra'])
    more, paths = tables(groups, strings, quiz_text, assets)
    unused = set(strings) - used - more
    expect(not unused, f'{len(unused)} texts nothing uses: {sorted(unused)[:8]}')
    print(f'{len(strings)} texts, {len(revised)} DS versions, {len(quiz_text)} quiz texts; {len(kinds["asset"])} pictures and sounds in scripts; '
          f'{scenes} PC endings; {paths} ways through the word questions')
    if '-v' in sys.argv:
        print('\n'.join(notes))
    print(f'{len(problems)} problems')
    print('\n'.join(problems[:60]))
    return bool(problems)


if __name__ == '__main__':
    sys.exit(main())
