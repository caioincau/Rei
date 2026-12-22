"""Convert everything on the PS2 disc for the web, into work/cache and work/assets/ps2_*.json.

extract_ps2.py images | sound | movies   (each can be stopped and run again; no argument runs all)
Not converted: SAMPLE.SFD and SAMPLE.PF (CRI's own test movie and font), REI.ICO (the memory card icon).
"""
import struct
import sys
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor

import images
import ps2disc
from media import STAGE, Set, adx, brighten, movie, pil
from PIL import Image

WORKERS = 5
SKIP = {'SAMPLE.SFD'}
# TIM2 pictures inside the three interface packs, which have no index we know of.
PACKS = {'KB': [2496, 36672, 381760, 809280, 917952, 1263040, 1608128], 'MM': [4800, 286400, 568000],
         'SCD': [8448, 677888, 894592, 1377408, 1696384, 2008320]}


def hp_bar(data):
    """The EVA's HP bar is stored fully transparent: the game shows it through an 8-row mask."""
    parts = {tag: body for tag, _, body in images.acs_members(data)}
    sheet = pil(images.tim2_pictures(parts['TEX'])[1][0]).convert('RGB').crop((0, 4, 130, 12))
    bar = Image.new('RGBA', (136, 16))
    bar.paste(sheet, (0, 4))
    return bar


def sprites(data, name):
    """(id, frames, sequences) for a sprite, or for each sprite packed inside it."""
    inner = [(member.rsplit('.', 1)[0].lower(), body) for tag, member, body in images.acs_members(data) if tag == 'ACS']
    if inner:
        return [s for member, body in inner for s in sprites(body, member)]
    frames, anim = images.acs(data)
    frames = [(pil(f), dx, dy) for f, dx, dy in frames]
    if name == 'b_status':
        frames[0] = hp_bar(data), 0, 0
    return [(name, frames, anim)]


def picture_job(name):
    """Runs in its own process: decode one file and return its entries."""
    made = Set(name)
    base, kind = name.lower().rsplit('.', 1)
    if kind == 'tex':
        picture = brighten(pil(images.tex(ps2disc.read(name))))
        if picture.size == (640, 448):
            made.picture(base, picture.convert('RGB').resize(STAGE, Image.LANCZOS))
        else:
            made.picture(base, picture, size=picture.size)
    elif kind == 'dpf':
        data = ps2disc.read(name)
        for i, at in enumerate(PACKS[base.upper()]):
            picture = brighten(pil(images.tex(data[at:])))
            made.picture(f'{base}{i}', picture, size=picture.size, small=True)
    else:
        for asset, frames, anim in sprites(ps2disc.read(name), base):
            peak = max(max(v[1] for v in f.convert('RGB').getextrema()) for f, _, _ in frames)
            if 150 < peak <= 190:
                table = [min(255, round(v * 255 / 185)) for v in range(256)] * 3 + list(range(256))
                frames = [(f.point(table), dx, dy) for f, dx, dy in frames]
            # A few sprites share a name with a texture (BLACK).
            made.strip(f'{asset}_acs' if f'{asset.upper()}.TEX' in ps2disc.FILES else asset, frames, anim,
                       small=not base.startswith(('b_ev', 'b_mp')))
    return made.entries


def extract_images():
    names = [n for n in ps2disc.FILES if n.endswith(('.TEX', '.ACS', '.DPF'))]
    made = Set('ps2_images')
    with ProcessPoolExecutor(WORKERS) as pool:
        for entries in pool.map(picture_job, names, chunksize=8):
            assert not made.entries.keys() & entries.keys(), entries.keys()
            made.entries.update(entries)
    made.save()


def extract_sound():
    jobs = [(kind, i, afs) for kind, afs in (('voice', ps2disc.Afs('ALL_VOICE.AFS')), ('se', ps2disc.Afs('EVENT_SE.AFS')),
                                             ('bgm', ps2disc.Afs('ALL_BGM.AFS'))) for i in range(len(afs))]
    made = Set('ps2_sound')

    def one(job):
        kind, i, afs = job
        path, loop = adx(afs.read(i), 2 if kind == 'bgm' else 4)
        made.add(f'{kind}{i}', path, '.mp3', kind, loop=loop)

    with ThreadPoolExecutor(WORKERS + 1) as pool:
        for n, _ in enumerate(pool.map(one, jobs), 1):
            if n % 1000 == 0:
                print(f'{n} of {len(jobs)} sounds', flush=True)
    data = ps2disc.read('ALL_RSE.ACX')  # interface sounds: a count, then (offset, size) pairs
    for i in range(struct.unpack('>I', data[4:8])[0]):
        offset, size = struct.unpack('>II', data[8 + 8 * i:16 + 8 * i])
        path, loop = adx(data[offset:offset + size], 4)
        made.add(f'rse{i}', path, '.mp3', 'se', loop=loop)
    made.save()


def extract_movies():
    names = [n for n in ps2disc.FILES if n.endswith('.SFD') and n not in SKIP]
    made = Set('ps2_movies')

    def one(name):
        asset = name[:-4].lower()
        video, sound = movie(ps2disc.read(name), '.sfd', *((48000, 2) if asset in ('ci', 'eva_op') else (24000, 1)))
        made.add(asset, video, '.mp4', 'video')
        made.add(f'{asset}_sound', sound, '.mp3', 'video')
        print(asset, f'{video.stat().st_size / 1e6:.1f} MB', flush=True)

    with ThreadPoolExecutor(2) as pool:  # the encoder uses several cores by itself
        list(pool.map(one, names))
    made.save()


if __name__ == '__main__':
    parts = {'images': extract_images, 'sound': extract_sound, 'movies': extract_movies}
    for part in sys.argv[1:] or parts:
        parts[part]()
