"""Convert what only the DS version has, into work/cache and work/assets/ds_*.json.

extract_nds.py images | battle | sound | movie | quiz   (no argument runs all)
The quiz questions go to work/data/ds_quiz.json. The scripts are read straight from the
cartridge: decode_scd.Archive(name, nds_images.read(name)).
notes/ds_map.json (made by match_ds.py) says which files the PS2 has too; those are left out.
All 313 standing drawings are kept, because only the DS shows the characters down to their feet.
Not converted: the DS menus, room, shop and town pictures (the PS2 and PC have their own),
small button and label sprites (their text is drawn by the engine), and the MobiClip logo.
"""
import json
import struct
import subprocess
import sys
import tempfile
import wave
from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

import nds_images as nds
import sdat
import sseq
from match_ds import BODY_SCALE
from media import SETS, Set, adx, adx_info, cached, ffmpeg, mp3, pil

ROOT = Path(__file__).resolve().parent.parent
WORKERS = 6
PIXEL = 640 / 384, 398 / 256  # PS2 units per DS pixel, when 384x256 fills the stage's width
TURN = Image.Transpose.ROTATE_90
FPS = 10  # DS battle clips; the PS2 movies of the same scenes last as long at this speed
NOISE = [[3, 0], [3, 1], [0xf200, 0]]  # the two pictures take turns, as in the PS2's b_mp05
MAPS, MAP_COUNT = 0x114298, 23  # map number -> (picture, 1 if the next picture alternates with it), just before the clips
CLIPS = {'ds_cut': (0x113f18, 224, 'cg_cutin_bt.bin'), 'ds_radar': (0x1142f4, 156, 'cg_btspr.bin')}  # tables in the program
EMPTY_EFFECTS = {8, 59, 68, 98, 100}  # a few milliseconds of silence
LONGEST_STRIP = 9  # frames; longer clips become movies


def only_ds(kind):
    return [int(i) for i, same in json.loads((ROOT / 'notes/ds_map.json').read_text())[kind].items() if same is None]


def units(picture):
    return [round(picture.width * PIXEL[0], 2), round(picture.height * PIXEL[1], 2)]


def chibis(entry):
    """Four 64x64 poses in 16 colours, two pixels to a byte."""
    _, words, _ = struct.unpack('<3I', entry[:12])
    packed = np.frombuffer(nds.lz10(entry[12:12 + 4 * words]), np.uint8)
    palette = np.array([list(c) for c in nds._palette(entry[12 + 4 * words:])], np.uint8)
    palette[0] = 0
    tiles = np.stack([packed & 15, packed >> 4], 1).reshape(-1, 8, 8)
    for i in range(4):
        sheet = tiles[64 * i:64 * i + 64].reshape(8, 8, 8, 8).transpose(0, 2, 1, 3).reshape(64, 64)
        yield Image.fromarray(palette[sheet], 'RGBA').transpose(TURN)


def images():
    made = Set('ds_images')
    background, body, face, item = (nds.entries(nds.read(f'cg_{n}.bin')) for n in ('bg', 'body', 'face', 'item'))
    for i in only_ds('pictures'):
        picture = pil(nds.spread(background[i]))
        made.picture(f'ds_bg{i:03}', picture.convert('RGB'), size=units(picture), small=True)
    for i, picture in enumerate(map(pil, map(nds.body, body))):
        made.picture(f'ds_body{i:03}', picture, size=[round(256 * BODY_SCALE[0], 2), round(512 * BODY_SCALE[1], 2)], small=True)
    for i in only_ds('faces'):
        made.picture(f'ds_face{i:03}', pil(nds.decode(face[i], nds.PALETTE_BASE['cg_face.bin'])).transpose(TURN), size=[100, 99], small=True)
    for i in only_ds('items'):
        made.picture(f'ds_item{i:03}', pil(nds.decode(item[i], nds.PALETTE_BASE['cg_item.bin'])).transpose(TURN), size=[64, 64], small=True)
    for name, asset in (('qztitlebg', 'ds_quiz_title'), ('qzgenrebg', 'ds_quiz_genre')):  # both screens
        for i, pair in enumerate(nds.entries(nds.read(f'{name}.bin'))):
            picture = pil(nds.spread(pair))
            made.picture(asset if asset.endswith('title') else f'{asset}{i}', picture, size=units(picture), small=True)
    screens = {'ds_quiz_play': nds.entries(nds.read('qzplaybg.bin')), 'ds_quiz_result': nds.entries(nds.read('qzresbg.bin')),
               'ds_quiz_member': [nds.read('qzselbgl.bin')]}
    for asset, entries in screens.items():  # one screen
        for i, entry in enumerate(entries):
            picture = pil(nds.upright(nds.screen(entry)))
            made.picture(f'{asset}{i}' if len(entries) > 1 else asset, picture, size=units(picture), small=True)
    empty, code = nds.entries(nds.read('cg_btbg.bin')), program()
    for i, (n, more) in enumerate(struct.iter_unpack('<2h', code[MAPS:MAPS + 4 * MAP_COUNT])):
        pictures = [(pil(nds.upright(nds.screen(entry))), 0, 0) for entry in empty[n:n + 1 + more]]
        if pictures:  # the last two numbers have none
            made.strip(f'ds_radar_bg{i}', pictures, [NOISE] if more else [], scale=(1 / PIXEL[0], 1 / PIXEL[1]))
    for i, entry in enumerate(nds.entries(nds.read('qzplayobjsd.bin'))):
        made.strip(f'ds_quiz_chibi{i}', [(p, 0, 0) for p in chibis(entry)], [], scale=(1 / PIXEL[0], 1 / PIXEL[1]))
    made.save()


def cutin(entry):
    """160x128, in ten pieces of 32x64: the upper row is the right half of each stored block."""
    blocks = pil(nds.decode(entry, nds.PALETTE_BASE['cg_cutin_bt.bin'])).transpose(TURN)
    out = Image.new('RGBA', (160, 128))
    for i in range(5):
        y = 256 - 64 * i
        out.paste(blocks.crop((32, y, 64, y + 64)), (32 * i, 0))
        out.paste(blocks.crop((0, y, 32, y + 64)), (32 * i, 64))
    return out


def radar(entry):
    """192x128, in three columns."""
    blocks = pil(nds.decode(entry, nds.PALETTE_BASE['cg_btspr.bin'])).transpose(TURN)
    out = Image.new('RGBA', (192, 128))
    for i in range(3):
        out.paste(blocks.crop((0, 256 - 128 * i, 64, 384 - 128 * i)), (64 * i, 0))
    return out


def program():
    """The DS game's main program."""
    with nds.ROM.open('rb') as rom:
        rom.seek(0x20)
        offset, _, _, size = struct.unpack('<4I', rom.read(16))
        rom.seek(offset)
        return rom.read(size)


def clip_job(job):
    asset, archive, first, count = job
    made = Set(asset)
    frames = [(cutin if archive == 'cg_cutin_bt.bin' else radar)(e) for e in nds.entries(nds.read(archive))[first:first + count]]
    if count <= LONGEST_STRIP:
        anim = [[[60 // FPS, i] for i in range(count)]] if count > 1 else []
        made.strip(asset, [(f, 0, 0) for f in frames], anim, scale=(1 / PIXEL[0], 1 / PIXEL[1]))
        return made.entries
    raw = b''.join(f.convert('RGB').resize((f.width * 2, f.height * 2), Image.NEAREST).tobytes() for f in frames)
    size = f'{frames[0].width * 2}x{frames[0].height * 2}'

    def make():  # doubled first, so that H.264's half-size colour does not blur the pixels
        return encode(raw, size, FPS, 20)
    made.add(asset, cached(raw, 'h264 clip crf20', size, FPS, make=make), '.mp4', 'video', size=units(frames[0]))
    return made.entries


def encode(raw, size, fps, crf):
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp) / 'a.mp4'
        ffmpeg('-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', size, '-r', fps, '-i', '-', '-c:v', 'libx264', '-preset', 'slow', '-crf', crf,
               '-vf', 'scale=out_color_matrix=bt709:out_range=tv', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709',
               '-color_trc', 'bt709', '-movflags', '+faststart', out, stdin=raw, timeout=300)
        return out.read_bytes()


def battle():
    code, jobs = program(), []
    for asset, (at, clips, archive) in CLIPS.items():
        table = struct.unpack(f'<{2 * clips}H', code[at:at + 4 * clips])
        end = 0
        for i, (first, more) in enumerate(zip(table[::2], table[1::2])):
            assert first == end, f'{asset}{i} does not follow the clip before it'
            end = first + more + 1
            jobs.append((f'{asset}{i:03}', archive, first, more + 1))
        assert end == len(nds.entries(nds.read(archive)))
    made = Set('ds_battle')
    with ProcessPoolExecutor(WORKERS) as pool:
        for entries in pool.map(clip_job, sorted(jobs, key=lambda j: -j[3])):
            made.entries.update(entries)
    made.save()


def decoded(sound, suffix):
    """16-bit samples of a format only vgmstream reads."""
    with tempfile.TemporaryDirectory() as tmp:
        src, out = Path(tmp) / f'a{suffix}', Path(tmp) / 'a.wav'
        src.write_bytes(sound)
        subprocess.run(['vgmstream-cli', '-i', '-o', out, src], check=True, stdout=subprocess.DEVNULL, timeout=60)
        with wave.open(str(out)) as w:
            return w.readframes(w.getnframes())


def quiz_music(archive):
    """(asset, folder, 16-bit stereo, loop) of the quiz's five tunes and 23 effects, played from their notes."""
    def file_of(info):
        return archive.file(struct.unpack('<H', info[:2])[0])

    waves = archive.info('waves', 4)
    banks = [(sseq.Bank(file_of(b)), sseq.Waves(file_of(waves[struct.unpack('<H', b[4:6])[0]]))) for b in archive.info('bank', 12)]
    songs = []
    for name, info in zip(archive.names('sequence'), archive.info('sequence', 12)):
        code, (bank, volume) = file_of(info), struct.unpack('<HB', info[4:7])
        songs.append((f'ds_quiz_{name.lower()}', 'bgm', code[struct.unpack('<I', code[0x18:0x1c])[0]:], 0, bank, volume))
    code = file_of(archive.info('effects', 8)[0])
    base, count = struct.unpack('<2I', code[0x18:0x20])
    for i in range(count):
        at, bank, volume = struct.unpack('<IHB', code[0x20 + 12 * i:0x27 + 12 * i])
        songs.append((f'ds_quiz_se{i}', 'se', code[base:], at, bank, volume))
    for asset, folder, notes, at, bank, volume in songs:
        samples, loop = sseq.render(notes, at, *banks[bank], volume)
        yield asset, folder, np.clip(np.round(samples), -32768, 32767).astype('<i2').tobytes(), loop


def sound():
    made = Set('ds_sound')
    voice, effect, quiz = nds.entries(nds.read('snd_voice.bin')), nds.entries(nds.read('snd_se.bin')), sdat.Sdat(nds.read('sound_data.sdat'))
    jobs = [(f'ds_voice{i}', 'voice', voice[i], '.ahx') for i in only_ds('voices')]
    jobs += [(f'ds_se{i}', 'se', effect[i], '.ahx') for i in only_ds('effects') if i not in EMPTY_EFFECTS]
    jobs += [(f'ds_quiz_{name.lower()}', 'voice', data, '.strm') for name, data in quiz.streams()]

    def one(job):
        asset, folder, data, suffix = job
        channels, rate = adx_info(data)[:2] if suffix == '.ahx' else (data[0x1a], struct.unpack('<H', data[0x1c:0x1e])[0])
        made.add(asset, mp3(data, 4, rate, channels, lambda: decoded(data, suffix)), '.mp3', folder)

    with ThreadPoolExecutor(WORKERS) as pool:
        list(pool.map(one, jobs))
    for asset, folder, pcm, loop in quiz_music(quiz):
        extra = {'loop': [round(at, 4) for at in loop]} if loop else {}
        made.add(asset, mp3(pcm, 2 if loop else 4, sseq.RATE, 2, lambda pcm=pcm: pcm), '.mp3', folder, **extra)
    path, loop = adx(nds.read('zendNEW.adx'), 2)
    made.add('ds_zend', path, '.mp3', 'bgm', loop=loop)
    made.save()


def movie():
    """The opening: H is the left screen and L the right. The song is the PS2 opening's, in step with it."""
    made, (w, h) = Set('ds_movie'), (256, 192)
    left, right = nds.read('OPMovieH.mods'), nds.read('OPMovieL.mods')

    def frames(path):
        # ffmpeg cannot convert MobiClip's YCgCo colours, so take the planes as they are.
        with subprocess.Popen(['ffmpeg', '-v', 'error', '-i', path, '-vf', 'setparams=colorspace=bt470bg:range=pc', '-pix_fmt', 'yuv420p',
                               '-f', 'rawvideo', '-'], stdout=subprocess.PIPE) as pipe:
            while data := pipe.stdout.read(w * h * 3 // 2):
                planes = np.frombuffer(data, np.uint8).astype(np.int16)
                y = planes[:w * h].reshape(h, w)
                green, orange = (planes[w * h * k // 4:w * h * (k + 1) // 4].reshape(h // 2, w // 2).repeat(2, 0).repeat(2, 1) - 128 for k in (4, 5))
                picture = np.clip(np.stack([y - green + orange, y + green, y - green - orange], -1), 0, 255).astype(np.uint8)
                yield np.rot90(picture)

    def make():
        with tempfile.TemporaryDirectory() as tmp:
            paths = Path(tmp) / 'h.mods', Path(tmp) / 'l.mods'
            for path, data in zip(paths, (left, right)):
                path.write_bytes(data)
            raw = b''.join(np.concatenate(pair, 1).tobytes() for pair in zip(*map(frames, paths), strict=True))
        return encode(raw, f'{2 * h}x{w}', 15, 16)

    made.add('ds_op', cached(left + right, 'h264 two screens crf16', make=make), '.mp4', 'video', size=[640, 398])
    made.entries['ds_op_sound'] = json.loads((SETS / 'ps2_movies.json').read_text())['eva_op_sound']
    made.save()


def quiz():
    """63 rounds of ten questions. The first choice is the right one, or the choices are in the right order."""
    data, at, rounds = nds.read('quizdata.bin'), 0, []

    def text(start):
        return data[start:data.index(b'\0', start)].decode('cp932')

    while at < len(data):
        base, starts = at + 120, struct.unpack('<60H', data[at:at + 120])
        questions = []
        for i in range(0, 60, 6):
            topic, question, *choices = (text(base + start) for start in starts[i:i + 6])
            assert question and all(choices), f'round {len(rounds)}, question {i // 6}'
            questions.append({'topic': topic, 'question': question, 'choices': choices})
        rounds.append({'intro': text(base), 'questions': questions})
        at = (data.index(b'\0', base + starts[-1]) + 4) // 4 * 4
        while data[at:at + 4] == bytes(4):
            at += 4
    out = ROOT / 'work/data/ds_quiz.json'
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(rounds, ensure_ascii=False, indent=1))
    print(f'quiz: {len(rounds)} rounds, {sum(len(r["questions"]) for r in rounds)} questions')


if __name__ == '__main__':
    parts = {'images': images, 'battle': battle, 'sound': sound, 'movie': movie, 'quiz': quiz}
    for part in sys.argv[1:] or parts:
        parts[part]()
