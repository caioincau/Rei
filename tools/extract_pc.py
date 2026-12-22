"""Convert what the PC version adds, into work/cache and work/assets/pc_*.json.

extract_pc.py images | better | sound
    images  PC-only pictures, as pc_<name>
    better  PS2 pictures rebuilt from the sharper PC originals, under their PS2 ids (needs ps2_images)
    sound   PC-only voices and sound effects, as pc_<name>

Expects arik.exe (an NSIS installer) unpacked with 7-Zip into work/arik, and its picture
archives turned into .ppm files:  lb5_decode event.idx event.lb5 img_event  (notes/lb5_decode.c),
likewise for girl, face and imgfrm. Pairs come from notes/art_map.json (match_art.py).
"""
import functools
import json
import math
import sys
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor

import cv2
import numpy as np
from PIL import Image

import images
import ps2disc
from extract_ps2 import sprites
from media import ROOT, STAGE, Set, brighten, mp3, pil

ARIK = ROOT / 'work/arik'
KX, KY = STAGE[0] / 640, STAGE[1] / 448  # screen pixels per PS2 unit; PC pixels are screen pixels
WORKERS = 5
ART = json.loads((ROOT / 'notes/art_map.json').read_text())


@functools.cache
def files():
    return {p.stem: p for p in ARIK.glob('img_*/*.ppm')}


def original(name):
    """A PC picture with its transparency: a mask where white is clear, or pure green corners."""
    picture, mask = Image.open(files()[name]).convert('RGB'), files().get(f'{name}m')
    if mask:
        mask = Image.open(mask).convert('L')
        if mask.size == picture.size:
            picture.putalpha(mask.point(lambda v: 255 - v))
            return picture
    w, h = picture.size
    if any(picture.getpixel(at) == (0, 255, 0) for at in ((0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1))):
        pixels = np.asarray(picture)
        clear = (pixels == (0, 255, 0)).all(2)
        out = np.dstack([pixels, np.where(clear, 0, 255).astype(np.uint8)])
        out[clear] = 0
        return Image.fromarray(out)
    return picture


def picture_job(name):
    made, picture = Set(name), original(name)
    full = picture.size == STAGE
    made.picture(f'pc_{name}', picture, size=None if full else [round(picture.width / KX, 3), round(picture.height / KY, 3)],
                 small=files()[name].parent.name == 'img_imgfrm' and not full)
    return made.entries


def extract_images():
    names = [n for n, row in ART.items() if row['id'].startswith('pc_')]
    run('pc_images', picture_job, names)


def run(name, job, items):
    made = Set(name)
    with ProcessPoolExecutor(WORKERS) as pool:
        for entries in pool.map(job, items, chunksize=4):
            assert not made.entries.keys() & entries.keys(), entries.keys()
            made.entries.update(entries)
    made.save()


@functools.cache
def frame_of(size):
    """How much of a picture is its frame (1) or its contents (0): the frame is the same in all of that size."""
    seen = []
    for name in sorted(ps2disc.FILES):
        if name.startswith(('AC', 'AE', 'AM', 'F')) and name.endswith('.TEX'):
            picture = pil(images.tex(ps2disc.read(name)))
            if picture.size == size:
                seen.append(np.asarray(brighten(picture), np.float32))
    seen = seen[::max(1, len(seen) // 40)]  # spread over all characters
    still = (np.std(seen, axis=0).max(2) < 5).astype(np.uint8)
    still = cv2.morphologyEx(still, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8), borderType=cv2.BORDER_REPLICATE)
    return still.astype(np.float32)


def rebuild(old, name, fit, framed=False):
    """The PS2 picture at screen size, with the PC original in place of its contents."""
    w, h = old.size
    size = round(w * KX), round(h * KY)
    kx, ky = size[0] / w, size[1] / h
    base = np.asarray(brighten(old).convert('RGBA').resize(size, Image.LANCZOS), np.float32)
    # From screen pixels to PS2 pixels, then by the measured fit to PC pixels.
    to_pc = np.array(fit).reshape(2, 3) @ np.array([[1 / kx, 0, .5 / kx - .5], [0, 1 / ky, .5 / ky - .5], [0, 0, 1]])
    new = np.asarray(Image.open(files()[name]).convert('RGB'))
    flags = cv2.WARP_INVERSE_MAP
    placed = cv2.warpAffine(new, to_pc, size, flags=cv2.INTER_CUBIC | flags, borderMode=cv2.BORDER_REPLICATE).astype(np.float32)
    inside = cv2.warpAffine(np.ones(new.shape[:2], np.uint8), to_pc, size, flags=cv2.INTER_NEAREST | flags)
    inside = cv2.erode(inside, np.ones((3, 3), np.uint8), borderType=cv2.BORDER_REPLICATE).astype(np.float32)
    if framed:
        inside *= 1 - (cv2.resize(frame_of(old.size), size, interpolation=cv2.INTER_LINEAR) > .1)
    inside = cv2.GaussianBlur(inside, (0, 0), .8)[..., None] * (inside[..., None] > 0)
    base[..., :3] += (placed - base[..., :3]) * inside
    return Image.fromarray(np.clip(base + .5, 0, 255).astype(np.uint8))


def better_job(job):
    name, row = job
    made, target = Set(name), row['id']
    if row['group'] in ('full', 'back'):  # the PC shows the whole picture, PS2 a slightly cropped one
        made.picture(target, original(name))
    elif row['group'] in ('battle', 'map'):
        base = target.rsplit('_', 1)[0]
        (_, frames, anim), = sprites(ps2disc.read(f'{base.upper()}.ACS'), base)
        if len(frames) == 1:  # the few two-frame ones have only one frame on PC, so they stay as they are
            old, dx, dy = frames[0]
            new = rebuild(old, name, row['fit'])
            made.strip(base, [(new, dx, dy)], anim, scale=(new.width / old.width, new.height / old.height), small=False)
    else:
        old = pil(images.tex(ps2disc.read(f'{target.upper()}.TEX')))
        made.picture(target, rebuild(old, name, row['fit'], framed=True), size=old.size)
    return made.entries


def item_icons():
    """One strip for all items: PC icons where they exist, the PS2 ones enlarged to match."""
    (_, frames, anim), = sprites(ps2disc.read('ITM_ICN.ACS'), 'itm_icn')
    pc = {int(row['id'][-3:]): name for name, row in ART.items() if row.get('group') == 'icon'}
    side = Image.open(files()['ic001']).width
    k = side / 64
    strip = []
    for i, (old, dx, dy) in enumerate(frames):
        new = Image.open(files()[pc[i]]).convert('RGBA') if i in pc else brighten(old)
        assert old.size == (64, 64), old.size
        strip.append((new.resize((side, side), Image.LANCZOS), dx, dy))
    return strip, anim, (k, k)


def extract_better():
    jobs, seen = [], set()
    for name, row in ART.items():
        if row['use'] == 'pc' and row.get('group') not in (None, 'icon') and row['id'] not in seen:
            seen.add(row['id'])
            jobs.append((name, row))
    run('pc_better', better_job, jobs)
    made = Set('pc_icons')
    strip, anim, scale = item_icons()
    made.strip('itm_icn', strip, anim, scale=scale)
    made.save()


VOICE_GAIN = 6  # decibels: of the lines both have, the PC's recording is that much quieter


def voice_gain(pcm):
    peak = np.abs(np.frombuffer(pcm, '<i2').astype(int)).max(initial=1)
    return min(VOICE_GAIN, round(20 * math.log10(32768 / peak), 1)) or None  # a shout must not clip


def extract_sound():
    """PC recordings that are not on the PS2 disc under the same name."""
    on_ps2 = {line.split('.')[0].lower() for kind in ('voice', 'se', 'bgm')
              for line in (ROOT / f'notes/ps2_afs_{kind}.txt').read_text().split()}
    wanted = [(kind, p) for kind, folder in (('voice', 'VOICE'), ('se', 'SE'), ('bgm', 'MUSIC'))
              for p in sorted((ARIK / folder).iterdir()) if p.stem.lower() not in on_ps2]
    made = Set('pc_sound')

    def one(job):
        kind, path = job
        data = path.read_bytes()
        at = data.index(b'data', 12)
        size = int.from_bytes(data[at + 4:at + 8], 'little')
        assert data[20:26] == b'\1\0\1\0\x22\x56', f'{path.name} is not 22050 Hz mono PCM'
        pcm = data[at + 8:at + 8 + size]
        made.add(f'pc_{path.stem.lower()}', mp3(data, 2 if kind == 'bgm' else 4, 22050, 1, lambda: pcm), '.mp3', kind,
                 gain=voice_gain(pcm) if kind == 'voice' else None)

    with ThreadPoolExecutor(WORKERS) as pool:
        list(pool.map(one, wanted))
    made.save()


if __name__ == '__main__':
    parts = {'images': extract_images, 'better': extract_better, 'sound': extract_sound}
    for part in sys.argv[1:] or parts:
        parts[part]()
