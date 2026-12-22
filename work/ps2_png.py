"""All PS2 textures and sprite frames as PNG in work/png/ps2 (straight from the disc, unbrightened)."""
import sys; sys.path[:0] = ['tools', 'work']
from pathlib import Path; from concurrent.futures import ProcessPoolExecutor
import images, ps2disc, nds_images as n; from sheet import pil
from PIL import Image as P
out = Path('work/png'); 
def save(im, d, name): im.save(out / d / f'{name}.png', compress_level=1)
def tex(name): save(pil(images.tex(ps2disc.read(name))), 'ps2', name[:-4].lower())
def walk(data, name):
    parts = images.acs_members(data)
    if any(t == 'ACS' for t, _, _ in parts):
        for t, inner, body in parts: walk(body, Path(inner).stem.lower())
        return
    fr, _ = images.acs(data)
    for i, (im, x, y) in enumerate(fr): save(pil(im), 'acs', f'{name}_{i:03}')
def acs(name): walk(ps2disc.read(name), name[:-4].lower())
def turn(im): return pil(im).transpose(P.Transpose.ROTATE_90)
def join(a, b):  # two pages of a sideways book: the bottom screen is the left page
    a, b = turn(a), turn(b); o = P.new('RGBA', (a.width + b.width, max(a.height, b.height))); o.paste(a, (0, 0)); o.paste(b, (a.width, 0)); return o
def ds(job):
    kind, i, e = job
    if kind == 'body': save(pil(n.body(e)), 'ds', f'body_{i:03}')
    elif kind == 'bg': save(pil(n.spread(e)), 'ds', f'bg_{i:03}')
    else: save(turn(n.decode(e, n.PALETTE_BASE[f'cg_{kind}.bin'])), 'ds', f'{kind}_{i:03}')
if __name__ == '__main__':
    for d in ('ps2', 'acs', 'ds'): (out / d).mkdir(parents=True, exist_ok=True)
    what = sys.argv[1]
    with ProcessPoolExecutor(5) as ex:
        if what == 'tex': r = list(ex.map(tex, [x for x in ps2disc.FILES if x.endswith('.TEX')], chunksize=10))
        if what == 'acs': r = list(ex.map(acs, [x for x in ps2disc.FILES if x.endswith('.ACS')], chunksize=4))
        if what == 'ds': r = list(ex.map(ds, [(k, i, e) for k in ('body', 'bg', 'face', 'item', 'cutin', 'angel') for i, e in enumerate(n.entries(n.read(f'cg_{k}.bin')))], chunksize=6))
    print(what, len(r))
