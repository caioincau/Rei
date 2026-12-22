"""Match the PC version's own recordings to the lines of Rei's PS2 route.

Writes notes/pc_voices.json, which compile_master.py builds into scripts_rei.json, and a report:
  protagonist  {string id: voice}  the player's lines, which only the PC version voices
  takes        {string id: voice}  other characters' lines the PC version recorded differently

The PC text is Russian, so lines are matched by sound: a speech recogniser wrote down every voice the
PS2 scripts do not play (work/asr/pc_only.json, unused.json), and that is compared with the PS2 text, both spelled out in kana.
Voices both versions share are the anchors. A line that sits between the same two anchors in both
versions gets the benefit of the doubt; one that does not must match almost exactly.

Run with work/asr/venv/bin/python, which has pykakasi.
"""
import json
import re
import sys
from collections import Counter, defaultdict
from difflib import SequenceMatcher
from functools import lru_cache
from pathlib import Path

import numpy as np
import pykakasi

import compile_master
from compile_master import VOICE_NAMES

ROOT = Path(__file__).resolve().parent.parent
GAME = ROOT / 'pc-port/Ayanami Engine/game.json'
# What the recogniser heard: the voices only the PC version has, and those the PS2 disc has too but never plays.
HEARD = json.loads((ROOT / 'work/asr/pc_only.json').read_text()) | json.loads((ROOT / 'work/asr/unused.json').read_text())
AUDIO = {k[3:] for k in json.loads((ROOT / 'dist/assets/manifest.json').read_text()) if re.match(r'pc_v\d', k)} | set(HEARD)
# The player speaks as `user`, or as "I" before being asked for a name.
PLAYER = re.compile(r'^("(@.)*"\s*,)?\s*user\s*,|^"@cЯ:')
PS2_PLAYER = re.compile(r'^(\{surname\}|ぼく)[「（]')
OWN_SCENES = {'e085', 'e013'}  # compiled from pc_scenes.py

# Scenes with the same lines but no shared voices: only the player speaks in them, or everything was recorded again.
SAME_SCENES = {'sa_mov': {'a007'}, 'sa_park': {'a007'}, 'sa_sea': {'a007'}, 'ay_monday': {'smain02'}, 'scr_ra_gds': {'goods01'},
               **{f'scr_ta_{shop}': {'shop01'} for shop in ('hand', 'game', 'matk', 'tsut', 'anim', 'sphi', 'dinr')}}

# Places where the recogniser cannot help (a cry, a mouth full of ice), checked by hand.
PLACED_BY_HAND = {
    'scr_ea009:10': 'v009004', 'scr_ea009:21': 'v009009', 'scr_ea009:23': 'v009011', 'scr_ea020:4': 'v020005',
    'scr_ea023:25': 'v023016', 'scr_ea040:153': 'v040137', 'scr_ea056:84': 'v056079', 'scr_ea058:16': 'v058009',
    'scr_ea064:5': 'v064002', 'scr_ea094:4': 'v094004', 'scr_ea094:6': 'v094006', 'scr_ta_park:32': 'v089122',
    'sa_park:42': 'v308035', 'sa_park:43': 'v308036', 'sa_park:44': 'v308037',
    'sa_park:53': 'v308035', 'sa_park:54': 'v308036', 'sa_park:55': 'v308037',
    'scr_da26:25': 'v221023', 'scr_da03:25': 'v206023', 'scr_ea022:0': 'v022001',
    'scr_ea057:25': 'v057012',
    'scr_ea072:34': None,  # "it's a love letter": only on the PS2
}
TAKES_BY_HAND = {
    'scr_da03:6': ['v206007', 'v206008'],  # one line on the PS2, two recordings on the PC
    'scr_da12:4': 'v218005', 'scr_da12:6': 'v218007', 'scr_da12:8': 'v218009',
    'scr_da12:2': 'v218003',
    'scr_da17:0': 'v211001', 'scr_da17:2': 'v211003', 'scr_da17:4': 'v211005', 'scr_da17:14': 'v211015', 'scr_da17:16': 'v211017',
    # Each shop's clerk, in the PC version's order: welcome, thanks, sold out, not enough money, goodbye.
    **{f'scr_ta_{shop}:{line}': f'v{320000 + number}' for shop, lines in {
        'sphi': {0: 1, 5: 2, 6: 2, 7: 3, 8: 4, 1: 5}, 'tsut': {0: 6, 5: 7, 6: 8, 7: 9, 1: 10},
        'dinr': {0: 16, 5: 17, 7: 18, 1: 19}, 'matk': {0: 23, 5: 24, 19: 25}, 'anim': {0: 34, 5: 35, 6: 35, 7: 36, 8: 37, 1: 38},
    }.items() for line, number in lines.items()},
}

kakasi = pykakasi.kakasi()


@lru_cache(None)
def kana(text):
    """What a line sounds like, without its speaker, codes and punctuation."""
    text = re.sub(r'^[^「（]{0,12}(?=[「（])', '', text)
    text = re.sub(r'\{\w+\}', '', text)
    text = ''.join(part['hira'] for part in kakasi.convert(text))
    text = re.sub(r'[^ぁ-んァ-ヶー]', '', text.replace('ー', ''))
    return ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in text).translate(str.maketrans('ぁぃぅぇぉっゃゅょゎをぢづ', 'あいうえおつやゆよわおじず'))


class Line:
    """One line of dialogue. `before` and `after` are the nearest voices both versions have."""

    def __init__(self, scene, key, voice, player, text):
        self.scene, self.key, self.voice, self.player, self.text = scene, key, voice, player, text
        self.kana = kana(text)
        self.before = self.after = None

    def __repr__(self):
        return f'{self.scene} {self.key} {self.text}'


def add_anchors(lines, shared):
    for order, side in ((lines, 'before'), (lines[::-1], 'after')):
        last, count = None, 0
        for line in order:
            setattr(line, side, (last, count))
            last, count = (line.voice, 0) if line.voice in shared else (last, count + 1)


def ps2_lines():
    groups, strings, _ = compile_master.build(finished=False)
    scenes = {}
    for name, ops in groups['rei'].items():
        lines, voice = [], None
        for op in ops:
            if op.code == 0x1c:
                voice = VOICE_NAMES[op.args[0]]
            elif op.code == 0x0a:
                text = strings[op.args[0]]
                lines.append(Line(name, op.args[0], voice, bool(PS2_PLAYER.match(text)), text))
                voice = None
        scenes[name] = lines
    return scenes


def pc_lines(ps2_text):
    scenes = {}
    for name, scene in json.loads(GAME.read_text()).items():
        lines, voice = [], None
        for code in scene['code']:
            op, argument = code[0], str(code[1]) if len(code) > 1 else ''
            if op == 'voice':
                voice = argument.strip().lower()
            elif op == 'print' and voice:
                text = HEARD[voice][0] if voice in HEARD else ps2_text.get(voice, '')
                lines.append(Line(name, voice, voice, bool(PLAYER.match(argument)), text))
                voice = None
        scenes[name] = lines
    return scenes


@lru_cache(None)
def similar(a, b):
    """0 to 1. Saying a bit more or less costs little; saying something else costs a lot."""
    if not a or not b:
        return 0
    if len(a) > 40 and len(b) > 40 and abs(len(a) - len(b)) > 40:
        return 0
    return SequenceMatcher(None, a, b, False).ratio()


def bigrams(lines):
    index, rows = {}, []
    for line in lines:
        padded = f'^{line.kana}$'
        rows.append([index.setdefault(padded[i:i + 2], len(index)) for i in range(len(padded) - 1)])
    return index, rows


def shortlist(targets, pool, size=8):
    """For each target, the pool lines that share the most letter pairs."""
    index, rows = bigrams(targets + pool)
    table = np.zeros((len(rows), len(index)), np.float32)
    for i, row in enumerate(rows):
        np.add.at(table[i], row, 1)
    table /= np.linalg.norm(table, axis=1, keepdims=True) + 1e-6
    near = table[:len(targets)] @ table[len(targets):].T
    return np.argsort(-near, axis=1)[:, :size]


def context(a, b):
    """How well two lines' surroundings agree: 0 none, 1 one side, 2 both, plus a little for the same distance."""
    score = 0
    for side in ('before', 'after'):
        (va, na), (vb, nb) = getattr(a, side), getattr(b, side)
        if va and va == vb:
            score += max(0.4, 1 - 0.15 * abs(na - nb))
    return score


def find(target, candidates, linked):
    """The recording that fits a PS2 line best, as (score, similarity, context, PC line)."""
    found = None
    for line in candidates:
        likeness, around = similar(target.kana, line.kana), context(target, line)
        need = 0.5 if around >= 1.7 else 0.55 if around else 0.65
        if not PS2_PLAYER.match(target.text) and not target.voice:
            need = 0.8  # narration on the PS2: only if the player clearly says the same
        if not linked:
            need = 1 if len(target.kana) >= 6 else 2
        # In the very same place, a grunt is a grunt however it is spelled.
        short = 0 < len(target.kana) <= 4 and 0 < len(line.kana) <= 4
        if likeness >= need or short and around == 2:
            score = likeness + 0.12 * around
            if not found or score > found[0]:
                found = (score, likeness, around, line)
    return found


def joined(lines):
    """Several PS2 lines that may be one PC recording."""
    line = Line(lines[0].scene, lines[0].key, None, lines[0].player, lines[0].text)
    line.kana = ''.join(l.kana for l in lines)
    line.before, line.after = lines[0].before, lines[-1].after
    return line


def match(runs, pool, links):
    """{string id: (score, similarity, context, PC line, lines it covers)} for runs of consecutive PS2 lines."""
    by_scene = defaultdict(list)
    for line in pool:
        by_scene[line.scene].append(line)
    singles = [line for run in runs for line in run]
    near = dict(zip((line.key for line in singles), shortlist(singles, pool)))
    result = {}
    for run in runs:
        scenes = links.get(run[0].scene, ())
        candidates = [line for scene in sorted(scenes) for line in by_scene[scene]]
        # Lines borrowed from elsewhere only fill gaps in scenes the PC version has too.
        elsewhere = bool(candidates)
        best = [(0, [])]  # for the first n lines: how much is matched, and by what
        for end in range(1, len(run) + 1):
            options = [best[end - 1]]
            for start in range(max(0, end - 4), end):
                part = run[start:end]
                target = part[0] if len(part) == 1 else joined(part)
                if any(not line.kana for line in part) and len(part) > 1 or not target.kana:
                    continue
                hit = find(target, candidates, True)
                if not hit and elsewhere and len(part) == 1:
                    hit = find(target, [pool[i] for i in near[target.key]], False)
                if hit and (len(part) == 1 or hit[1] >= 0.6):
                    total, chosen = best[start]
                    options.append((total + max(0.05, hit[0] - 0.6) * len(target.kana), chosen + [(part[0].key, (*hit, len(part)))]))
            best.append(max(options, key=lambda o: o[0]))
        result.update(best[-1][1])
    return result


def runs_of(scenes, wanted):
    """Consecutive lines for which wanted(line) is true and which are all the player's or all not."""
    runs = []
    for lines in scenes.values():
        previous = None
        for line in lines:
            if not wanted(line):
                previous = None
                continue
            if previous is None or previous.player != line.player:
                runs.append([])
            runs[-1].append(line)
            previous = line
    return runs


def scene_links(ps2, pc):
    """{PS2 scene: PC scenes that share voices with it}."""
    home = defaultdict(set)
    for scene, lines in pc.items():
        for line in lines:
            home[line.voice].add(scene)
    links = {}
    for scene, lines in ps2.items():
        count = Counter(s for line in lines if line.voice for s in home.get(line.voice, ()))
        number = re.match(r'scr_ea(\d+)', scene)
        links[scene] = set(count) | SAME_SCENES.get(scene, set()) | ({f'e{number[1]}'} & set(pc) if number else set())
    return links


def ending_map(ps2, pc):
    """Endings the PC version recorded separately share no voices, so pair them by what is said."""
    table = {}
    for d in (f'd{n:03}' for n in range(1, 26)):
        scores = []
        for da in (f'scr_da{n:02}' for n in range(1, 32)):
            hits = [max((similar(line.kana, other.kana) for other in ps2[da]), default=0) for line in pc[d]]
            scores.append((sum(hits) / max(1, len(hits)), da))
        table[d] = sorted(scores, reverse=True)[:2]
    return table


def main():
    ps2 = ps2_lines()
    text_of = {line.voice: line.text for lines in ps2.values() for line in lines if line.voice}
    pc = pc_lines(text_of)
    shared = {line.voice for lines in pc.values() for line in lines} & set(text_of)
    for lines in (*ps2.values(), *pc.values()):
        add_anchors(lines, shared)

    links = scene_links(ps2, pc)
    endings = ending_map(ps2, pc)
    print('Endings:')
    for d, ((score, da), (second, other)) in endings.items():
        print(f'  {d} = {da} {score:.2f}   next {other} {second:.2f}   {len(pc[d])} PC lines, {len(ps2[da])} PS2 lines')
        if score > 0.7:
            links.setdefault(da, set()).add(d)

    own = [line for scene, lines in pc.items() for line in lines if line.voice in AUDIO and scene not in OWN_SCENES]
    player, others = [l for l in own if l.player], [l for l in own if not l.player]
    silent = runs_of(ps2, lambda l: not l.voice)
    found = match([run for run in silent if run[0].player or not re.match(r'[^「（]{1,8}[「（]', run[0].text)], player, links)
    # Lines of other characters that the PS2 left without a voice.
    found |= match([[line] for run in silent for line in run if not line.player and line.key not in found], others, links)

    # Endings and shops: the PC version's other recording of a line the PS2 voices too.
    def rerecorded(line):
        return line.voice and line.scene.startswith('scr_da') and line.voice not in shared
    takes = {k: f for k, f in match(runs_of(ps2, rerecorded), others, links).items() if f[3].scene in links.get(k.split(':')[0], ())}

    at = {line.voice: line for line in own}
    for table, hand in ((found, PLACED_BY_HAND), (takes, TAKES_BY_HAND)):
        for key, voice in hand.items():
            table.pop(key, None)
            if voice:
                table[key] = (9, 1, 2, at[voice if isinstance(voice, str) else voice[-1]], 1)

    (ROOT / 'work/align.json').write_text(json.dumps({
        'found': {k: [round(f[0], 3), round(f[1], 3), f[2], f[3].voice, f[3].scene, f[3].text, f[4]] for k, f in found.items()},
        'takes': {k: [round(f[0], 3), round(f[1], 3), f[2], f[3].voice, f[3].scene, f[3].text, f[4]] for k, f in takes.items()},
        'left': [[l.voice, l.scene, l.player, l.text] for l in own if l.voice not in {f[3].voice for f in (*found.values(), *takes.values())}],
        'text': {l.key: l.text for lines in ps2.values() for l in lines}}, ensure_ascii=False))
    report(ps2, pc, own, found, takes, endings, holdout_test(ps2, links))
    ids = lambda table: {key: hit[3].voice for key, hit in sorted(table.items())}
    out = {'protagonist': ids(found), 'takes': ids(takes) | {k: v for k, v in TAKES_BY_HAND.items() if isinstance(v, list)}}
    (ROOT / 'notes/pc_voices.json').write_text(json.dumps(out, ensure_ascii=False, indent=0))


def holdout_test(ps2, links):
    """Hide 300 voices whose place is known, and see whether their recordings lead back to it."""
    heard = json.loads((ROOT / 'work/asr/holdout.json').read_text())
    pc = pc_lines({line.voice: line.text for lines in ps2.values() for line in lines if line.voice} | {v: t for v, (t, _) in heard.items()})
    known = {line.voice for lines in ps2.values() for line in lines if line.voice} - set(heard)
    hidden, answer = {}, {}
    for scene, lines in ps2.items():
        hidden[scene] = [Line(l.scene, l.key, None if l.voice in heard else l.voice, False, l.text) for l in lines]
        answer |= {l.key: l.voice for l in lines if l.voice in heard}
    for lines in (*hidden.values(), *pc.values()):
        add_anchors(lines, known)
    hits = match(runs_of(hidden, lambda l: l.key in answer), [l for lines in pc.values() for l in lines if l.voice in heard], links)
    wrong = [key for key, hit in hits.items() if hit[3].voice != answer[key]]
    same = [key for key in wrong if heard[hits[key][3].voice][0] == heard[answer[key]][0]]
    return (f'of {len(answer)} PS2 lines with a known, hidden voice, {len(hits) - len(wrong)} got it back, {len(wrong)} got another one '
            f'({len(same)} of those saying the same words), {len(answer) - len(hits)} got none')


def report(ps2, pc, own, found, takes, endings, tested):
    text = {line.key: line.text for lines in ps2.values() for line in lines}
    covered = {f'{key.split(":")[0]}:{int(key.split(":")[1]) + i}' for key, hit in found.items() for i in range(hit[4])}
    wanted = [line for lines in ps2.values() for line in lines if line.player and not line.voice]
    missing = [line for line in wanted if line.key not in covered]
    placed = {hit[3].voice for hit in (*found.values(), *takes.values())} | set(TAKES_BY_HAND['scr_da03:6'])
    kinds = Counter('by hand' if hit[0] == 9 else 'both neighbours agree' if hit[2] >= 1 else 'one neighbour agrees' if hit[2]
                    else 'same scene, no shared voices near' if hit[1] < 1 else 'word for word' for hit in found.values())
    out = ['PC voices on the PS2 script. Written by tools/align_protag_voices.py.', '',
           f'Player: {len(covered & {l.key for l in wanted})} of {len(wanted)} lines on Rei\'s route have a PC voice ({len(found)} placements).',
           *(f'  {n:5}  {kind}' for kind, n in kinds.most_common()),
           f'Other takes of voiced lines (endings, shops): {len(takes)}',
           f'Test: {tested}', '',
           'Endings (how much of the PC ending\'s dialogue the closest PS2 ending has):']
    for d, ((score, da), _) in endings.items():
        out.append(f'  {d}  {da if score > 0.7 else "only on the PC":15} {score:.2f}')
    out += ['', f'Player lines without a PC voice: {len(missing)}']
    out += [f'  {line.key:18} {line.text}'.replace('\n', ' ') for line in missing]
    left = [line for line in own if line.voice not in placed]
    out += ['', f'PC recordings with no place on the PS2 script: {len({l.voice for l in left})}']
    out += [f'  {line.voice:9} {line.scene:8} {line.text}' for line in left]
    out += ['', 'Every match under 80% alike:']
    out += [f'  {hit[1]:.2f}  {key:18} {hit[3].voice}  {text[key]}  |  {hit[3].text}'.replace('\n', ' ')
            for key, hit in sorted(found.items(), key=lambda kv: kv[1][1]) if hit[1] < 0.8]
    (ROOT / 'notes/pc_voice_report.txt').write_text('\n'.join(out) + '\n')
    print('\n'.join(out[2:out.index('')+12]))
    print(f'{len(missing)} player lines unvoiced, {len({l.voice for l in left})} PC recordings left; {tested}')


if __name__ == '__main__':
    sys.exit(main())
