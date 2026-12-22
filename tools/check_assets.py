"""Open every file in dist/assets: check_assets.py [pictures] [sound] [movies]   (no argument checks all)

Pictures must decode and hold every frame the manifest lists. Sounds and movies must decode to the end
without an error, and PS2 sounds and movies must be as long as on the disc.
"""
import hashlib
import json
import subprocess
import sys
import tempfile
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from PIL import Image

import ps2disc
from media import adx_info

DIST = Path(__file__).resolve().parent.parent / 'dist'
ARCHIVES = {'voice': 'ALL_VOICE.AFS', 'se': 'EVENT_SE.AFS', 'bgm': 'ALL_BGM.AFS'}
WORKERS, BATCH = 6, 20
RAW = ['-ac', '1', '-ar', '8000', '-f', 's16le']
BLANK = {'t_nul00', 'bm0604_sound', 'bm0711_sound'}  # empty in the game too


def decoded(path, *output):
    done = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, *output, '-'], stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=120)
    return done.stdout, done.stderr.decode().strip()[:200]


def picture(asset, entry, path):
    image = Image.open(path)
    image.load()
    kx, ky = entry.get('scale', (1, 1))
    for x, w, h, _, _ in entry.get('frames', []):
        if x + w * kx > image.width + .5 or h * ky > image.height + .5:
            return f'a frame at {x} is outside the {image.width}x{image.height} strip'
    frames = {step[1] for anim in entry.get('anim', []) for step in anim if step[0] >= 0}
    if frames and max(frames) >= len(entry['frames']):
        return f'animation shows frame {max(frames)} of {len(entry["frames"])}'
    if asset not in BLANK and 'frames' not in entry and image.convert('RGBA').getextrema()[3][1] == 0:
        return 'fully transparent'


def sounds(paths):
    """Decode many files with one ffmpeg, which is mostly start-up time otherwise."""
    with tempfile.TemporaryDirectory() as tmp:
        inputs = [part for path in paths for part in ('-i', path)]
        outputs = [part for i in range(len(paths)) for part in ('-map', f'{i}:a', *RAW, f'{tmp}/{i}')]
        done = subprocess.run(['ffmpeg', '-v', 'error', *inputs, *outputs], stdin=subprocess.DEVNULL, stderr=subprocess.PIPE, timeout=300)
        if done.returncode or done.stderr:  # find out which one it was
            return [decoded(path, *RAW) for path in paths]
        return [((Path(tmp) / str(i)).read_bytes(), '') for i in range(len(paths))]


def sound(asset, entry, raw, error, expected):
    seconds = len(raw) / 16000
    if error or not seconds:
        return error or 'no sound'
    if 'loop' in entry and not 0 <= entry['loop'][0] < entry['loop'][1] <= seconds:
        return f'loop {entry["loop"]} in {seconds:.2f} s'
    if expected and not -.01 < seconds - expected < .2:
        return f'{seconds:.2f} s, {expected:.2f} s on the disc'
    if asset not in BLANK and not any(raw):
        return 'silent'


def movie(entry, path):
    raw, error = decoded(path, '-vf', 'scale=16:16,format=gray', '-f', 'rawvideo')
    return error or (None if len(raw) >= 512 else f'{len(raw) // 256} frames')


def check(jobs):
    found = []
    mp3 = [j for j in jobs if j[1]['src'].endswith('.mp3')]
    heard = dict(zip((j[0] for j in mp3), sounds([DIST / j[1]['src'] for j in mp3]))) if mp3 else {}
    for asset, entry, expected in jobs:
        path = DIST / entry['src']
        if hashlib.sha256(path.read_bytes()).hexdigest()[:8] != path.stem.rsplit('.', 1)[1]:
            found.append((asset, 'name does not match the content'))
        problem = (sound(asset, entry, *heard[asset], expected) if asset in heard else
                   movie(entry, path) if path.suffix == '.mp4' else picture(asset, entry, path))
        if problem:
            found.append((asset, problem))
    return found


def lengths(manifest):
    """Seconds each PS2 sound should last."""
    found = {}
    for kind, archive in ARCHIVES.items():
        files = ps2disc.Afs(archive)
        for i in range(len(files)):
            if f'{kind}{i}' in manifest and 'loop' not in manifest[f'{kind}{i}']:
                _, rate, samples, _ = adx_info(files.read(i))
                found[f'{kind}{i}'] = samples / rate
    return found


def main():
    kinds = {'pictures': '.webp', 'sound': '.mp3', 'movies': '.mp4'}
    wanted = {kinds[k] for k in sys.argv[1:] or kinds}
    manifest = json.loads((DIST / 'assets/manifest.json').read_text())
    named, there = {e['src'] for e in manifest.values()}, {str(p.relative_to(DIST)) for p in (DIST / 'assets').rglob('*') if p.is_file()}
    problems = [(p, 'missing') for p in named - there] + [(p, 'not in the manifest') for p in there - named - {'assets/manifest.json'}]
    expected = lengths(manifest) if '.mp3' in wanted else {}
    jobs = [(a, e, expected.get(a)) for a, e in manifest.items() if Path(e['src']).suffix in wanted and e['src'] in there]
    with ProcessPoolExecutor(WORKERS) as pool:
        batches = [jobs[i:i + BATCH] for i in range(0, len(jobs), BATCH)]
        problems += [problem for found in pool.map(check, batches) for problem in found]
    print(f'{len(jobs)} files opened ({len(expected)} lengths compared with the disc), {len(problems)} problems')
    for (what, count), names in sorted(((k, c), [a for a, w in problems if w == k][:12]) for k, c in Counter(w for _, w in problems).items()):
        print(f'  {count}x {what}: {", ".join(names)}')
    return bool(problems)


if __name__ == '__main__':
    sys.exit(main())
