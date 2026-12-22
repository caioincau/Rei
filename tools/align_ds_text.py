"""Match the DS version's rewritten text to the PS2 lines.

Writes data/lang/ja-ds.json: {string id: DS text}, only where the DS words differ. A list is one PS2 line
the DS shows on several pages; "" is the second half of two PS2 lines the DS joined into one.
Whatever has no counterpart is listed in notes/ds_text_report.txt.

Usage: python3 tools/align_ds_text.py
"""
import json
import re
from collections import Counter
from difflib import SequenceMatcher
from functools import lru_cache
from pathlib import Path

import nds_images as nds
from compile_master import CODE, CODES
from decode_scd import Archive

ROOT = Path(__file__).resolve().parent.parent
FILES = {'rei': 'aya.scd', 'asuka': 'asuka.scd'}
SAME = str.maketrans('０１２３４５６７８９？！　・', '0123456789?! …')
GAP, LOWEST = -0.12, 0.34
DS_VOICE = 0x11


@lru_cache(None)
def plain(text):
    """The words alone: without spaces, dots and stretched marks, which the DS changes everywhere."""
    text = re.sub(r'\{\w+\}', '@', text).translate(SAME)
    return re.sub(r'[\s…。、.,~～ー♪!?―-]', '', text)


@lru_cache(None)
def alike(a, b):
    a, b = plain(a), plain(b)
    if a == b:
        return 1.0
    if not a or not b:
        return 0.0
    who = (a.partition('「')[0] if '「' in a else '') == (b.partition('「')[0] if '「' in b else '')
    return SequenceMatcher(None, a, b, False).ratio() * (1 if who else 0.8)


def ds_lines(archive, name, voices):
    """(text, PS2 voice number or None, is a choice) for each text of a DS script."""
    out, voice = [], None
    for _, op, args in archive.decode(name):
        if op == DS_VOICE:
            # The map gives the PS2 recording a DS voice comes from, or None when only the DS has it.
            found = voices.get(str(args[0]))
            voice = int(found.removeprefix('voice')) if found else f'ds{args[0]}'
        elif op in (0x0a, 0x36):
            text = next(a for a in args if isinstance(a, str))
            text = CODE.sub(lambda m: CODES[m[0]], text.replace('\r', '').replace('\\r', '')).replace('\\n', '\n')
            out.append((text.rstrip('　'), voice if op == 0x0a else None, op == 0x36))
            voice = None
    return out


def ps2_lines(ops, strings):
    out, voice = [], None
    for op, *args in ops:
        if op == 0x1c:
            voice = args[0] if isinstance(args[0], int) else None
        elif op in (0x0a, 0x3d):
            key = args[0] if op == 0x0a else args[1]
            if '@ds' in key:  # already one of the DS's own lines
                continue
            out.append((strings[key], voice if op == 0x0a else None, op == 0x3d, key))
            voice = None
    return out


def score(old, new):
    """How well a run of PS2 lines fits a run of DS lines. One of the runs is a single line."""
    if any(line[2] != old[0][2] for line in old + new):
        return -9
    words = alike(''.join(line[0] for line in old), ''.join(line[0] for line in new))
    voices = {line[1] for line in old} - {None}, {line[1] for line in new} - {None}
    if voices[0] and voices[1]:
        shared = bool(voices[0] & voices[1])
        words = max(words, 0.6) if shared and words > 0.1 else words + (0.1 if shared else -0.25)
    if words < LOWEST and not (plain(old[0][0]) == plain(new[0][0])):
        return -9
    return words - (len(old) + len(new) - 2) * 0.22


STEPS = [(1, 1), (1, 2), (2, 1), (1, 3)]


def align(old, new):
    """Best order-keeping match: a list of (PS2 indexes, DS indexes), either side may be empty."""
    # Stretches that read the same on both are settled first; only what lies between needs the search.
    words = [[(plain(line[0]), line[2]) for line in side] for side in (old, new)]
    pairs, i, j = [], 0, 0
    for a, b, size in SequenceMatcher(None, *words, False).get_matching_blocks():
        if size and sum(len(w) for w, _ in words[0][a:a + size]) < 12:
            continue
        pairs += [([i + x for x in p], [j + y for y in q]) for p, q in search(old[i:a], new[j:b])]
        pairs += [([a + k], [b + k]) for k in range(size)]
        i, j = a + size, b + size
    return moved(old, new, pairs)


def moved(old, new, pairs):
    """Lines left over on both sides that say the same thing: the DS plays some scenes in another order."""
    lone = [[p[side][0] for p in pairs if not p[1 - side]] for side in (0, 1)]
    found = sorted(((score([old[i]], [new[j]]), -abs(i - j), i, j) for i in lone[0] for j in lone[1]), reverse=True)
    home = {}
    for value, _, i, j in found:
        if value >= 0.72 and i not in home and j not in home.values() and plain(old[i][0]).strip('「」@綾波アスカ'):
            home[i] = j
    # Short lines are only trusted beside a pair that is already settled.
    settled = {a[-1]: b[-1] for a, b in pairs if a and b} | home
    waiting = [(i, step) for i in settled for step in (-1, 1)]
    while waiting:
        i, step = waiting.pop()
        a, b = i + step, settled[i] + step
        if a in lone[0] and b in lone[1] and a not in home and b not in home.values() and score([old[a]], [new[b]]) > -5:
            home[a] = settled[a] = b
            waiting.append((a, step))
    taken = set(home.values())
    return [([i for i in p[0]], [home[p[0][0]]]) if not p[1] and p[0][0] in home else p
            for p in pairs if p[0] or p[1][0] not in taken]


def search(old, new):
    best = [[0.0] * (len(new) + 1) for _ in range(len(old) + 1)]
    back = [[None] * (len(new) + 1) for _ in range(len(old) + 1)]
    for i in range(len(old) + 1):
        for j in range(len(new) + 1):
            if not i and not j:
                continue
            options = []
            if i:
                options.append((best[i - 1][j] + GAP, (1, 0)))
            if j:
                options.append((best[i][j - 1] + GAP, (0, 1)))
            for a, b in STEPS:
                if i >= a and j >= b and abs(i / len(old) - j / len(new)) < 0.35 + 6 / min(len(old), len(new)):
                    value = score(old[i - a:i], new[j - b:j])
                    if value > -5:
                        options.append((best[i - a][j - b] + value, (a, b)))
            best[i][j], back[i][j] = max(options)
    pairs, i, j = [], len(old), len(new)
    while i or j:
        a, b = back[i][j]
        pairs.append((list(range(i - a, i)), list(range(j - b, j))))
        i, j = i - a, j - b
    return pairs[::-1]


def main():
    strings = json.loads((ROOT / 'data/lang/ja.json').read_text())
    voices = json.loads((ROOT / 'notes/ds_map.json').read_text())['voices']
    voices = {str(k): v for k, v in (voices.items() if isinstance(voices, dict) else enumerate(voices))}
    out, votes, report, total = {}, {}, [], Counter()
    for route, file in FILES.items():
        archive = Archive(file, nds.read(file))
        scripts = json.loads((ROOT / f'data/scripts_{route}.json').read_text())
        count = Counter()
        for name in sorted(archive.entries):
            new = ds_lines(archive, name, voices)
            if name not in scripts:
                report.append(f'\n{route} {name}: only on the DS, {len(new)} lines')
                continue
            old = ps2_lines(scripts[name], strings)
            if not new or not old:
                continue
            lines = []
            last = 'the start'
            for a, b in align(old, new):
                if a:
                    last = old[a[-1]][3]
                if a and b:
                    count['matched'] += len(a)
                    texts = [new[j][0] for j in b]
                    kind = 'split' if len(b) > 1 else 'joined' if len(a) > 1 else 'same' if old[a[0]][0] == texts[0] else 'changed'
                    count[kind] += len(a)
                    values = [texts if len(b) > 1 else texts[0]] + [''] * (len(a) - 1)
                    for i, value in zip(a, values):
                        votes.setdefault(old[i][3], []).append((json.dumps(value, ensure_ascii=False), route, name))
                elif a:
                    count['only PS2'] += 1
                    lines.append(f'  - {old[a[0]][3]}  {old[a[0]][0]}')
                else:
                    count['only DS'] += 1
                    lines.append(f'  + after {last}  {new[b[0]][0]}')
            if lines:
                report += [f'\n{route} {name}: {len(old)} PS2 lines, {len(new)} DS lines', *lines]
        missing = sum(len(ps2_lines(scripts[n], strings)) for n in scripts if n not in archive.entries)
        total[route] = count
        print(f'{route}: ' + ', '.join(f'{v} {k}' for k, v in count.most_common()) + f'; {missing} lines in scripts the DS dropped')
    split = 0
    for key, found in votes.items():
        ranked = Counter(v for v, *_ in found).most_common()
        split += len(ranked) > 1
        value = json.loads(ranked[0][0])
        if value != strings[key]:
            out[key] = value
    out |= json.loads((ROOT / 'notes/ds_table_text.json').read_text())  # items, from export_tables.py
    (ROOT / 'data/lang/ja-ds.json').write_text(json.dumps(out, ensure_ascii=False, indent=0, sort_keys=True) + '\n')
    (ROOT / 'notes/ds_text_report.txt').write_text('- only on the PS2, + only on the DS\n' + '\n'.join(report) + '\n')
    print(f'{len(out)} lines differ on the DS; {split} shared strings got different DS texts in different places')


if __name__ == '__main__':
    main()
