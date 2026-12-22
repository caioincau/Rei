"""The screens of the game that the front page shows: work/assets/front_pictures.json.

  node tools/check_page.mjs chrome ja 800x600 room asuka quiz      takes them, and the same with en
  work/venv/bin/python tools/front_pictures.py                     after that, before build_assets.py
"""
from pathlib import Path

from PIL import Image

from media import Set

ROOT = Path(__file__).resolve().parent.parent

SCREENS = {'front_room': 'room', 'front_asuka': 'asuka_room', 'front_quiz': 'quiz_question', 'front_schedule': 'schedule'}
LANGUAGES = {'ja': '', 'en': '.en'}  # a picture without an ending is the original's


def main():
    pictures = Set('front_pictures')
    for language, ending in LANGUAGES.items():
        for name, screen in SCREENS.items():
            pictures.picture(name + ending, Image.open(ROOT / f'work/screens/chrome-{language}-800x600/{screen}.png').convert('RGB'))
    pictures.save()


if __name__ == '__main__':
    main()
