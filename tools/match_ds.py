"""Work out which DS files are the same as something on PS2, into notes/ds_map.json.

{kind: {ds number: ps2 id, or null when only the DS has it}} for pictures, bodies, faces, items,
voices, effects and music. Bodies also give [x, y]: where the PS2 picture's corner falls when the
DS drawing, which goes on down to the feet, is drawn at BODY_SCALE.
Needs `match_art.py ds_face` to have been run, and numpy, opencv, ffmpeg and vgmstream-cli.
"""
import json
import subprocess
import sys
import tempfile
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np

import nds_images as nds
import ps2disc
from media import adx_info, pil

ROOT = Path(__file__).resolve().parent.parent
PNG = ROOT / 'work/png/ps2'  # made by work/ps2_png.py
BODY_SCALE = 2.17, 1.965  # PS2 units per DS pixel
RATE = 8000

# The DS keeps the PS2's file order, so its pictures are runs of ids with a few left out.
PICTURES = '''0-19 ab000-ab019|20-41 ab020-ab041|42 ab042|43-44 ab045-ab046|45-46 ab047-ab048|47 ab049|48-53 ab050-ab055
54-57 ab056-ab059|58-65 ab060-ab067|66-68 ab068-ab070|69-107 ad000-ad038|109-112 ae001-ae004|113 ae005a|114 ae005b|115 ae005c
116 ae006|117 ae007|118 ae008a|119 ae008b|120 ae008c|121 ae008d|122 ae008e|123 ae009|124 ae010|125 ae012|126 ae014|127 ae016
128 ae017|129 ae018a|130 ae018b|131 ae023|132 ae025|133 ae026|134 ae027a|135 ae027c|136 ae027b|137 ae031|138 ae033a|139 ae033b
140 ae033c|141 ae035a|142 ae035b|143 ae037a|144 ae037b|145 ae038|146 ae044a|147 ae044b|148 ae045a|149 ae045b|150 ae046a
151 ae046b|152 ae047|153 ae048|154 ae049|155 ae050|156 ae051|157 ae053|158 ae054|159 ae055|160 ae057|161 ae058|162 ae060a
163 ae060b|164 ae061|165 ae081|166 ae090|167 black|168-188 ed001-ed021|189-194 ed023-ed028|196-198 h000-h002|199-217 h004-h022
218 h024|219 h025|220 h026|221 h027|222 h028|223 h029|224 h030|225 h031|226 h032|227 h033|228-243 h034-h049|244-246 h050-h052
247-250 h053-h056|251 h057|252 h059|253 h064|254 h065|255-257 lk000-lk002|300 black'''
# 108 and 195: Rei and Asuka in the Gamers shop. 258-297: the DS staff roll. 298: its logo. 299: Tokyo-3.
PICTURES_ONLY = [108, 195, *range(258, 300)]
BODIES_ONLY = [121, 122, 123, 312]  # Yoko's and Nia's clothes
FACES_ONLY = [279, 280]
ITEMS_ONLY = [*range(62, 69), 85, 86, 88, 89]  # shop goods and costumes with new drawings

# Lining up lengths gets all 6,859 voices right but these; found by comparing the sound of every pair.
VOICE_FIXES = {2186: None, 6858: 'voice0'}


def pictures():
    table = dict.fromkeys(PICTURES_ONLY)
    for run in PICTURES.replace('\n', '|').split('|'):
        numbers, ids = (part.split('-') for part in run.split())
        first, last = int(numbers[0]), int(numbers[-1])
        for i in range(first, last + 1):
            table[i] = ids[0] if first == last else f'{ids[0].rstrip("0123456789")}{int(ids[0].lstrip("abdehkl")) + i - first:03}'
    ids = [v for v in table.values() if v]
    assert len(table) == 301 and len(set(ids)) == len(ids) - 1, 'only the two black pictures share an id'
    assert not [v for v in ids if not (PNG / f'{v}.png').exists()]
    return table


def flat(rgba):
    alpha = rgba[..., 3:].astype(np.float32) / 255
    return rgba[..., :3] * alpha + 110 * (1 - alpha), rgba[..., 3] > 40


def body_job(i):
    """Find the upper third of the drawing in the PS2 one with the same place in the file order."""
    k = .25
    colour, shown = flat(cv2.cvtColor(np.asarray(pil(nds.body(nds.entries(nds.read('cg_body.bin'))[i]))), cv2.COLOR_RGBA2BGRA))
    rows = np.flatnonzero(shown.any(1))
    top, bottom = rows[0], rows[0] + int(np.ptp(rows) * .36)
    columns = np.flatnonzero(shown[top:bottom].any(0))
    left, right = columns[0], columns[-1] + 1
    part = cv2.resize(colour[top:bottom, left:right], None, fx=BODY_SCALE[0] * k, fy=BODY_SCALE[1] * k, interpolation=cv2.INTER_AREA)
    path = sorted(PNG.glob('a[sy]_[0-9]*.png'))[i]
    sheet = cv2.copyMakeBorder(flat(cv2.imread(str(path), -1))[0], *[60] * 4, cv2.BORDER_CONSTANT, value=(110,) * 3)
    sheet = cv2.resize(sheet, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
    _, score, _, (x, y) = cv2.minMaxLoc(cv2.matchTemplate(sheet, part, cv2.TM_CCOEFF_NORMED))
    return i, score, path.stem, [round(left * BODY_SCALE[0] - x / k + 60), round(top * BODY_SCALE[1] - y / k + 60)]


def bodies():
    count = len(nds.entries(nds.read('cg_body.bin')))
    with ProcessPoolExecutor(6) as pool:
        found = list(pool.map(body_job, range(count), chunksize=8))
    sure = [f for f in found if f[0] not in BODIES_ONLY]
    print('look at', [(i, round(s, 2), n, at) for i, s, n, at in sure if s < .75])
    return {i: None if i in BODIES_ONLY else [name, at] for i, _, name, at in found}


def faces():
    found = json.loads((ROOT / 'work/match/ds_face.json').read_text())
    return {i: None if i in FACES_ONLY else found[f'face_{i:03}'][0]['ps2'] for i in range(len(found))}


def length(sound):
    _, rate, samples, _ = adx_info(sound)
    return samples / rate


def voices():
    """Both discs keep the same order, so line the two lists of lengths up."""
    ds = np.array([length(s) for s in nds.entries(nds.read('snd_voice.bin'))])
    archive = ps2disc.Afs('ALL_VOICE.AFS')
    ps2 = np.array([length(archive.read(i)) for i in range(len(archive))])
    score, step = np.zeros(len(ps2) + 1), np.zeros((len(ds) + 1, len(ps2) + 1), np.uint8)
    at = np.arange(len(ps2) + 1)
    for i, one in enumerate(ds, 1):
        pair = np.concatenate([[-9], score[:-1] + np.maximum(-9, 1 - np.abs(one - ps2) / .02)])
        alone = score - .4
        row = np.maximum(pair, alone)
        skipped = np.maximum.accumulate(row + .05 * at) - .05 * at  # PS2 voices the DS left out
        step[i] = np.where(skipped > row + 1e-9, 3, np.where(pair >= alone, 1, 2))
        score = skipped
    table, i, j = {}, len(ds), int(np.argmax(score))
    while i:
        kind = step[i, j] if j else 2
        if kind == 1:
            table[i - 1] = f'voice{j - 1}' if abs(ds[i - 1] - ps2[j - 1]) < .02 else None
        elif kind == 2:
            table[i - 1] = None
        i, j = i - (kind != 3), j - (kind != 2)
    return {int(k): v for k, v in sorted(table.items())} | VOICE_FIXES


def samples(sound):
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / 'a.adx'
        path.write_bytes(sound)
        if sound[4] == 0x11:  # AHX
            subprocess.run(['vgmstream-cli', '-i', '-o', f'{tmp}/a.wav', path.rename(f'{tmp}/a.ahx')], check=True, stdout=subprocess.DEVNULL)
            path = f'{tmp}/a.wav'
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-t', '130', '-ac', '1', '-ar', str(RATE), '-f', 's16le', '-'],
                             stdout=subprocess.PIPE, check=True).stdout
    return np.frombuffer(raw, '<i2').astype(np.float64)


def alike(a, b):
    """Correlation of two whole sounds at their best alignment."""
    size = 1 << int(np.ceil(np.log2(len(a) + len(b) + 1)))
    together = np.fft.irfft(np.fft.rfft(a, size) * np.conj(np.fft.rfft(b, size)), size)
    return float(np.abs(together).max() / np.sqrt(max((a * a).sum(), 1) * max((b * b).sum(), 1)))


def same_sound(archive, other, kind, least):
    theirs = ps2disc.Afs(other)
    with ThreadPoolExecutor(6) as pool:
        ds = list(pool.map(samples, nds.entries(nds.read(archive))))
        ps2 = list(pool.map(lambda i: samples(theirs.read(i)), range(len(theirs))))
        scores = list(pool.map(lambda one: [alike(one, two) for two in ps2], ds))
    table = {i: f'{kind}{int(np.argmax(s))}' if max(s) >= least else None for i, s in enumerate(scores)}
    print(f'{kind}: scores', ' '.join(f'{i}:{max(s):.2f}' for i, s in enumerate(scores) if max(s) < .9))
    return table


KINDS = {
    'pictures': pictures, 'bodies': bodies, 'faces': faces, 'items': lambda: {i: None if i in ITEMS_ONLY else i for i in range(111)},
    'voices': voices, 'effects': lambda: same_sound('snd_se.bin', 'EVENT_SE.AFS', 'se', .6),
    'music': lambda: same_sound('snd_bgm.bin', 'ALL_BGM.AFS', 'bgm', .5),
}


def main():
    """match_ds.py [kind...]: only redo these kinds."""
    path = ROOT / 'notes/ds_map.json'
    found = json.loads(path.read_text()) if path.exists() else {}
    for kind in sys.argv[1:] or KINDS:
        table = found[kind] = dict(sorted(KINDS[kind]().items()))
        only = [i for i, v in table.items() if v is None]
        print(f'{kind}: {len(table)}, only on DS {len(only)}: {only}', flush=True)
    path.write_text('{\n' + ',\n'.join(f'{json.dumps(k)}: {json.dumps(found[k], separators=(",", ":"))}' for k in KINDS if k in found) + '\n}\n')


if __name__ == '__main__':
    main()
