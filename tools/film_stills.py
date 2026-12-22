"""One picture of each film for the videos page of the Album menu: work/assets/film_stills.json.

  work/venv/bin/python tools/film_stills.py      after extract_ps2.py and extract_nds.py, before build_assets.py
"""
import io
import json

from PIL import Image

from media import CACHE, SETS, Set, ffmpeg

STILLS = {'eva_op': 40, 'ds_op': 50, 'staff': 12}  # film: the second to show
SIZE = 320, 224


def main():
    films = {name: entry for file in ('ps2_movies', 'ds_movie') for name, entry in json.loads((SETS / f'{file}.json').read_text()).items()}
    stills = Set('film_stills')
    for name, second in STILLS.items():
        frame = ffmpeg('-ss', second, '-i', CACHE / films[name]['file'], '-frames:v', 1, '-f', 'image2pipe', '-c:v', 'png', '-')
        stills.picture(f'still_{name}', Image.open(io.BytesIO(frame)).convert('RGB').resize(SIZE, Image.LANCZOS))
    stills.save()


if __name__ == '__main__':
    main()
