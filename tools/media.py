"""Convert pictures, sound and movies for the web. Every result is kept in work/cache.

A Set collects what one extractor made, as {id: entry}, in work/assets/<name>.json:
    file, ext, folder       the converted file in the cache, and where it goes in dist/assets
    size                    [w, h] in the PS2's 640x448 units; missing on full-screen pictures
    frames, anim, scale     sprite strips: [x, w, h, dx, dy] per frame, and picture pixels per unit
    loop                    [start, end] in seconds
    gain                    decibels to add, where a version recorded its voices quieter than the PS2
Needs Pillow and numpy (work/venv), ffmpeg, and vgmstream-cli for the DS voices.
"""
import hashlib
import io
import json
import struct
import subprocess
import tempfile
import threading
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
CACHE, SETS = ROOT / 'work/cache', ROOT / 'work/assets'
STAGE = 800, 600  # what 640x448 becomes on screen
GAP = 8  # between frames in a strip, so smoothing and compression do not mix them


def cached(source, *settings, make):
    """The path of a converted file; made only if these bytes and settings are new."""
    key = hashlib.sha256(repr(settings).encode() + source).hexdigest()
    path = CACHE / key[:2] / key
    if not path.exists():
        data = make()
        path.parent.mkdir(parents=True, exist_ok=True)
        part = path.with_suffix(f'.{threading.get_ident()}')
        part.write_bytes(data)
        part.replace(path)
    return path


def ffmpeg(*args, stdin=b'', timeout=60):
    return subprocess.run(['ffmpeg', '-v', 'error', '-y', *map(str, args)], input=stdin, stdout=subprocess.PIPE,
                          stderr=subprocess.PIPE, check=True, timeout=timeout).stdout


def pil(image):
    """A decoded disc image (images.Image) as a Pillow picture."""
    return Image.frombytes('RGBA', (image.width, image.height), bytes(image.rgba))


def brighten(picture):
    """PS2 art is stored with white at 185; bring it up to the PC version's 255."""
    pixels = np.asarray(picture.convert('RGBA'))
    if not 150 < pixels[..., :3].max(initial=0) <= 190:
        return picture
    table = [min(255, round(v * 255 / 185)) for v in range(256)]
    return picture.convert('RGBA').point(table * 3 + list(range(256)))


def webp(picture, lossless=False):
    def make():
        out = io.BytesIO()
        if lossless:
            picture.save(out, 'WEBP', lossless=True, quality=70, method=4)
        else:
            picture.save(out, 'WEBP', quality=90, alpha_quality=100, method=5, use_sharp_yuv=True)
        return out.getvalue()
    if picture.mode == 'RGBA' and picture.getextrema()[3][0] == 255:
        picture = picture.convert('RGB')
    return cached(picture.tobytes(), 'webp', 'lossless' if lossless else 'q90 sharp', picture.mode, picture.size, make=make)


def small_webp(picture):
    """Interface art: exact when that costs little, otherwise lossy."""
    exact, lossy = webp(picture, lossless=True), webp(picture)
    return exact if exact.stat().st_size <= max(4000, 1.6 * lossy.stat().st_size) else lossy


def mp3(source, quality, rate, channels, pcm):
    def make():
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / 'a.mp3'
            ffmpeg('-f', 's16le', '-ar', rate, '-ac', channels, '-i', '-', '-c:a', 'libmp3lame', '-q:a', quality, out,
                   stdin=pcm(), timeout=120)
            return out.read_bytes()
    return cached(source, 'mp3', quality, rate, channels, make=make)


def adx_info(data):
    """(channels, rate, samples, loop in samples or None). Loop fields only exist in longer headers."""
    channels, rate, samples = data[7], *struct.unpack('>II', data[8:16])
    loop = None
    if struct.unpack('>H', data[2:4])[0] + 4 >= 64 and data[18] == 4:
        enabled, start, _, end = struct.unpack('>4I', data[36:52])
        loop = (start, end) if enabled else None
    return channels, rate, samples, loop


def adx(data, quality):
    """(cached MP3, loop in seconds or None) for a CRI ADX sound."""
    channels, rate, samples, loop = adx_info(data)

    def pcm():
        # Decode first: some of these files hang ffmpeg's filters or upset its MP3 encoder.
        with tempfile.TemporaryDirectory() as tmp:
            src = Path(tmp) / 'a.adx'
            src.write_bytes(data)
            raw = ffmpeg('-f', 'adx', '-i', src, '-f', 's16le', '-', timeout=120)
        frame = 2 * channels
        if not loop:
            return raw[:samples * frame]
        # Repeat the first half second after the loop end. MP3 decoders shift
        # audio by a few ms, and this keeps the loop seamless wherever it lands.
        start, end = loop
        return raw[:end * frame] + raw[start * frame:(start + rate // 2) * frame]

    return mp3(data, quality, rate, channels, pcm), [round(at / rate, 5) for at in loop] if loop else None


def movie(source, suffix, rate, channels, limit=15 * 2 ** 20):
    """(silent MP4, MP3): browsers only start video with sound right after a click."""
    with tempfile.TemporaryDirectory() as tmp:
        src, video = Path(tmp) / f'a{suffix}', Path(tmp) / 'a.mp4'
        src.write_bytes(source)

        def picture():
            for crf in range(16, 30, 2):
                ffmpeg('-i', src, '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', crf, '-pix_fmt', 'yuv420p',
                       '-vf', 'setsar=1', '-movflags', '+faststart', video, timeout=1200)
                if video.stat().st_size <= limit:
                    return video.read_bytes()
            raise ValueError('the movie does not fit the size limit')

        def pcm():
            return ffmpeg('-i', src, '-vn', '-f', 's16le', '-ar', rate, '-ac', channels, '-', timeout=300)

        return cached(source, 'h264 slow crf16+', limit, make=picture), mp3(source, 3, rate, channels, pcm)


class Set:
    """What one extractor made."""

    def __init__(self, name):
        self.name, self.entries, self.lock = name, {}, threading.Lock()

    def add(self, asset, path, ext, folder, **extra):
        entry = {'file': str(path.relative_to(CACHE)), 'ext': ext, 'folder': folder,
                 **{k: v for k, v in extra.items() if v is not None}}
        with self.lock:
            assert asset not in self.entries, f'{asset} twice in {self.name}'
            self.entries[asset] = entry

    def picture(self, asset, picture, size=None, small=False):
        """size is in PS2 units; leave it out for a full-screen picture."""
        self.add(asset, (small_webp if small else webp)(picture), '.webp', 'img', size=size and list(size))

    def strip(self, asset, frames, anim, scale=None, small=True):
        """[(picture, dx, dy)] side by side; positions are in units, pictures are scale times larger."""
        kx, ky = scale or (1, 1)
        sheet = Image.new('RGBA', (sum(f.width + GAP for f, _, _ in frames), max(f.height for f, _, _ in frames)))
        if sheet.width > 16383:
            raise ValueError(f'{asset}: a strip of {sheet.width} is wider than WebP allows')
        x, table = 0, []
        for f, dx, dy in frames:
            sheet.paste(f, (x, 0))
            table.append([x, round(f.width / kx, 3), round(f.height / ky, 3), dx, dy] if scale else [x, f.width, f.height, dx, dy])
            x += f.width + GAP
        self.add(asset, (small_webp if small else webp)(sheet), '.webp', 'img', frames=table, anim=anim, scale=scale and [kx, ky])

    def save(self):
        SETS.mkdir(parents=True, exist_ok=True)
        (SETS / f'{self.name}.json').write_text(json.dumps(dict(sorted(self.entries.items())), separators=(',', ':')))
        size = sum((CACHE / f).stat().st_size for f in {e['file'] for e in self.entries.values()})
        print(f'{self.name}: {len(self.entries)} entries, {size / 1e6:.1f} MB', flush=True)
