"""Match PC pictures to the PS2 versions of the same drawing, by content.

match_art.py table      writes notes/art_map.json from the results and the choices made by eye below:
    {pc id: {"id": what to show, "use": "pc" or "ps2" for the sharper one, "fit": [..]}}
    PC art with no PS2 version keeps its own id, pc_<name>.
match_art.py GROUP...   writes work/match/GROUP.json:
    {pc id: [{"ps2": id, "lines": .., "colour": .., "fit": [6 numbers]}, ... best three]}
"lines" is how well the outlines agree and "colour" how well the shading does (1 is identical).
"fit" maps a point on the PS2 picture to the PC picture. Needs numpy and opencv, and the
pictures unpacked by extract_ps2.py and extract_pc.py.
"""
import functools
import json
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
PC, PS2, OUT = ROOT / 'work/arik', ROOT / 'work/png', ROOT / 'work/match'
cv2.setNumThreads(1)
THREADS = 3


class Picture:
    """A picture as colour on flat grey, its outline signal, and where it is opaque."""

    def __init__(self, path, mask=None):
        image = cv2.imread(str(path), cv2.IMREAD_UNCHANGED)
        alpha = image[..., 3] if image.shape[2] == 4 else np.full(image.shape[:2], 255, np.uint8)
        if mask:
            alpha = 255 - cv2.imread(str(mask), cv2.IMREAD_GRAYSCALE)
        solid = alpha > 127
        colour = image[..., :3].astype(np.float32)
        peak = max(60, np.percentile(colour[solid], 99.5)) if solid.any() else 255
        colour = np.clip(colour * 255 / peak, 0, 255)  # PS2 art is stored darker
        colour[~solid] = 110
        self.colour, self.solid, self.gray = colour, solid, cv2.cvtColor(colour, cv2.COLOR_BGR2GRAY)

    def lines(self, scale, blur=6):
        """Outlines at a given size: the picture minus its own blur."""
        size = max(8, round(self.gray.shape[1] * scale)), max(8, round(self.gray.shape[0] * scale))
        small = cv2.resize(self.gray, size, interpolation=cv2.INTER_AREA if scale < 1 else cv2.INTER_LINEAR)
        return small - cv2.GaussianBlur(small, (0, 0), blur)


def trim(lines, keep_h, border):
    """The part of a PC picture that should also be on the PS2 one."""
    h, w = min(lines.shape[0], keep_h), lines.shape[1]
    y, x = round(h * border), round(w * border)
    return lines[y:h - y, x:w - x], x, y


def shortlist(q, targets, scales, step, pad, border):
    """Slide a small copy of q over a small copy of every target; best five."""
    best = {}
    for s in scales:
        lines = q.lines(s * step, 6 * step)
        for name, (small, height) in targets.items():
            part, x, y = trim(lines, height, border)
            if part.shape[0] > small.shape[0] or part.shape[1] > small.shape[1]:
                part = part[:small.shape[0], :small.shape[1]]
            score = cv2.minMaxLoc(cv2.matchTemplate(small, part, cv2.TM_CCOEFF_NORMED))
            if name not in best or score[1] > best[name][0]:
                best[name] = score[1], s, (score[3][0] - pad - x) / step, (score[3][1] - pad - y) / step
    return sorted(((v[0], k, *v[1:]) for k, v in best.items()), reverse=True)[:5]


def correlate(a, b, ok):
    a, b = a[ok], b[ok]
    a, b = a - a.mean(0), b - b.mean(0)
    return float((a * b).sum() / (np.sqrt((a * a).sum() * (b * b).sum()) + 1e-6))


def refine(q, t, scale, dx, dy):
    """Fit q onto t exactly, starting from a rough scale and position."""
    h, w = t.gray.shape
    fit = np.float32([[1 / scale, 0, -dx / scale], [0, 1 / scale, -dy / scale]])
    smooth = cv2.GaussianBlur(q.gray, (0, 0), max(.5, .5 / scale)) if scale < 1 else q.gray
    try:
        inside = cv2.warpAffine(np.full(q.gray.shape, 255, np.uint8), fit, (w, h), flags=cv2.INTER_NEAREST | cv2.WARP_INVERSE_MAP)
        _, fit = cv2.findTransformECC(t.gray, smooth, fit, cv2.MOTION_AFFINE,
                                      (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 60, 1e-5), None, 5)
    except cv2.error:
        pass  # it did not settle: keep the rough fit, which then scores low
    flags = cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP
    placed = cv2.warpAffine(cv2.GaussianBlur(q.colour, (0, 0), max(.5, .5 / scale)), fit, (w, h), flags=flags)
    solid = cv2.warpAffine(q.solid.astype(np.uint8), fit, (w, h), flags=cv2.INTER_NEAREST | cv2.WARP_INVERSE_MAP) > 0
    ok = solid & t.solid
    if ok.sum() < 200:
        return 0.0, 0.0, fit, None
    gray = cv2.cvtColor(placed, cv2.COLOR_BGR2GRAY)
    lines = correlate(gray - cv2.GaussianBlur(gray, (0, 0), 6), t.gray - cv2.GaussianBlur(t.gray, (0, 0), 6), ok)
    return lines, correlate(placed, t.colour, ok), fit, (placed, ok)


def closer(view, a, b):
    """How far a view is from b compared with a, only where a and b differ (above 1: it is a)."""
    placed, ok = view
    if a.gray.shape != b.gray.shape:
        return 1.0
    apart = np.abs(a.colour - b.colour).sum(2) * ok
    differs, same = apart > max(24, apart.max() * .4), ok & (apart < 12)
    if differs.sum() < 6 or same.sum() < 200:
        return 1.0
    off = [0, 0]
    for c in range(3):  # allow for a small difference in brightness and contrast
        gain, base = np.polyfit(placed[..., c][same], a.colour[..., c][same], 1)
        mine = placed[..., c][differs] * gain + base
        off[0] += np.abs(mine - a.colour[..., c][differs]).mean()
        off[1] += np.abs(mine - b.colour[..., c][differs]).mean()
    return float(off[1] / max(off[0], .1))


# Rough scale and position for pictures the search misses, from comparing distinctive points (SIFT).
SEEDS = {
    'b089': ('ab042', .7365, 36, -7), 'b090': ('ab043', .7395, 14, 18), 'b091b': ('ab044', .7865, 10, -15),
    'b092': ('ab046', .7198, 56, 8), 'e033b': ('ab049', .8287, -10, -14), 'e062g': ('ab066', .768, 4, 8),
    'e062h': ('ab067', .7366, 17, 13), 'e064': ('ab015', 1.5814, 26, -36), 'e098b': ('ab040', 1.5336, 8, -3),
    's025': ('ac043', .7353, 11, 2), 's033': ('ac049', .7602, 13, -3), 'e072b': ('ac028', .771, 5, 4),
}
SAME = .75  # outlines agreeing this well means the same drawing


def match(queries, targets, scales, step=.5, pad=8, border=.08, retry=True, quick=False):
    with ThreadPoolExecutor(THREADS) as pool:
        load = lambda item: (item[0], Picture(*item[1]))
        qs, ts = dict(pool.map(load, queries.items())), dict(pool.map(load, targets.items()))

        def shrink(step, pad):
            small = {}
            for name, t in ts.items():
                lines = t.lines(step, 6 * step)
                small[name] = cv2.copyMakeBorder(lines, pad, pad, pad, pad, cv2.BORDER_CONSTANT, value=0), lines.shape[0]
            return small

        small, finer = shrink(step, pad), functools.cache(lambda: shrink(step * 2, pad * 2))

        def one(item):
            name, q = item
            if quick:  # which picture it is, without the exact fit
                return name, [{'ps2': f[1], 'lines': round(f[0], 3)} for f in shortlist(q, small, scales, step, pad, border)[:3]]
            found, seen = [], set()

            def look(small, scales, step, pad):
                for _, target, s, dx, dy in shortlist(q, small, scales, step, pad, border):
                    if target not in seen:
                        seen.add(target)
                        lines, colour, fit, view = refine(q, ts[target], s, dx, dy)
                        found.append((lines, target, colour, fit, view))
                found.sort(key=lambda f: -f[0])

            look(small, scales, step, pad)
            if name in SEEDS and SEEDS[name][0] in ts:
                target, *rough = SEEDS[name]
                lines, colour, fit, view = refine(q, ts[target], *rough)
                found = [f for f in found if f[1] != target] + [(lines, target, colour, fit, view)]
                found.sort(key=lambda f: -f[0])
            if retry and found[0][0] < SAME:  # second look: twice the detail, half steps in size
                look(finer(), np.arange(min(scales) - .03, max(scales) + .03, .015 * max(1, max(scales))), step * 2, pad * 2)
            sure = None
            for i in range(1, min(4, len(found))):  # settle near ties where the two pictures differ
                if found[i][0] > max(SAME, found[0][0] - .06):
                    ratio = closer(found[0][4], ts[found[0][1]], ts[found[i][1]])
                    if ratio < 1:
                        found[0], found[i], ratio = found[i], found[0], 1 / ratio
                    sure = min(sure or 99, ratio)
            out = [{'ps2': target, 'lines': round(lines, 3), 'colour': round(colour, 3),
                    'fit': [round(float(v), 5) for v in fit.ravel()]} for lines, target, colour, fit, _ in found[:3]]
            if sure:
                out[0]['tie'] = round(sure, 2)  # how clearly it beat its nearest rival; 1 is a coin toss
            return name, out
        return dict(pool.map(one, qs.items()))


def pc(folder, pattern, masked=False, size=None):
    files = sorted(p for p in (PC / f'img_{folder}').glob('*.ppm') if re.fullmatch(pattern, p.stem))
    if size:
        files = [p for p in files if cv2.imread(str(p)).shape[1::-1] == size]
    return {p.stem: (p, p.with_name(p.stem + 'm.ppm') if masked else None) for p in files}


def ps2(folder, pattern):
    return {p.stem: (p,) for p in sorted((PS2 / folder).glob('*.png')) if re.fullmatch(pattern, p.stem)}


GROUPS = {
    'face': lambda: (pc('face', r'f\w+'), ps2('ps2', r'f[a-s]\d+'), (.75, .775, .8), .5, 8, .08, False),
    'girl': lambda: (pc('girl', r'g\d+', True), ps2('ps2', r'ay_\d+[a-c]?'), np.arange(.72, .98, .03), .25, 10, .02),
    'back': lambda: (pc('event', r'h\d+'), ps2('ps2', r'(h|ay_bg)\w*'), (.8, .86), .125, 4),
    'full': lambda: (pc('event', r'(d\d+|e010[bc]|e033[bc]|e040|e051e|e057|e062|b089|b09[012]|berne|name|splash|gainax)\w*'),
                     ps2('ps2', r'(ab|ad|ae|lk|h)\w*'), np.arange(.72, .92, .03), .125, 4),
    'half': lambda: (pc('event', r'e\d+[a-z]?', size=(400, 300)), ps2('ps2', r'(ab|am)\w*'), (.74, .78, *np.arange(1.5, 1.76, .04)), .125, 4),
    'inset': lambda: (pc('event', r'(e|s)\d+[a-z]?', size=(270, 200)), ps2('ps2', r'(ac|ae|am)\w*'), (.74, .77, .8, 1.17), .25, 6),
    'thumb': lambda: (pc('event', r'tn\d+'), ps2('ps2', r't_\w*'), (.85, .9, .95, 1.0), .5, 6),
    'icon': lambda: (pc('imgfrm', r'ic\d+'), ps2('acs', r'itm_icn\w*'), (.6, .7, .8, .9, 1.0), .5, 10),
    'battle': lambda: (pc('event', r'b\d+[a-z]*'), ps2('acs', r'b_ev\w*'), (.68, .74, .8, .86), .25, 8),
    'map': lambda: (pc('imgfrm', r'btmap\d+'), ps2('acs', r'b_mp\w*'), (.72, .76, .8, .84), .125, 6),
}


# Settled by eye on December 21, 2026. The first list is the same drawing, the second only looks similar.
SAME_BY_EYE = {
    'b089': 'ab042', 'b090': 'ab043', 'b091b': 'ab044', 'b092': 'ab046', 'e033b': 'ab049', 'e058c': 'am006', 'e071f': 'ab026',
    's033': 'ac049', 'btmap17': 'b_mp17_000', 'btmap19': 'b_mp19_000', 'ic038': 'itm_icn_098', 'ic042': 'itm_icn_102',
    'b101dc': 'b_ev154_000', 'b102ba': 'b_ev158_000',
}
REDRAWN = {'d011b', 'e058b', 'e064', 'e071b', 'e098b', 'fc112', 'ic029'}


def table():
    """One decision per PC picture, for all groups."""
    out = {}
    for group in GROUPS:
        found = json.loads((OUT / f'{group}.json').read_text())
        good = [v[0]['fit'] for v in found.values() if v and v[0]['lines'] > .9] or [v[0]['fit'] for v in found.values()]
        usual = [round(float(v), 5) for v in np.median(good, axis=0)]
        for name, best in found.items():
            chosen = SAME_BY_EYE.get(name)
            if name in out or name in REDRAWN or not chosen and (not best or best[0]['lines'] < SAME):
                continue
            hit = next((b for b in best if b['ps2'] == chosen), None) if chosen else best[0]
            fit = hit['fit'] if hit and hit['lines'] >= SAME else usual
            row = {'id': hit['ps2'] if hit else chosen, 'group': group, 'use': 'pc' if fit[0] > 1.05 else 'ps2', 'fit': fit}
            out[name] = row
    everything = {p.stem for folder in ('event', 'girl', 'face', 'imgfrm') for p in (PC / f'img_{folder}').glob('*.ppm')}
    size = lambda name: next(cv2.imread(str(p)).shape for p in PC.glob(f'img_*/{name}.ppm'))
    for name in everything - out.keys():
        if not (name.endswith('m') and name[:-1] in everything and size(name) == size(name[:-1])):  # masks are part of their picture
            out[name] = {'id': f'pc_{name}', 'use': 'pc'}
    path = ROOT / 'notes/art_map.json'
    path.write_text('{\n' + ',\n'.join(f'{json.dumps(k)}: {json.dumps(v)}' for k, v in sorted(out.items())) + '\n}\n')
    shared = [v for v in out.values() if 'group' in v]
    print(f"{len(out)} PC pictures: {len(shared)} also on PS2 ({sum(v['use'] == 'pc' for v in shared)} sharper on PC), {len(out) - len(shared)} PC only")
    owners = {}
    for name, v in out.items():
        owners.setdefault(v['id'], []).append(name)
    print('one PS2 picture for several PC ones:', {k: v for k, v in owners.items() if len(v) > 1})


# Which DS pictures exist elsewhere. DS art is smaller, so only its own drawings matter.
# ds_wide holds the joined two-screen pictures stretched to 640x384, their shape on PS2.
FULL = r'(ab|ad|ae|h|lk|ed|staff|at_e|title)\w*'
DS_GROUPS = {
    'ds_full': lambda: (ps2('ds_wide', r'bg_\d+'), sized(FULL, 640), (1.0, 1.03), .2, 7, .1, False, True),
    'ds_face': lambda: (ps2('ds', r'face_\d+'), ps2('ps2', r'f[a-s]\d+'), (1.0, 1.25, 1.5), .5, 8, .08, False),
    'ds_item': lambda: (ps2('ds', r'item_\d+'), ps2('acs', r'itm_icn\w*'), (1.0, 1.15, 1.3, 1.5), .5, 8, .08, False),
}


def sized(pattern, width):
    return {k: v for k, v in ps2('ps2', pattern).items() if cv2.imread(str(v[0])).shape[1] == width}


def main():
    if sys.argv[1:] == ['table']:
        return table()
    OUT.mkdir(parents=True, exist_ok=True)
    for group in sys.argv[1:] or GROUPS:
        found = match(*(GROUPS | DS_GROUPS)[group]())
        (OUT / f'{group}.json').write_text(json.dumps(found, indent=0))
        best = [v[0]['lines'] for v in found.values() if v]
        print(f'{group}: {len(found)} pictures;', ', '.join(f'{sum(b >= c for b in best)} at {c}+' for c in (.95, .9, .8, .6)))


if __name__ == '__main__':
    main()
