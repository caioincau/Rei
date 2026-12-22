"""The game's pictures with Japanese words in them, once more with English words in the same style.

Each picture keeps its id and gets the ending `.en`; the game takes it when it is played in English (Assets in
web/js/assets.js), and the original otherwise. The size, frames and animation stay as they are.
Run after clean_plates.py and film_stills.py, before build_assets.py. To look at some while working on them:
    work/venv/bin/python tools/english_art.py --look FOLDER [id ...]
A picture in english_pictures/ made by hand or by another program, `<id>.png`, is taken instead of the one made here.
The words follow notes/english_style.md. Company logos that already say their name in English stay.
"""
import argparse
import functools
import io
import json
import subprocess
import tempfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

from build_assets import BASE, REPLACE
from film_stills import SIZE, STILLS
from lettering import (across, area, below, between, box, face, framed, grow, ink, letters, mend, paint, place, rect, rule, soften, stack, tint, weave)
from media import CACHE, SETS, Set, cached, ffmpeg

BY_HAND = Path(__file__).resolve().parent.parent / 'english_pictures'
MADE = {}  # id: the function that paints it


def art(*names):
    def note(paint_it):
        for name in names:
            assert name not in MADE, name
            MADE[name] = functools.partial(paint_it, name)
        return paint_it
    return note


@functools.cache
def entries():
    found = {}
    for part in BASE + REPLACE:
        if part != 'english_art':
            found |= json.loads((SETS / f'{part}.json').read_text())
    return found


def picture(name):
    return Image.open(CACHE / entries()[name]['file']).convert('RGBA')


# --- The titles of the battles ---------------------------------------------------

SMALL, BIG = 'small', 'big'
TITLES = {  # words, and the box they fill: left, top, right, bottom
    'h034': [('THE THIRD ANGEL', 40, 48, 396, 122), ('SACHIEL', 146, 150, 746, 300), ('ATTACKS', 262, 330, 746, 556)],
    'h035': [('THE FOURTH ANGEL', 390, 48, 762, 122), ('SHAMSHEL', 44, 160, 640, 356), ('ATTACKS', 300, 388, 762, 556)],
    'h036': [('RAMIEL', 134, 50, 760, 256), ('THE', 28, 296, 106, 352), ('FIFTH', 28, 366, 150, 422), ('ANGEL', 28, 436, 168, 492), ('ATTACKS', 300, 296, 760, 556)],
    'h037': [('GAGHIEL', 58, 50, 610, 226), ('ATTACKS', 206, 256, 736, 440), ('THE SIXTH ANGEL', 34, 486, 390, 560)],
    'h038': [('ISRAFEL', 36, 42, 560, 330), ('THE', 676, 48, 770, 104), ('SEVENTH', 592, 118, 770, 174), ('ANGEL', 630, 188, 770, 244), ('ATTACKS', 190, 372, 726, 560)],
    'h039': [('ISRAFEL', 26, 122, 500, 330), ('THE SEVENTH ANGEL', 404, 42, 758, 114), ('STRIKES BACK', 150, 370, 758, 560)],
    'h040': [('THE EIGHTH ANGEL', 28, 38, 384, 112), ('SANDALPHON', 32, 142, 768, 294), ('DISCOVERED', 36, 322, 600, 472)],
    'h041': [('MATARAEL', 44, 50, 672, 270), ('ATTACKS', 300, 306, 764, 530), ('THE', 36, 396, 118, 452), ('NINTH ANGEL', 36, 474, 270, 530)],
    'h042': [('SAHAQUIEL', 28, 36, 770, 200), ('ATTACKS', 330, 230, 770, 452), ('THE TENTH ANGEL', 34, 480, 390, 554)],
    'h043': [('THE ELEVENTH ANGEL', 310, 38, 758, 112), ('IRUEL', 26, 146, 620, 322), ('ATTACKS', 250, 352, 758, 520)],
    'h044': [('THE TWELFTH ANGEL', 312, 38, 758, 112), ('LELIEL', 100, 146, 760, 322), ('ATTACKS', 44, 352, 560, 520)],
    'h045': [('THE', 32, 50, 114, 102), ('THIRTEENTH', 32, 116, 248, 168), ('ANGEL', 32, 182, 164, 234), ('BARDIEL', 266, 112, 690, 374), ('ATTACKS', 372, 404, 756, 556)],
    'h046': [('THE FOURTEENTH ANGEL', 176, 114, 622, 188), ('ZERUEL ATTACKS', 46, 238, 754, 388)],
    'h047': [('THE FIFTEENTH', 500, 36, 764, 100), ('ANGEL', 636, 116, 764, 180), ('ARAEL', 44, 100, 604, 304), ('ATTACKS', 38, 334, 460, 560)],
    'h048': [('ARMISAEL', 28, 40, 764, 208), ('ATTACKS', 330, 238, 764, 460), ('THE SIXTEENTH ANGEL', 44, 484, 490, 556)],
    'h049': [('THE SEVENTEENTH ANGEL', 176, 144, 624, 220), ('KAWORU ATTACKS', 40, 252, 764, 430)],
}


@art(*TITLES)
def title(name):
    """Like the English titles of the series: a bold Times, pressed together until the words fill their place."""
    paper, colour = ('white', 'black') if name == 'h049' else ('black', 'white')
    image = Image.new('RGBA', (800, 600), paper)
    for words, x0, y0, x1, y1 in TITLES[name]:
        image = place(image, letters(words, 'times', colour, 400, stroke=0.008), rect(x0, y0, x1, y1))
    return image


@art('ui_logo')
def logo(name):
    """The blocks stay, in the shape the words need. NEON GENESIS EVANGELION was already there."""
    image = picture(name)
    blue, red, navy = image.getpixel((8, 100)), image.getpixel((236, 40)), image.getpixel((302, 260))
    white = (255, 255, 255, 255)
    old = image.crop((10, 134, 230, 250))
    image = paint(image, rect(8, 10, 562, 250), blue)
    image = paint(image, rect(12, 14, 336, 128), white)
    image = place(image, letters('AYANAMI', 'times', blue, 400, stroke=0.012), rect(22, 26, 326, 117))
    image = paint(image, rect(336, 14, 558, 128), red)
    image = place(image, letters('RAISING', 'times', white, 400, stroke=0.012), rect(346, 26, 548, 117))
    image.paste(old, (10, 134))
    image = paint(image, rect(232, 132, 558, 248), white)
    image = place(image, letters('PROJECT', 'times', blue, 400, stroke=0.012), rect(243, 144, 548, 237))
    image = paint(image, rect(8, 268, 562, 324), blue)
    image = place(image, letters('With', 'times-plain', white, 300, stroke=0.012), rect(16, 280, 92, 313))
    x = 100
    for words, to, colour, ground in (('ASUKA', 226, blue, white), ('SUPPLEMENTING', 422, white, navy), ('PROJECT', 558, blue, white)):
        image = paint(image, rect(x, 271, to, 321), ground)
        image = place(image, letters(words, 'times', colour, 300, stroke=0.012), rect(x + 7, 281, to - 7, 312))
        x = to
    return image


# --- The staff --------------------------------------------------------------------

STEP = 33.55  # from line to line
BLUE, RED = (24, 24, 110), (110, 16, 16)
STAFF = {  # colour behind the letters; then where the jobs end, where the names begin, the first line, and (line, job, name)
    'staff00': (BLUE, [('Cast', 402, 300)]),
    'staff01': (RED, 390, 412, 197, [(0, 'Rei Ayanami', 'Megumi Hayashibara'), (2, 'Asuka Langley Soryu', 'Yuko Miyamura'), (4, 'Shinji Ikari', 'Megumi Ogata')]),
    'staff02': (RED, 208, 230, 165, [
        (0, 'Misato Katsuragi', 'Kotono Mitsuishi'), (1, 'Ritsuko Akagi', 'Yuriko Yamaguchi'), (2, 'Toji Suzuhara', 'Tomokazu Seki'),
        (3, 'Kensuke Aida', 'Tetsuya Iwanaga'), (4, 'Hikari Horaki', 'Junko Iwao'), (5, 'Gendo Ikari', 'Fumihiko Tachiki'),
        (6, 'Kozo Fuyutsuki', 'Motomu Kiyokawa'), (7, 'Ryoji Kaji', 'Koichi Yamadera'), (8, 'Maya Ibuki', 'Miki Nagasawa')]),
    'staff03': (BLUE, 395, 418, 142, [
        (0, 'Shigeru Aoba', 'Takehito Koyasu'), (1, 'Makoto Hyuga', 'Hiro Yuki'), (2, 'Kaworu Nagisa', 'Akira Ishida'),
        (4, '', 'Eiji Maruyama'), (5, '', 'Tomomichi Nishimura'), (6, '', 'Jin Yamanoi'), (7, '', 'Kumi Sakuma'),
        (9, 'Di Gi Charat', 'Asami Sanada')]),
    'staff04': (BLUE, [('PC Version Staff', 402, 300)]),
    'staff05': (BLUE, 396, 418, 108, [
        (0, 'Key Art', 'Shuji Ono'), (1, '', 'Ikuo Kuwana'), (2, '', 'Shinichi Nishimura'), (3, '', 'Tatsuro Motoki'),
        (5, 'CG', 'Emiko Kubota (St/Revo)'), (6, '', 'Shinichi Nishimura'), (7, '', 'Tatsuro Motoki'), (8, '', 'Kohei Eyama'),
        (9, '', 'Masahiko Konishi'), (10, '', 'Sesshu Kagawa'), (11, '', 'Yoshimi Sato'), (12, '', 'Shinichi Hamaya')]),
    'staff06': (RED, 170, 193, 220, [
        (0, 'Scenario', 'Mitsuyasu Sakai'), (1, '', 'Jun Tamaya'),
        (3, 'Script', 'Nobuhiko Kobayashi'), (4, '', 'Nobutaka Takeda'), (5, '', 'Daisuke Hirose')]),
    'staff07': (RED, 253, 275, 70, [
        (0, 'Sound Production', 'TWOFIVE'), (1, '', 'Hiroshi Horiguchi (TWOFIVE)'),
        (3, 'Sound Director', 'Hideyuki Tanaka (AUDIO TANAKA)'), (4, '', 'Hitomi Matsumoto (TWOFIVE)'),
        (6, 'Casting Cooperation', 'Nobue Yoshinaga (Arts Vision)'), (9, 'Recording Studio', 'Tavac'), (10, '', 'TWOFIVE Studio'),
        (12, 'Voices, Sound Effects', 'Masayuki Jikihara'), (13, '', 'Jun Tsukahara'), (14, '', 'Ryoichi Sato')]),
    'staff08': (BLUE, 388, 412, 104, [
        (0, 'Publishing Design', 'Yasuji Sugimoto'), (3, 'Package Art', 'Light Artist Kira'), (5, 'Promotional Art', 'Masayuki'),
        (6, '', 'Shunji Suzuki'), (8, 'Internet', 'Noriko Kamimura'), (9, '', 'Yoshiro Manabe'), (10, '', 'Hideo Seki'), (11, '', 'Toru Tamagawa')]),
    'staff09': (BLUE, 188, 212, 114, [
        (0, 'Publicity', ''), (2, 'Production', 'Tomomi Nakamaru'), (4, 'Coordinators', 'Masakatsu Ono'), (5, '', 'Kazutaka Soekawa'),
        (7, 'Debugging', 'Koichi Iwase (Prova Works Co., Ltd.)'), (8, '', 'GAINAX Debug Team'), (10, 'Programming', 'Tatsuro Hashimoto')]),
    'staff10': (RED, 249, 272, 107, [
        (0, 'Cooperation', 'Animate Ltd.'), (1, '', 'Culture Convenience Club Co., Ltd.'), (2, '', 'Comiket Inc.'),
        (3, '', '   Comic Market is a trademark and'), (4, '', '   registered trademark of Comiket Inc.'),
        (5, '', 'Tokyu Hands Inc.'), (6, '', 'Big Apple Diner'), (7, '', 'Matsumoto Kiyoshi Co., Ltd.'),
        (8, '', '                    (in Japanese syllabary order)'),
        (9, '', 'Please note that the products shown here'), (10, '', 'may differ from those actually sold.')]),
    'staff11': (BLUE, 360, 383, 172, [
        (0, 'Supervision', 'Hiroki Sato'), (1, '', 'Takami Akai (Nine Lives)'), (4, 'Assistant Game Director', 'Miyuki Ito'), (7, 'Director', 'Jun Tamaya')]),
    'staff12': (BLUE, [('“PlayStation 2” Version Staff', 408, 300)]),
    'staff13': (RED, 390, 414, 133, [
        (0, 'Product Manager', 'Ryuichi Nishizawa'), (3, 'Director', 'Shinichi Sakamoto'), (6, 'Scenario', 'Eitei Yamauchi'), (7, '', 'Shigehisa Hayashi'),
        (9, 'Script', 'Hiromitsu Fukushima'), (10, '', 'Tsutomu Uchiyama')]),
    'staff14': (RED, 170, 193, 305, [
        (0, 'Programming', 'Tsukasa Namba'), (1, '', 'Takeyuki Koso'), (2, '', 'Takanori Kurihara'),
        (4, 'Graphics', 'Maki Ozora'), (5, '', 'Kensaku Ozawa'), (6, '', 'Mina Morioka')]),
    'staff15': (BLUE, 466, 489, 129, [
        (0, 'Key Art', 'Yasushi Yamaguchi'), (2, 'CG', 'Yasushi Yamaguchi'), (3, '', 'Yutaka Arima'), (5, '', 'K.KNP'), (6, '', 'Hikaru Yagami'),
        (7, '', 'Mami'), (8, '', 'Eri Nishimura'), (9, '', 'Tsukihoshigumi Co., Ltd.'), (10, '', 'Stunner'), (11, '', 'Matrix Corporation')]),
    'staff16': (BLUE, 368, 380, 359, [
        (1, 'Vocals', 'Yoko Takahashi'), (2, 'Lyrics', 'Neko Oikawa'), (3, 'Music', 'Hidetoshi Sato'), (4, 'Arrangement', 'Toshiyuki Omori')]),
    'staff17': (RED, 221, 243, 139, [
        (0, 'BGM Data', 'Shinichiro Sato (T’s Music)'), (1, '', 'Shinichi Sakamoto'),
        (3, 'Sound Effects', 'Yoshiyuki Sumioka (T’s Music)'), (4, '', 'Shinichi Sakamoto'), (6, 'Sound Director', 'Hideyuki Tanaka (AUDIO TANAKA)'),
        (8, 'Sound Production', 'Naofumi Jinbo (AUDIO TANAKA)'), (10, 'Recording Studio', 'DOA Studio')]),
    'staff18': (RED, 325, 348, 109, [
        (0, 'Debugging', 'Takuro Matsuda'), (1, '', 'Tsukasa Tadokoro'), (2, '', 'Dreams Co., Ltd.'), (5, 'PR and Publicity', 'Tomohiro Nakata'),
        (9, 'Special Thanks', 'Yasuhiro Kamimura (GAINAX)'), (10, '', 'Atsushi Moriyama (King Records)'), (11, '', 'M2 Co., Ltd.')]),
    'staff19': (BLUE, 590, 614, 306, [(0, 'Di Gi Charat Design', 'Koge-Donbo')]),
    'staff20': (BLUE, 582, 606, 243, [(0, 'Producer', 'Hiroyuki Otaka'), (4, 'Executive Producer', 'Takaaki Kidani')]),
    'staff21': (BLUE, 360, 373, 266, [(0, 'Planning and Production', ''), (2, 'Published and Sold by', '')]),
}
SAME = [('staff01', 'staff07', 'staff13', 'staff18'), ('staff03', 'staff08', 'staff11', 'staff16', 'staff20')]
BLACK = {  # where there is only black behind the old words
    'staff00': [(300, 260, 500, 340)], 'staff04': [(290, 260, 520, 340)], 'staff12': [(200, 260, 620, 340)], 'staff21': [(230, 240, 366, 360)],
    'staff02': [(60, 140, 440, 460)], 'staff05': [(318, 80, 760, 560)], 'staff06': [(60, 190, 440, 450)], 'staff14': [(60, 280, 380, 520)],
    'staff19': [(346, 270, 780, 340)], 'staff09': [(60, 90, 206, 500), (206, 160, 516, 470)], 'staff10': [(250, 80, 780, 480)],
    'staff15': [(400, 100, 780, 550), (30, 410, 60, 460), (352, 410, 400, 530)], 'staff17': [(30, 110, 456, 510)],
}
WHITE_INK = {  # where the old words cross a drawing
    'staff09': [(516, 330, 640, 368)], 'staff10': [(200, 90, 252, 126)], 'staff15': [(60, 416, 352, 454), (170, 484, 352, 520)],
    'staff17': [(456, 118, 606, 158), (456, 218, 580, 258), (456, 320, 540, 358), (456, 386, 540, 424)],
}


def without_staff(name):
    for pages in SAME:
        if name in pages:  # the same drawing behind other words: where they differ, the dark ones are without any
            all_ = np.array([np.asarray(picture(page)) for page in pages], float)
            low = all_.min(axis=0)
            clear = (all_ - low).max(axis=3, keepdims=True) < 26
            count = clear.sum(axis=0)
            return Image.fromarray(np.where(count, (all_ * clear).sum(axis=0) / np.maximum(count, 1), low).round().astype('uint8'))
    image = picture(name)
    for place_ in BLACK[name]:
        image.paste((0, 0, 0, 255), place_)
    for part in WHITE_INK.get(name, ()):
        light = np.asarray(image.convert('L').filter(ImageFilter.GaussianBlur(9))).astype(int)
        old = grow(((np.asarray(image.convert('RGB')).min(axis=2) > 236) | (np.asarray(image.convert('L')).astype(int) > light + 44))
                   & area(image, rect(*part)), 4.5)
        image = soften(weave(image, old, reach=40), old, 0.6)
    return image


@art(*STAFF)
def staff(name):
    shade, *rest = STAFF[name]
    image = without_staff(name)
    lines = []
    if len(rest) == 1:
        lines = [(words, 25, x, y, 'center') for words, x, y in rest[0]]
    else:
        end, start, top, rows = rest
        for n, job, person in rows:
            small = name == 'staff10' and n in (3, 4, 8, 9, 10)
            lines += [(job, 22, end, top + n * STEP, 'right'), (person, 21 if small else 24, start, top + n * STEP, 'left')]
    if name == 'staff16':
        lines.append(('Opening Theme: “A Cruel Angel’s Thesis”', 25, 397, 359, 'center'))
    if name == 'staff15':
        lines += [(words, 22, 227, y, 'right') for words, y in (('Package Illustration', 434), ('Backgrounds', 501))]
        lines += [(words, 24, 251, y, 'left') for words, y in (('Yasushi Yamaguchi', 434), ('Taizaburo Abe', 501))]
    new = Image.new('RGBA', (image.width * 4, image.height * 4), (255, 255, 255, 0))
    pen = ImageDraw.Draw(new)
    for words, size, x, y, side in lines:
        if words:
            lead = len(words) - len(words.lstrip())
            pen.text((x * 4 + lead * size * 1.1, (y + size * 0.31) * 4), words.strip(), font=face('mincho', size * 4), fill='white',
                     stroke_width=1, stroke_fill='white', anchor={'left': 'ls', 'center': 'ms', 'right': 'rs'}[side])
    new = new.resize(image.size, Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.35))
    halo = Image.new('RGBA', image.size, shade)
    halo.putalpha(new.getchannel('A').filter(ImageFilter.GaussianBlur(1.8)).point(lambda v: min(255, round(v * 1.9))))
    image.alpha_composite(halo)
    image.alpha_composite(new)
    return image


# --- Shops and the town map ---------------------------------------------------------

def dark(limit):
    return lambda r, g, b: np.maximum(np.maximum(r, g), b) < limit


def light(limit):
    return lambda r, g, b: np.minimum(np.minimum(r, g), b) > limit


GOLD = ('#fffbd8', '#ffb43c', '#e8641e', '#ffa01e', '#ffe640')  # the letters of the Comic Market, from top to bottom


def comic_market(narrow=1):
    return tint(letters('COMIC MARKET', 'impact', 'white', 300, space=0.03, narrow=narrow), GOLD[0], GOLD[-1], *GOLD[1:-1])


@art('ui_board_event')
def board_event(name):
    image = paint(picture(name), rect(158, 8, 324, 55), 'black')
    return place(image, comic_market(), rect(147, 12, 335, 52), glow=('#d02808', 1.6, 1.3))


@art('ui_board_matk')
def board_matk(name):
    """Its name was there twice. Now the large one is in English, and DRUG STORE below it as on the town map."""
    image = picture(name)
    image = across(image, ink(image, rect(141, 7, 342, 57), lambda r, g, b: (np.maximum(r, g) < 170) | (r > g + 75), 1.8) & area(image, rect(100, 0, 380, 55.5)))
    image = place(image, letters('Matsumoto Kiyoshi', 'arial-black', '#1a1206', 200, slant=0.28), rect(146, 11, 336, 40))
    return place(image, letters('DRUG STORE', 'arial-black', '#c81e14', 200, slant=0.25), rect(196, 44, 290, 55))


@art('ui_board_sphi')
def board_sphere(name):
    image = picture(name)
    image = mend(image, ink(image, rect(201, 33, 330, 56), light(75), 2))
    return place(image, letters('Sphere Valley', 'times-plain', 'white', 200, stroke=0.006), rect(204, 34, 322, 54), fit='left')


@art('map2')
def signs(name):
    """Four signs, each blank, chosen and pressed: large frames with the same face as the small one."""
    image, frames = picture(name), entries()[name]['frames']
    for n in (6, 17, 28, 7, 18, 29, 8, 19, 30, 9, 20, 31):
        x, w, _ = frames[n][:3]
        x0, y0, wide, high = (1, 1, 140, 34) if w == 142 else (9, 10, 160, 38)

        def part(left, top, right, bottom):
            return rect(x + x0 + left * wide, y0 + top * high, x + x0 + right * wide, y0 + bottom * high)
        pale = w == 142
        if n in (6, 17, 28):
            old = ink(image, part(0.15, 0.31, 0.86, 0.9), dark(118 if pale else 130), 2)
            image = across(image, old)
            image = place(image, letters('Matsumoto Kiyoshi', 'arial-black', '#1e190f' if pale else '#140c00', 200, slant=0.28), part(0.14, 0.38, 0.86, 0.84))
        elif n in (7, 18, 29):
            image = across(image, area(image, part(0.27, 0.14, 0.73, 0.84)))
            word = letters('PARK', 'round', '#f2f6f7', 200, stroke=0.075, edge='#71837f' if pale else '#4b8797', space=0.1)
            image = place(image, word, part(0.2, 0.22, 0.8, 0.78))
        elif n in (8, 19, 30):
            old = ink(image, part(0.2, 0.03, 0.8, 0.94), lambda r, g, b: r > b + 14, 2.5)
            image = across(image, old)
            words = comic_market()
            if pale:
                words = tint(words, '#e8d8d0', '#c8a03c', '#a8764c', '#b08038')
            image = place(image, words, part(0.17, 0.2, 0.83, 0.8), glow=('#6a3c28' if pale else '#c03008', 1, 0.9))
        else:
            old = ink(image, part(0.345, 0.5, 0.82, 0.84), light(105), 1.6)
            image = mend(image, old)
            image = place(image, letters('Sphere Valley', 'times-plain', '#e6dfe2' if pale else 'white', 200, stroke=0.008), part(0.36, 0.5, 0.78, 0.86), fit='left')
    return image


# --- Battle ----------------------------------------------------------------------

@art('b_stts00', 'b_stts01', 'b_stts02')
def unit(name):
    image, gold = paint(picture(name), [(5, 5), (66.5, 5), (66.5, 50.5), (9, 50.5), (5, 47)], 'black'), '#ffc828'
    image = paint(image, rect(5, 3.4, 43, 8), 'black')
    image = place(image, letters('UNIT', 'times', gold, 200, space=0.1, stroke=0.01), rect(10, 8, 63, 18))
    return place(image, letters(name[-2:], 'times', gold, 300, stroke=0.02), rect(10, 21, 63, 49))


@art(*(f'b_stts{n:02}' for n in range(3, 19)))
def angel_data(name):
    image = paint(picture(name), rect(5.5, 30.5, 88, 43), 'black')
    image = paint(image, rect(38, 40, 88, 43), 'black')
    source = picture(name)
    image.paste(source.crop((39, 41, 107, 53)), (39, 41))
    for words, x0, x1, y in (('ATTACK//A', 7, 29, 33.5), ('SPEED//A', 33, 54, 33.5), ('RANGE//B', 59, 80, 33.5), ('SELF-REPAIR//A', 7, 38, 38.9)):
        image = place(image, letters(words, 'arial-plain', '#d08038', 200, stroke=0.012), rect(x0, y - 2.1, x1, y + 2.1))
    return image


def magi(image, x, kx, ky, rest, *, first=(25, 51, 104, 75), second=(225, 51, 304, 75), state=(241, 98, 303, 123), colour='#f0900f', status=None, tiny=False):
    """One frame of the MAGI's vote: what was moved, what comes of it, and how it stands."""
    def at(spot_):
        x0, y0, x1, y1 = spot_
        return x + x0 * kx, y0 * ky, x + x1 * kx, y1 * ky
    for words, spot_ in (('MOTION', first), ('RESOLUTION', second)):
        x0, y0, x1, y1 = at(spot_)
        if tiny:
            image = paint(image, rect(x0 - 1, y0 + 1.5, x1 + 1, y1 - 1), 'black')
        else:
            image = mend(image, ink(image, rect(x0 - 2, y0 - 1, x1 + 2, y1 + 0.5), lambda r, g, b: r > 60, 1.5))
        image = place(image, letters(words, 'times', colour, 300, stroke=0.012), rect(x0, y0 + 1.5 * ky, x1, y1 - 1.5 * ky))
    if status:
        x0, y0, x1, y1 = at(state)
        inner = rect(x0 + 4 * kx, y0 + 4 * ky, x1 - 4 * kx, y1 - 4 * ky)
        image = paint(image, inner, 'black')
        image = place(image, letters(rest, 'times', status, 300, stroke=0.02), rect(x0 + 5.5 * kx, y0 + 6 * ky, x1 - 5.5 * kx, y1 - 6 * ky))
    return image


@art('b_ev112', 'b_ev114')
def vote(name):
    image = magi(picture(name), 0, 1, 1, 'PENDING', status='#ffff5a')
    return magi(image, 336, 1, 1, 'PENDING', status='#302f10')


@art('b_ev113')
def vote_large(name):
    return magi(picture(name), 0, 1, 1, 'PENDING', first=(31, 68, 129, 98), second=(281, 68, 379, 98), state=(301, 132, 378, 164), status='#ffff5a')


@art('ds_cut091', 'ds_cut092')
def vote_small(name):
    spots = {'first': (3, 17, 47, 32), 'second': (112, 17, 156, 32), 'tiny': True}
    if name == 'ds_cut092':
        return magi(picture(name), 0, 1, 1, 'REJECTED', state=(120, 45, 156, 62), status='#f01414', **spots)
    image = magi(picture(name), 0, 1, 1, 'PENDING', state=(120, 45, 156, 62), status='#ffff5a', **spots)
    return magi(image, 168, 1, 1, 'PENDING', state=(120, 45, 156, 62), status='#302f10', **spots)


@art('b_mp13')
def schematic(name):
    image = picture(name)
    x0, y0, x1, y1 = 522, 321, 652, 393
    old = ink(image, rect(x0, y0, x1, y1), light(115), 2.4)
    image = weave(image, old, reach=60, patch=3, avoid=ink(image, rect(x0 - 8, y0 - 8, x1 + 8, y1 + 28), light(115), 1))
    w, h = x1 - x0, y1 - y0
    for words, a, b in (('OPERATION', 0.12, 0.47), ('PLAN', 0.55, 0.92)):
        side = 0.08 if len(words) > 5 else 0.2
        image = place(image, letters(words, 'times', 'white', 300, stroke=0.014), rect(x0 + side * w, y0 + a * h, x1 - side * w, y0 + b * h))
    return image


@art('ds_radar_bg9', 'ds_radar087')
def small_schematic(name):
    """The same label on the DS: 32 pixels wide, so the letters are plain ones. In the film it is in every frame."""
    image = picture(name)
    for x, y in [(132, 136)] if name == 'ds_radar_bg9' else [(132 + 200 * n, 96) for n in range(5)]:
        image = paint(image, rect(x, y, x + 33, y + 17), '#000400')
        image = place(image, letters('OPERATION', 'narrow', 'white', 300, stroke=0.02), rect(x + 1, y + 1.4, x + 32, y + 8))
        image = place(image, letters('PLAN', 'narrow', 'white', 300, stroke=0.02), rect(x + 6, y + 9, x + 27, y + 16))
    return image


@art('b_ev044', 'ds_cut036')
def twins(name):
    image = picture(name)
    large = name == 'b_ev044'
    kx, ky = (1, 1) if large else (160 / 410, 128 / 321)
    labels = (('7th ANGEL A', 22, 87, 83, 102, 'narrow'), ('7th ANGEL B', 303, 41, 364, 56.5, 'narrow'),
              ('REPORT: NERV SCIENTIFIC ANALYSIS SECTION 2', 188.5, 251.5, 381.5, 276, 'times'))
    for words, x0, y0, x1, y1, kind in labels:
        x0, x1, y0, y1 = x0 * kx, x1 * kx, y0 * ky, y1 * ky
        old = area(image, rect(x0 - 7 * kx, y0 - (0.5 if kind == 'narrow' else 7) * ky, x1 + 7 * kx, y1 + 7 * ky))
        image = mend(image, old) if kind == 'times' else weave(image, old, reach=36 if large else 16, patch=3 if large else 2)
        high = y1 - y0
        new = framed(image, x0, y0, x1, y1, '#ffc832', 1.8 if large else 1, 4 * kx)
        new = place(new, letters(words, kind, '#ffe632', 300, stroke=0.018), rect(x0 + 6 * kx, y0 + high * 0.24, x1 - 6 * kx, y1 - high * 0.24))
        glow = Image.new('RGBA', image.size, '#e65a14')
        glow.putalpha(new.getchannel('A').filter(ImageFilter.GaussianBlur(2.2 * kx)).point(lambda v: min(255, round(v * 0.9))))
        image.alpha_composite(glow)
        image.alpha_composite(new)
    return image


# --- Signs and papers in the scenes ------------------------------------------------

def swap(image, where, old, words, at=None, font='arial', fill='black', by=1.5, fill_in=mend, fit='center', blur=0, alpha=1,
         glow=None, under=None, **style):
    """Take the words of the colour `old` out of the corners `where`, and write others there or `at` other corners.
    `under` is a mask of what lies in front of the paper."""
    mask = ink(image, where, old, by)
    image = fill_in(image, mask if under is None else mask & ~under)
    return place(image, letters(words, font, fill, **style), at or where, fit=fit, blur=blur, alpha=alpha, glow=glow, under=under)


def red(least):
    return lambda r, g, b: r - np.maximum(g, b) > least


def blue(least):
    return lambda r, g, b: b - r > least


@art('ac001')
def pass_card(name):
    return swap(picture(name), rect(110, 68, 180, 87.5), dark(205), 'Ayanami Rei', rect(114, 71, 177, 87), 'marker-thin', '#3c3728')


@art('ac005', 'ae107')
def report_card(name):
    kx, ky, kid = (1, 1, 'Rei Ayanami') if name == 'ac005' else (0.795, 0.76, 'Asuka Langley Soryu')

    def on(corners):
        return [(x * kx, y * ky) for x, y in corners]

    def frame(u0, v0, u1, v1):  # in parts of the box around the goals
        return on(between([(69, 97), (186.5, 42), (208, 84), (90, 139)], u0, v0, u1, v1))

    image, ink_ = picture(name), dark(225)
    start, end = ((160, 190.5), (241, 152.5)) if name == 'ac005' else ((127.5, 141.8), (192.5, 114))
    long = np.hypot(end[0] - start[0], end[1] - start[1])
    along = np.subtract(end, start) / long

    def over(a, b, low, high):  # above the line for the name
        return [tuple(start + along * x + np.array([along[1], -along[0]]) * y) for x, y in ((a, high), (b, high), (b, low), (a, low))]

    tall = 1 if name == 'ac005' else 0.8
    image = mend(image, ink(image, over(4 * tall, long + 13, -2.5, 17 * tall), ink_, 1.6))
    image = rule(image, start, end, '#2a2a2a', 1.1)
    image = place(image, letters(kid, 'noteworthy', '#1e1e1e'), over(8 * tall, 94 * tall if name == 'ac005' else long - 1, 2.5 * tall, 14 * tall), fit='left')
    for where, words, at, font, more in (
            (on(box(48, 39, 64, 15, -25)), '2015 School Year', on(box(48, 39, 56, 8, -25)), 'mincho', {}),
            (on(box(113, 41, 108, 30, -25)), 'REPORT CARD', on(box(112, 42, 100, 13, -25)), 'mincho-bold', {'space': 0.12}),
            (on(box(125, 71, 48, 12, -25)), 'Our Goals', on(box(125, 70.5, 40, 7, -25)), 'mincho-bold', {}),
            (frame(0.07, 0.2, 0.945, 0.94), '1. Study and exercise well.', frame(0.13, 0.24, 0.9, 0.41), 'mincho', {'fit': 'left'}),
            (None, '2. Develop your own strengths.', frame(0.13, 0.46, 0.9, 0.63), 'mincho', {'fit': 'left'}),
            (None, '3. Always support your friends.', frame(0.13, 0.68, 0.9, 0.85), 'mincho', {'fit': 'left'}),
            (on(box(158, 138, 124, 13, -25.5)), 'Tokyo-3 First Junior High School', on(box(158, 138, 114, 8, -25.5)), 'mincho', {}),
            (on(box(164, 161, 62, 15, -25)), 'Year 2, Class A', on(box(164, 161, 58, 9.5, -25)), 'mincho', {}),
            (on([(121, 194.3), (156, 178), (158, 187), (146, 194.3)]), 'Student', on(box(142, 191, 32, 7.5, -25)), 'mincho', {'under': area(image, rect(0, 197 if name == 'ac005' else 147.6, 282, 218))})):
        if where:
            image = swap(image, where, ink_, words, at, font, '#1e1e1e', 1.4, **more)
        else:
            image = place(image, letters(words, font, '#1e1e1e'), at, fit='left')
    return image


@art('ac009')
def sweets(name):
    image = mend(picture(name), ink(picture(name), [(100, 38), (118, 32), (136, 30), (166, 60), (160, 90), (143, 100), (108, 90)], lambda r, g, b: g < 150, 3))

    def cover(x, y, w, h):  # the box is turned, and leans
        a, b = np.array([0.9, -0.43]), np.array([0.6, 0.8])
        return [tuple(np.array([x, y]) + a * i + b * j) for i, j in ((0, 0), (w, 0), (w, h), (0, h))]

    image = place(image, letters('Ryukyu Sweets', 'marker', '#c81e14'), cover(88, 53, 50, 7), fit='left')
    return place(image, letters('Chinsuko', 'brush', '#0f0f0a', stroke=0.012), cover(86, 68, 74, 26), fit='left')


@art('ac026')
def notebook(name):
    image = mend(picture(name), ink(picture(name), [(129, 150), (191, 134.5), (191, 150), (129, 165)], dark(170), 1.8))
    for start, end in (((108.5, 157.3), (206.5, 133.2)), ((111.5, 167.8), (209.5, 143.4))):
        image = rule(image, start, end, '#37302a', 1.1)
    return place(image, letters('Rei Ayanami', 'noteworthy', '#16120e'), box(158, 150.5, 52, 9, -14), fit='center')


@art('ac031')
def new_year(name):
    image = picture(name)
    old = ink(image, [(46, 62), (106, 18), (176, 22), (178, 72), (113, 107), (97, 114), (84, 110)], red(45), 2.4)
    image = mend(image, old, 1)
    words = stack(letters('HAPPY', 'gothic-heavy', size=300, stroke=0.02), letters('NEW YEAR', 'gothic-heavy', size=300, stroke=0.02), gap=0.18, width=900)
    words = tint(words, '#e61423', '#f0821e', '#e63214')
    specks = np.asarray(Image.fromarray((np.random.default_rng(2).random((words.height // 14, words.width // 14)) * 255).astype('uint8')).resize(words.size, Image.BICUBIC))
    pixels = np.asarray(words).copy()
    pixels[..., 3] = np.where(specks > 236, pixels[..., 3] * 0.45, pixels[..., 3])
    return place(image, Image.fromarray(pixels), box(111, 70, 98, 44, -31), fit='center', alpha=0.94)


@art('ac036')
def elements(name):
    image = picture(name)
    ink_ = below(image, 0.8, 5)
    edge = area(image, rect(276, 0, 282, 218)) | area(image, rect(0, 0, 5, 218))
    for words, x, y, w, h, angle, wide in (
            ('Chromium', 53, 53, 25, 8, 13, 28), ('Manganese', 106, 65, 38, 9, 13, 36), ('Iron', 173, 79.5, 14, 12, 12, 17),
            ('Cobalt', 262, 94, 46, 12, 14, 38), ('Molybdenum', 29, 97, 38, 10, 16, 36), ('Technetium', 83, 121, 54, 11, 18, 48),
            ('Ruthenium', 156, 147, 70, 14, 20, 56), ('Rhodium', 254, 177, 62, 16, 21, 50), ('Rhenium', 57, 183, 44, 13, 24, 38),
            ('Tungsten', 8, 158, 40, 9, 22, 34), ('Vanadium', 12, 45, 28, 6, 14, 24)):
        high = wide / {'Iron': 2.2}.get(words, len(words) * 0.52)
        image = swap(image, box(x, y, w, h, angle), ink_, words, box(x, y, wide, high, angle), 'round', '#0f1e0a', 1.6, stroke=0.012, under=edge)
    paper = below(image, 0.93, 7)
    image = mend(image, ink(image, [(113, 7.5), (274, 7.5), (274, 22), (168, 40), (112, 30)], paper, 1.8))
    image = mend(image, ink(image, [(26, 7.5), (89, 7.5), (89, 30), (24, 24)], paper, 1.8))
    image = place(image, letters('Nonmetal elements. Poor conductors', 'marker-thin', '#32414b'), box(190, 13, 142, 9, 3), fit='left')
    image = place(image, letters('of heat and electricity.', 'marker-thin', '#32414b'), box(162, 26, 94, 9, 5), fit='left')
    return place(image, letters('Metal elements. Good\nconductors of heat', 'marker-thin', '#46555f', align='left'), box(57, 17, 58, 14, 6), fit='left', alpha=0.85)


@art('ac039')
def scroll(name):
    image = picture(name)
    image = mend(image, ink(image, rect(116, 38, 172, 171), lambda r, g, b: (g < 165) & ~((r - g > 70) & (area(image, rect(114, 162, 126, 176)))), 2.6) & ~area(image, rect(114, 163, 126, 176)), 1)
    for words, y, colours in (('Mind', 61, ('#785058', '#5f3c44')), ('Skill', 103, ('#5a3c42', '#3c282d')), ('Body', 146, ('#2d1e23', '#140f12'))):
        art_ = tint(letters(words, 'brush', size=300, stroke=0.025), *colours)
        image = place(image, art_, rect(119, y - 17, 170, y + 17), fit='center')
    return image


@art('ac056')
def tickets(name):
    image = picture(name)
    ink_ = below(image, 0.88, 6)
    for words, x, y, w, h, wide, angle in (('Now Showing', 93, 73.5, 44, 11, 38, 11), ('Coming Soon', 84.5, 94, 45, 11, 38, 11), ('Access', 68, 113, 27, 11, 20, 11),
                                           ('Buy Tickets', 60.5, 134, 46, 12, 38, 12)):
        image = swap(image, box(x, y, w, h, angle), ink_, words, box(x - (w - wide) / 2 + 2, y, wide, 7.5, angle), 'times', '#2d2a1e', 2, fit='left' if y < 120 else 'center', blur=0.35)
    return swap(image, box(40, 153, 50, 11, 11), lambda r, g, b: b - 0.5 * (r + g) > -28, 'Back to Home', box(40, 153, 40, 7, 11), 'times', '#cdb4be', 2, blur=0.5)


@art('ac057')
def tram(name):
    image = paint(picture(name), [(142, 28.4), (203.3, 25), (203.6, 32.8), (142.4, 36.4)], '#0c0a08')
    return place(image, letters('TOKYO-3 LOOP LINE No. 7', 'narrow', '#f0a53c', space=0.02), [(144, 29.6), (202, 26.4), (202.2, 31.6), (144.3, 35)])


@art('ac060')
def geometry(name):
    image = picture(name)
    head = [(84, 53), (92, 47.5), (110, 47.5), (120, 54), (126, 68), (126, 92), (118, 104), (84, 104), (76, 90), (76, 68)]
    arm = [(122, 32), (140, 30), (154, 50), (168, 98), (150, 116), (136, 100), (148, 84), (138, 52), (120, 40)]
    front = ink(image, head, lambda r, g, b: b - g > 26, 2.4) | ink(image, arm, lambda r, g, b: (r - b > 20) | (r > 200), 2.2)
    chalk = ink(image, [(62, 43), (172, 43), (186, 60), (186, 96), (62, 96)], lambda r, g, b: r > 62, 1.8) & ~front
    image = mend(image, chalk, 1)
    words = 'In triangle ABC, the angle at A is 97°.\nAs drawn, a point P lies inside it so\nthat PA = PB = PC.\nFind the angle at P.'
    image = place(image, letters(words, 'chalkboard', '#c8d2cd', align='left', line=1.55), rect(66, 45, 186, 93), fit='left', alpha=0.9, under=front, blur=0.2)
    return image


@art('ad003')
def quiz(name):
    image = picture(name)
    board = [(106, 47), (172, 0), (340, 0), (106, 158)]
    image = mend(image, ink(image, board, lambda r, g, b: (r - g > 25) | (r < 215), 2.5))

    def on(x0, y0, x1, y1):  # the board runs up to the right
        return [(x, y - 0.68 * (x - 117)) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]

    for colour, d in (('#a8a4a4', 4), ('#e60a1e', 0)):
        image = place(image, letters('WORLD', 'gothic-heavy', colour, stroke=0.04), on(118 + d, 62 + 1.5 * d, 322 + d, 132 + 1.5 * d))
    plate = [(251, 541), (515, 512), (515, 571), (251, 589)]
    image = paint(image, [(270, 542), (490, 518), (490, 570), (270, 584)], 'black')
    return place(image, letters('REI AYANAMI', 'gothic-heavy', 'white', space=0.03), between(plate, 0.12, 0.27, 0.9, 0.8))


@art('ad004')
def date(name):
    image = mend(picture(name), ink(picture(name), [(634, 0), (676, 0), (725, 108), (729, 126), (694, 134), (640, 24)], lambda r, g, b: r > 52, 3), 1.2)
    image = place(image, letters('June 4', 'chalkboard', '#c3dcd7'), box(666, 47, 58, 24, -24), fit='center', blur=0.4, alpha=0.92)
    image = place(image, letters('(Mon)', 'chalkboard', '#c3dcd7'), box(690, 98, 54, 24, -24), fit='center', blur=0.4, alpha=0.92)
    image = paint(image, [(562, 571), (578, 553), (584.5, 560), (567, 580)], '#b6b38b')
    return swap(image, [(532, 533), (548, 521.5), (582, 559), (568, 575)], dark(150), 'BIOLOGY II', box(556, 548, 42, 12, 230), 'times', '#0a0a08', 1.6)


@art('ad030')
def burgers(name):
    image = picture(name)
    for words, corners in (('HAMBURGER', [(575, 76.5), (646, 64), (651, 80.5), (580, 94)]), ('CHEESEBURGER', [(580, 100), (656, 86.5), (661, 102), (586, 117.5)]),
                           ('DOUBLE BURGER', [(587, 121.5), (663, 107), (668, 123.5), (592, 139)]), ('HOT DOG', [(593, 143.5), (668, 129), (673, 146), (598, 160)])):
        where = between(corners, -0.02, 0.02, 1.01, 0.98)
        image = mend(image, ink(image, where, light(60), 1.8))
        art_ = letters(words, 'narrow', 'white', stroke=0.012)
        image = place(image, art_, between(corners, 0.03, 0.18, 0.03 + 0.93 * min(1, len(words) / 12.5), 0.84))
    image = rule(image, (654.8, 79), (671.6, 137), '#d2d7d2', 1.3)
    hair = ink(image, [(306, 100), (340, 100), (340, 150), (306, 150)], lambda r, g, b: b > r, 1)
    image = swap(image, box(296, 120.5, 60, 17, -11), dark(150), 'Hamburger Set', box(295, 121, 53, 9, -11), 'narrow', '#2d0f0a', 1.8, under=hair)
    lean = lambda y0, y1: [(83 - (y0 - 535) * 0.36, y0), (119 - (y0 - 535) * 0.36, y0), (119 - (y1 - 535) * 0.36, y1), (83 - (y1 - 535) * 0.36, y1)]
    image = mend(image, ink(image, [(82.5, 531), (121, 531), (119, 552), (76.5, 552)], dark(215), 1.4))
    image = place(image, letters('Please wait', 'narrow', '#46280a'), lean(534.5, 541))
    return place(image, letters('with this number', 'narrow', '#46280a'), lean(543.5, 550))


@art('ae057')
def shop_window(name):
    image = picture(name)
    image = mend(image, ink(image, rect(556, 61, 692, 111), lambda r, g, b: g > 85, 2.5), 1)
    image = place(image, letters("Manager's Pick:\nHot New Release!!", 'marker', 'white', align='left', line=1.25), rect(562, 66, 688, 105), fit='left', blur=0.3)
    image = mend(image, ink(image, rect(603, 277.5, 772, 304), lambda r, g, b: np.asarray(image.convert('L')) > np.asarray(image.convert('L').filter(ImageFilter.GaussianBlur(7))) + 9, 1.8), 1)
    words = 'Haah... I can hear a small, soft breath.\nLong lashes, a lovely colour on the lips, and\na white forehead.'
    image = place(image, letters(words, 'gothic', '#d7dce1', align='left', line=1.45), rect(607, 277.5, 768, 304), fit='left', glow=('#141e2d', 1.2, 0.7), blur=0.25)
    paper = paint(image, [(572, 362), (694, 362), (694, 398), (640, 402), (600, 404), (566, 406), (566, 390)], '#fcfeff', 0.6)
    image = Image.composite(paper, image, Image.fromarray((~ink(image, [(545, 345), (600, 345), (560, 420), (545, 420)], lambda r, g, b: r > b + 14, 2) * 255).astype('uint8')))
    image = paint(image, [(622, 399), (684, 399), (682, 414), (622, 414)], '#fcfeff', 0.6)
    for words, where in (('Di Gi Charat', box(637, 371, 104, 21, -3)), ('Fantasy', box(637, 389, 84, 21, -3))):
        blue_ = tint(letters(words, 'brush', size=300, stroke=0.03), '#28bef0', '#0f78c8')
        image = place(image, letters(words, 'brush', '#0a5a96', 300, stroke=0.03), [(x + 0.9, y + 1.1) for x, y in where], alpha=0.55, blur=0.4)
        image = place(image, blue_, where, blur=0.2)
    image = place(image, tint(letters('Excellent', 'marker', size=300), '#ffc83c', '#f08c1e'), box(652, 406.5, 50, 10, 0), blur=0.2)
    image = weave(image, ink(image, rect(121, 41, 143, 140), lambda r, g, b: np.minimum(r, g) > 178, 2.2), reach=30, patch=3)
    return place(image, letters('ANGELS RETURN', 'times', '#eef0f8', stroke=0.01), box(131.5, 90, 94, 13, 90), blur=0.4)


@art('am004')
def noodle_stall(name):
    image = picture(name)
    spots = (('R', 168, 217), ('A', 217, 266), ('M', 266, 314), ('EN', 314, 358))
    image = mend(image, ink(image, rect(171, 78, 214, 114), below(image, 0.8, 12), 2) | ink(image, rect(221, 78, 263, 115), below(image, 0.8, 12), 2)
                 | ink(image, rect(268, 78, 311, 115), below(image, 0.8, 12), 2) | ink(image, rect(318, 78, 354, 113), below(image, 0.8, 12), 2), 1)
    for words, x0, x1 in spots:
        image = place(image, letters(words, 'brush', '#4b191e', stroke=0.03), rect(x0 + 7, 80, x1 - 7, 112), fit='center', blur=0.4, alpha=0.88)
    pork = [(130, 80), (163, 80), (164, 114), (132, 114)]
    image = mend(image, ink(image, pork, below(image, 0.86, 12), 2), 1)
    image = place(image, letters('PORK', 'brush', '#5f2323', stroke=0.02), box(148, 97, 28, 12, -8), blur=0.5, alpha=0.8)
    for x, y in ((112, 104), (384, 101)):  # the lanterns
        where = rect(x - 8, y - 20, x + 8, y + 21)
        image = mend(image, ink(image, where, lambda r, g, b: np.asarray(image.convert('L')) > np.asarray(image.convert('L').filter(ImageFilter.GaussianBlur(6))) + 7.0, 2), 1)
        image = place(image, letters('RAMEN', 'gothic', '#ffd7b4'), box(x, y, 36, 9, 90), blur=0.6, alpha=0.75)
    return image


@art('ed008')
def desk(name):
    image = picture(name)
    image = mend(image, ink(image, [(28, 25), (76, 4), (88, 30), (52, 60), (30, 44)], dark(185), 2.5) & ~ink(image, rect(48, 0, 68, 8), red(40), 2))
    image = place(image, letters('Meeting', 'marker-thin', '#141418'), box(57, 24, 46, 17, -24), fit='center')
    image = place(image, letters('8:00 PM', 'marker-thin', '#141418'), box(66, 45, 40, 13, -22), fit='center')
    image = mend(image, ink(image, [(0, 82), (32, 80), (50, 96), (52, 122), (8, 122), (0, 110)], dark(185), 2.5))
    image = place(image, letters('Editor', 'marker-thin', '#141418'), box(18, 92, 32, 13, -20), fit='center')
    return place(image, letters('called', 'marker-thin', '#141418'), box(28, 109, 34, 14, -20), fit='center')


@art('ed012')
def journal(name):
    return swap(picture(name), [(342, 416), (390, 392.5), (402, 405), (354, 428.5)], dark(175), 'JOURNAL', box(371.5, 410, 50, 11, -26), 'times', '#0f0f0f', 2)


@art('ed015')
def script_book(name):
    image = mend(picture(name), ink(picture(name), [(680, 440), (706, 455), (706, 500), (682, 514), (636, 480), (636, 462), (650, 446)], dark(80), 3.2), 1)
    image = place(image, letters('THE ORIGINAL', 'gothic-heavy', '#0c100e'), box(686, 455, 44, 7, 33), fit='center')
    image = place(image, letters('EVANGELION', 'gothic-heavy', '#0c100e'), box(674, 473, 72, 12, 33), fit='center')
    return place(image, letters('Episode 27', 'gothic-heavy', '#0c100e'), box(662, 490, 50, 9, 33), fit='center')


@art('ed017')
def tram_door(name):
    image = picture(name)
    for corners in ([(532, 453), (551.5, 462.5), (526.5, 519), (508, 511.5)], [(617, 489), (636, 497.5), (611, 554), (592.5, 545.5)]):
        a, b, c, d = corners
        image = mend(image, ink(image, corners, dark(150), 2.4))
        image = place(image, letters('AUTOMATIC DOOR', 'gothic-heavy', '#2d1414'), between([b, c, d, a], 0.05, 0.22, 0.95, 0.78), blur=0.2)
    image = weave(image, ink(image, [(741, 334), (763, 342), (736, 424), (713, 416)], light(165), 2.4), reach=30, patch=3)
    image = place(image, letters('ANGELS RETURN', 'times', '#f2f2f8', stroke=0.01), box(737, 380, 92, 15, 110.5))
    image = weave(image, ink(image, [(694, 576), (748, 594), (748, 600), (692, 600)], lambda r, g, b: (r - b > 60) & (g - b > 40), 3), reach=30, patch=3)
    return place(image, letters('AUG 22', 'arial-black', '#fff05a', 200, stroke=0.12, edge='#141414'), box(718, 592, 50, 16, 19))


@art('ed021')
def poster(name):
    image = picture(name)
    image = mend(image, ink(image, [(487, 91), (516, 93), (480, 180.5), (450.5, 177.5)], dark(170), 2))
    image = place(image, letters('NEW!', 'gothic-heavy', '#3c3219'), box(483, 136, 78, 21, 111.5))
    hair = ink(image, [(420, 90), (470, 115), (470, 132), (430, 170), (410, 175)], lambda r, g, b: r - g > 88, 2)
    image = swap(image, [(452, 103), (469, 106), (449, 184), (426, 180)], dark(135), 'Mini Eel Bento', box(443.5, 153, 62, 9.5, 108), 'gothic-heavy', '#463223', 1.8, under=hair)
    image = mend(image, ink(image, [(340, 243), (392, 252), (390, 276), (352, 270)], below(image, 0.82, 8), 2))
    image = place(image, letters('Amazingly', 'gothic-heavy', '#a03732'), box(365, 252.5, 46, 8, 8), fit='center')
    return place(image, letters('low price!', 'gothic-heavy', '#a03732'), box(371, 264, 38, 8, 8), fit='center')


@art('h004')
def banner(name):
    image = mend(picture(name), ink(picture(name), rect(345, 258, 377, 546), red(28), 3), 1.5)
    slots = 'BIG SALE NOW ON!'
    step = (540 - 262) / sum(1 if c != ' ' else 0.5 for c in slots)
    y = 262
    for c in slots:
        if c != ' ':
            high = step * 0.84
            wide = {'I': 6.5, '!': 6.5, 'W': 27}.get(c, 22)
            x = 359 + (y - 262) * 0.013
            image = place(image, letters(c, 'gothic-heavy', '#c35f64'), rect(x - wide / 2, y, x + wide / 2, y + high), blur=0.4, alpha=0.93)
        y += step * (1 if c != ' ' else 0.5)
    return image


@art('h011', 'h022')
def cinema(name):
    image = picture(name)
    day = name == 'h011'
    sign = [(76, 74), (640, 64), (640, 132), (76, 138)]
    old = ink(image, sign, below(image, 0.74 if day else 0.72, 14), 4.5)
    image = mend(image, old, 4 if day else 2.5)
    x0, x1 = 88, 636
    words = [('K', 1), ('I', .45), ('N', 1), ('E', .9), ('M', 1.15), ('A', 1), (' ', .7), ('T', .95), ('O', 1.1), ('K', 1), ('Y', 1), ('O', 1.1), ('-', .6), ('3', .85)]
    step, x = (x1 - x0) / sum(w for _, w in words), x0
    for c, w in words:  # the sign bends away on the left: the letters get smaller there
        part = (x - x0) / (x1 - x0)
        top, high = 86 - 14 * part ** 0.7, 44 + 10 * part ** 0.7
        if c != ' ':
            wide = step * w * (0.68 if c not in 'I-' else 0.42)
            left = x + (step * w - wide) / 2
            where = rect(left, top, left + wide, top + high) if c != '-' else rect(left, top + high * 0.46, left + wide, top + high * 0.57)
            image = place(image, letters(c, 'arial-round', '#1c191b' if day else '#0f1016'), where, blur=0.5, glow=('#000000', 2.5, 0.3))
        x += step * w
    return image


@art('h013')
def ward_signs(name):
    image = picture(name)
    bright = lambda r, g, b: np.asarray(image.convert('L')).astype(int) > np.asarray(image.convert('L').filter(ImageFilter.GaussianBlur(9))).astype(int) + 8
    for where in (rect(406, 206, 467, 225), rect(391, 236, 478, 257), rect(391, 257.5, 478, 279), rect(531, 210, 578, 232), rect(502, 236, 579, 253)):
        image = mend(image, ink(image, where, bright, 3), 1)
    image = mend(image, ink(image, [(317, 184), (372, 184), (322, 206), (317, 207)], light(90), 2.5))
    image = mend(image, ink(image, rect(352, 185, 392, 204), bright, 3.5), 1)
    image = mend(image, ink(image, rect(320, 207, 382, 229), bright, 3.5), 1)
    for words, where, alpha in (('2F Wards', rect(409, 209, 465, 222), 0.85), ('Radiology', rect(394, 239, 474, 255.5), 0.85), ('X-Ray Reception', rect(394, 261, 476, 274), 0.85),
                                ('Neuro', rect(321, 187, 358, 199), 0.8), ('Surgery', rect(336, 212, 376, 224), 0.32),
                                ('SMOKING', rect(533, 215, 577, 226), 0.85), ('AREA', rect(516, 238, 566, 249), 0.85)):
        image = place(image, letters(words, 'round', '#ebf0f2', stroke=0.02), where, fit='center', blur=0.7, alpha=alpha)
    return image


@art('pc_d008')
def calendar(name):
    image = picture(name)
    for words, x, y in (('WED', 20, 73.5), ('THU', 45, 59), ('FRI', 68, 45), ('SAT', 91, 30.5), ('SUN', 113.5, 17.5)):
        old = red(35) if words == 'SUN' else dark(125)
        image = swap(image, box(x, y, 15.5, 14, -31), old, words, box(x, y, 17, 7.5, -31), 'gothic-heavy', '#b4143c' if words == 'SUN' else '#141216', 1.4)
    return image


@art('pc_d012')
def black_book(name):
    image = mend(picture(name), ink(picture(name), [(359, 244), (418, 212), (434, 240), (380, 274), (364, 268)], lambda r, g, b: r > 48, 1.8))
    return place(image, letters('Black Book', 'hand', '#b4c3d7', stroke=0.01), box(401, 244, 68, 17, -26), fit='center', blur=0.3)


@art('ae031')
def sash(name):
    image = picture(name)
    front, back = [(359, 362), (390, 366), (392, 382), (379, 404)], [(410, 409), (490, 499), (491, 512), (497, 530), (494, 541), (483, 544), (469, 521), (399, 435)]
    shade = [(380, 440), (408, 400), (430, 415), (398, 442)], [(486, 500), (500, 500), (505, 545), (482, 552), (486, 520), (478, 516)], [(388, 350), (400, 350), (400, 400), (385, 396)]
    shaded = area(image, shade[0]) | area(image, shade[1]) | area(image, shade[2])
    for part in front, back:
        old = ink(image, part, lambda r, g, b: (r - b > 40) | (r + g + b < 420), 2.2)
        for where, colour in ((old, '#fdfdff'), (old & shaded, '#bec3e1')):
            image.paste(Image.new('RGBA', image.size, colour), (0, 0), Image.fromarray((where * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(0.5)))
    for start, end in (((412, 405.5), (491.5, 498)), ((491.5, 498), (492.5, 510)), ((492.5, 510), (498.5, 527)), ((498.5, 527), (495.5, 545))):
        image = rule(image, start, end, '#1c1210', 1.5)
    arm = ~(area(image, [(356, 358), (393, 358), (394, 385), (388, 396), (379, 408)]) | area(image, [(412, 404), (494, 498), (501, 530), (486, 553), (390, 434)]))
    for words, where in (('CON', box(378, 384, 38, 13.5, 62)), ('GRATS, MAJOR!', box(446, 478, 144, 21, 52))):
        for colour, hide in (('#fa2823', arm), ('#b41e0a', arm | ~shaded)):
            image = place(image, letters(words, 'gothic-heavy', colour, stroke=0.075, edge='#1e0505'), where, under=hide)
    return image


@art('am044')
def zoo(name):
    image = picture(name)
    wood = [(26, 160), (27, 130), (50, 112), (90, 92), (120, 88), (126, 100), (112, 107), (84, 118), (62, 138), (44, 156)]
    image = weave(image, ink(image, wood, lambda r, g, b: (r > 165) & (r - b > 70) & (g > 88) & (g < 225), 2.6), reach=26, patch=2,
                  avoid=ink(image, [(60, 145), (130, 100), (135, 160), (70, 160)], lambda r, g, b: b > 90, 2) | ~area(image, [(26, 174), (26, 132), (56, 108), (92, 94), (118, 89), (128, 96), (100, 160)]))
    rabbit = ink(image, [(60, 150), (66, 124), (100, 105), (113, 90), (140, 80), (140, 170), (70, 170)], lambda r, g, b: (b > 105) | (r < 45), 1.6)
    for c, x, y, turn in (('P', 36, 141, -38), ('E', 48, 128, -34), ('T', 60, 118.5, -29), ('T', 71.5, 111.5, -25), ('I', 81, 107, -22), ('N', 91, 103, -19), ('G', 104, 99, -14), ('Z', 119, 97, -10)):
        image = place(image, tint(letters(c, 'marker'), '#ffc814', '#f58c0a'), box(x, y, 4.5 if c == 'I' else 10.5, 17, turn), under=rabbit, blur=0.2)
    return image


@art('ae052')
def rubbish_bag(name):
    image = picture(name)
    for words, where in (('TOKYO-3 CITY', box(70, 107, 66, 12, 41)), ('OFFICIAL TRASH BAG', box(62.5, 118, 50, 13, 38))):
        image = mend(image, ink(image, where, below(image, 0.84, 7), 1.8))
    image = place(image, letters('TOKYO-3 CITY', 'gothic', '#5a5a5a'), box(70, 107, 52, 7, 41), alpha=0.9)
    return place(image, letters('OFFICIAL TRASH BAG', 'gothic', '#5a5a5a'), box(63, 118, 50, 6, 38), alpha=0.9)


@art('ac006')
def fair(name):
    image = mend(picture(name), ink(picture(name), [(50, 100), (78, 104), (75, 131), (58, 130), (44, 110)], red(25), 2.2))
    image = place(image, letters('NEW', 'marker-thin', '#d75f4b'), box(62, 110, 24, 9, 7))
    return place(image, letters('BOOK', 'marker-thin', '#d75f4b'), box(65, 122.5, 21, 8.5, 7))


@art('ac011')
def sports_day(name):
    image = picture(name)
    outline = [(164.5, 70.5), (178, 73), (194, 74), (207, 73.5), (199, 87), (193, 100), (180, 95), (168, 92), (156, 92.5)]
    flag = area(image, outline)
    image = mend(image, ink(image, rect(121, 64, 199, 99), red(28), 2) & ~flag)
    image = place(image, letters('RED TEAM', 'gothic-heavy', '#dc1e1e'), rect(122, 72, 197, 92), under=flag)
    image = paint(image, outline, '#f5f7fa')
    image = paint(image, [(176, 72.7), (183, 73.5), (172, 93), (166, 92)], '#d7dce6', 0.8)
    image = paint(image, [(196, 74), (201, 74), (190, 98.5), (185, 96.5)], '#dce1eb', 0.8)
    for start, end in zip(outline, outline[1:] + outline[:1]):
        image = rule(image, start, end, '#3c3c46', 0.8)
    image = place(image, letters('VICTORY', 'gothic-heavy', '#14141a', slant=0.15), [(166, 76.5), (201, 80), (194, 94), (162, 88)])
    image = mend(image, ink(image, rect(251, 83, 275, 90), dark(110), 1.5) & ~ink(image, rect(245, 86, 276, 100), red(18), 1.5))
    return place(image, letters('1st JHS', 'gothic-heavy', '#14141a'), rect(253, 83.5, 273, 89))


@art('ds_bg195')
def card_poster(name):
    image = picture(name)
    head = [(314, 44), (322, 50), (384, 11), (384, 0), (367, 0)]
    image = mend(image, area(image, head), 1)
    image = place(image, letters('POINT CARD', 'arial-round', '#fff5a5', stroke=0.05, edge='#d2aa5a'), box(350, 22, 80, 11, -36), blur=0.3)
    image = mend(image, ink(image, [(351, 93), (363, 86.5), (384, 73), (384, 82), (356, 100)], red(40), 1.6))
    return place(image, letters('REWRITE CARD', 'gothic-heavy', '#c85a46'), box(371, 82, 42, 5, -34))


@art('pc_d016')
def home_page(name):
    image, turn = picture(name), -27.8
    for words, x, y, w, wide in (('Go', 26, 108, 34, 13), ('Favorites', 73, 84, 54, 42), ('Help', 122.5, 57, 36, 21)):
        image = swap(image, box(x, y, w, 13.5, turn), dark(150), words, box(x, y, wide, 9, turn), 'arial-plain', '#0a0a0a', 1.8)

    def plaid(image, x, y, w, h, test, by=2):
        other = area(image, rect(0, 0, 800, 600)) & ~ink(image, rect(0, 0, 800, 600), lambda r, g, b: (r > 214) & (g > 150) & (b > 145) & (r - b > -4), 0)
        return weave(image, ink(image, box(x, y, w, h, turn), test, by), reach=70, patch=4, avoid=grow(other, 2.5))

    strong, soft = blue(20), blue(-8)
    image = plaid(image, 180, 222, 72, 24, strong)
    image = place(image, letters("You're No.", 'arial-round', '#1478dc', stroke=0.01), box(180, 221, 62, 13, turn), fit='right')
    image = plaid(image, 443, 85.5, 219, 30, strong)
    image = place(image, letters('to come and peek at me ♪', 'gothic-heavy', '#1478dc'), box(445, 85, 204, 16.5, turn), fit='left')
    for words, x, y, w, wide, fit in (('So embarrassing', 28, 352, 62, 62, 'right'), ('My feelings...', 48.5, 428.5, 64, 58, 'center'), ('Leave a message', 90.5, 491, 86, 74, 'center'), ("Let's chat ♪", 118.5, 551, 80, 58, 'center')):
        image = plaid(image, x, y, w, 15, soft)
        image = place(image, letters(words, 'gothic', '#4182c8'), box(x, y, wide, 10, turn), fit=fit)
    image = plaid(image, 547, 513, 160, 17, soft)
    image = plaid(image, 557, 527, 194, 17, soft)
    image = place(image, letters('Last updated: Aug. 20, 2015', 'gothic', '#4182c8'), box(547, 513, 150, 11.5, turn), fit='center')
    image = place(image, letters('New pictures added to Photo!!', 'gothic', '#4182c8'), box(557, 527, 178, 11.5, turn), fit='center')
    pale = lambda r, g, b: r > 45
    image = mend(image, ink(image, [(20, 577), (44, 564), (54, 580), (28, 597)], pale, 1.8))
    image = place(image, letters('Online\nServices', 'arial-plain', '#e6f0f0', line=1.1), box(37, 579, 30, 18, turn), fit='center')
    image = mend(image, ink(image, [(0, 527), (20, 516), (24, 525), (0, 541)], pale, 1.8))
    image = place(image, letters('Inbox', 'arial-plain', '#e6f0f0'), box(9, 529.5, 22, 7.5, turn), fit='center')
    image = mend(image, ink(image, [(39, 505), (44, 503), (51, 521), (43, 528)], pale, 1.6))
    image = mend(image, ink(image, [(67, 567), (76, 563), (80, 573), (72, 578)], pale, 1.6))
    banner_ = [(520, 602), (622, 550), (647, 543), (670, 580), (632, 602)]
    image = mend(image, ink(image, banner_, lambda r, g, b: (r + g + b < 380) | (g > 150), 3.2))
    for words, x, y, w in (('LOVELY GIRL', 583, 583, 134), ('RANKING!', 616, 590, 80)):
        art_ = letters(words, 'gothic-heavy', '#ffffff', 200)
        colours = np.asarray(art_).copy()
        ramp = np.linspace(0, 1, art_.width)[None, :, None]
        colours[..., :3] = ((1 - ramp) * np.array([110, 240, 225]) + ramp * np.array([255, 205, 110])).round()
        where = box(x, y, w, 15, turn)
        image = place(image, letters(words, 'gothic-heavy', 'black', 200, stroke=0.13), box(x, y, w + 4.5, 19.5, turn))
        image = place(image, Image.fromarray(colours), where)
    return image


# --- The icons of the goods --------------------------------------------------------

@art('itm_icn')
def goods(name):
    strip, entry = picture(name), entries()[name]

    def cover(corners):
        return lambda l, t, r, b: between(corners, l, t, r, b)

    book, thin, thick = (cover(c) for c in ([(2, 21), (43, 12), (81, 47), (32, 61)], [(3, 22.5), (43, 15), (81, 49), (33, 64)], [(26, 9), (74, 13), (66, 60), (6, 52.5)]))
    red_spine = cover([(4, 24), (14, 21.5), (44, 60), (35, 62.5)])

    def quiz_book(i):
        i = mend(i, ink(i, book(0.03, 0.08, 0.98, 0.36), below(i, 0.93, 5), 1.6) & ~ink(i, rect(18, 24, 66, 50), lambda r, g, b: r > b + 20, 2))
        i = place(i, letters('IMPOSSIBLY EASY\nQUESTIONS', 'gothic-heavy', '#fff5a0', 200, stroke=0.05, edge='#285f78'), book(0.08, 0.1, 0.9, 0.34))
        return place(paint(i, [(23.5, 47.5), (52, 53), (51, 55), (25, 50)], '#f07d7d'), letters('100 TESTS', 'gothic-heavy', 'white'), [(25, 47.8), (50, 52.6), (48.5, 54.8), (26, 50.6)])

    def travel_book(i):
        i = mend(i, ink(i, red_spine(0.1, 0.03, 0.95, 0.97), lambda r, g, b: g > 95, 1.4))
        a, b, c, d = red_spine(0.18, 0.05, 0.86, 0.95)
        return place(i, letters('AZURE GURU', 'times', '#f5cd5f', stroke=0.02), [d, a, b, c])

    def novel(i):
        i = mend(i, ink(i, book(0.1, 0.05, 0.95, 0.38), lambda r, g, b: (r > 215) & (r - b > 40), 1.8))
        i = place(i, letters('Easy\nTable Manners', 'times', '#ffe178', 200, line=1), book(0.16, 0.08, 0.86, 0.32), blur=0.2)
        i = mend(i, ink(i, book(0.4, 0.85, 0.97, 0.99), lambda r, g, b: g > 140, 1.5))
        return place(i, letters('ETIQUETTE', 'times', '#fff5f0'), book(0.52, 0.87, 0.86, 0.95))

    def crisps(i):
        i = mend(i, ink(i, [(37, 13), (69, 19), (66, 38), (28, 32)], lambda r, g, b: (r > 150) & (b - g > 10), 1.8))
        i = place(i, letters('BOTATO\nCHIBS', 'gothic-heavy', '#dc1482', 200, line=0.95, stroke=0.02), [(38, 14.5), (68, 21), (62.5, 36), (32, 28.5)])
        i = paint(i, [(24, 33), (32, 32.2), (50, 37), (54.5, 41), (54, 46), (46, 43), (27, 38.5)], '#dc1482')
        return place(i, letters('LIGHTLY SALTED', 'gothic-heavy', 'white'), [(26.5, 33.8), (52, 40), (51.8, 43.6), (27, 37)])

    def tea(i):
        i = mend(i, ink(i, rect(26, 29, 54, 70), lambda r, g, b: (g < 125) & (r < 100), 2.2) & ~area(i, rect(23, 52, 31, 70)), 0.6)
        return place(i, letters('TEA', 'brush', '#0f3219', stroke=0.02), box(41.5, 50, 38, 17, 90))

    def vitamins(i):
        i = mend(i, ink(i, rect(26, 40.5, 57, 48.5), dark(170), 1.6))
        return place(i, letters('VITAMIN Z', 'gothic-heavy', '#14140f'), [(27, 43), (55, 42.4), (55, 47), (27, 47.6)])

    def catalogue(i):
        i = mend(i, ink(i, thick(0.03, 0.87, 0.93, 1.0), dark(150), 1.4))
        return place(i, letters('KONGA MARKET CATALOGUE', 'gothic-heavy', '#1e1e1e'), thick(0.08, 0.9, 0.9, 0.98))

    def rabbit_diary(i):
        i = mend(i, ink(i, thin(0.5, 0.76, 0.98, 0.93), lambda r, g, b: (r < 150) & (b > r + 8), 1.8))
        return place(i, letters('RABBIT DIARY', 'gothic-heavy', '#325a8c'), thin(0.3, 0.86, 0.88, 0.95))

    def cat_book(i):
        i = mend(i, ink(i, thin(0.1, 0.07, 0.95, 0.24), lambda r, g, b: g > 95, 1.6))
        return place(i, letters('CATS COME RUNNING', 'gothic-heavy', '#f5e6e6'), thin(0.12, 0.1, 0.9, 0.19))

    def picture_book(title, colour, test, line=None):
        def draw(i):
            i = mend(i, ink(i, thin(0.06, 0.05, 0.97, 0.21), test, 1.8))
            i = place(i, letters(title, 'marker', colour), thin(0.14, 0.07, 0.86, 0.19))
            if line:
                words, ink_, test_ = line
                i = mend(i, ink(i, thin(0.1, 0.86, 0.95, 0.985), test_, 1.6))
                i = place(i, letters(words, 'gothic-heavy', ink_), thin(0.18, 0.88, 0.86, 0.96))
            return i
        return draw

    covers = {6: quiz_book, 8: travel_book, 9: novel, 31: crisps, 33: tea, 35: vitamins, 40: catalogue, 41: catalogue,
              57: picture_book('Ham?', '#4baf23', lambda r, g, b: g - r > 20, ('ALL ABOUT HAMSTERS', '#dc6446', lambda r, g, b: r - g > 28)),
              58: picture_book('Slither', '#eb8ce1', lambda r, g, b: r - g > 20, ('ALL ABOUT SNAKES', '#50509b', dark(200))),
              59: rabbit_diary, 60: cat_book}
    for number, draw in covers.items():
        x = entry['frames'][number][0]
        strip.paste(draw(strip.crop((x, 0, x + 83, 83))), (x, 0))
    return strip


@art('ac010')
def pennant(name):
    image = picture(name)
    old = ink(image, [(110, 94), (146, 86), (172, 106), (200, 130), (206, 156), (186, 158), (112, 126)], lambda r, g, b: (r - g > 70) & (g < 125), 4)
    image = mend(image, old)
    for c, x, y, size in (('O', 122, 107, 23), ('K', 134.5, 113, 22), ('I', 144.5, 118, 21), ('N', 155, 123.5, 21), ('A', 168, 131, 20), ('W', 182, 139.5, 19), ('A', 196, 147.5, 17)):
        wide = {'I': 0.42, 'W': 1.05}.get(c, 0.8)
        image = place(image, letters(c, 'marker', '#d2323c', 200, stroke=0.1, edge='white'), box(x, y, size * wide, size, 31), blur=0.3)
    return image


@art('ad033')
def newspaper(name):
    image = picture(name)
    image = mend(image, ink(image, [(463, 139), (527, 183), (520, 193), (457, 150)], dark(120), 2))
    image = place(image, letters('THE INDUSTRY DAILY', 'times', '#1e1e1e'), box(492, 166.5, 66, 9, 34.5))
    head = [(466, 169), (565.5, 239), (558, 251.8), (458.5, 182)]
    image = paint(image, head, '#0c0c0c')
    image = place(image, letters('NIPPON STEEL: MPEG2', 'gothic-heavy', '#f0f0f0'), between(head, 0.04, 0.17, 0.96, 0.83))
    image = mend(image, ink(image, [(487, 212), (566, 262), (560, 272), (481, 222)], dark(150), 2))
    return place(image, letters('Decoder chip on sale soon', 'times', '#282828'), box(523, 242, 80, 9, 32.5))


@art('ae017')
def entry_plug(name):
    # The screen is seen from behind, so its words are mirrored.
    image = picture(name)
    old = ink(image, [(626, 270), (690, 236), (702, 240), (702, 268), (634, 306), (626, 304)], lambda r, g, b: (r > 165) & (g > 88) & (r - b > 80), 2.2)
    image = mend(image, old)
    words = letters('VOICE', 'times-plain', '#faaf28', stroke=0.012).transpose(Image.FLIP_LEFT_RIGHT)
    return place(image, words, [(632, 279), (697, 243), (697, 263), (632, 299)])



# --- The countdown in the movies --------------------------------------------------

COUNTDOWN = {  # width, height, where "time left" and "seconds" stand (left, top, right, bottom), and the frames if not all
    'bm0711': (320, 224, (142, 188, 194, 205), (270, 188, 288, 205)),
    'bm0712': (320, 224, (142, 188, 194, 205), (270, 188, 288, 205)),
    'ds_cut178': (320, 256, (142, 201, 194, 218), (270, 201, 287, 218)),
    'ds_cut179': (320, 256, (142, 201, 194, 218), (270, 201, 287, 218)),
    'eva_op': (640, 448, (284, 383, 385, 413), (544, 383, 575, 413), range(2532, 2645)),
}


def ffprobe(path):
    return json.loads(subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_streams', '-of', 'json', path],
                                     capture_output=True, check=True).stdout)['streams'][0]


def yuv(source, width, height):
    raw = ffmpeg('-i', source, '-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-', timeout=300)
    return np.frombuffer(raw, np.uint8).reshape(-1, height * 3 // 2, width)


def encoded(name, frames, width, height, tags):
    with tempfile.TemporaryDirectory() as folder:
        film, pictures = Path(folder) / 'film.mp4', Path(folder) / 'frames'
        pictures.write_bytes(frames.tobytes())
        for crf in range(16, 30, 2):
            ffmpeg('-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-s', f'{width}x{height}', '-r', tags['r_frame_rate'], '-i', pictures, '-c:v', 'libx264',
                   '-preset', 'slow', '-crf', crf, '-pix_fmt', 'yuv420p', '-vf', 'setsar=1', '-colorspace', tags['color_space'], '-color_range', 'tv',
                   '-movflags', '+faststart', film, timeout=600)
            if film.stat().st_size <= 15 * 2 ** 20:
                return film.read_bytes()
    raise ValueError(f'{name} does not fit the size limit')


def countdown(name):
    """The numbers stay. Only the words are exchanged, in the movie's own colours, so everything else is untouched."""
    source = CACHE / entries()[name]['file']
    width, height, left, right, *only = COUNTDOWN[name]

    def make():
        frames = yuv(source, width, height).copy()
        light_ = frames[:, :height]
        words = np.zeros((height, width), bool)
        for x0, y0, x1, y1 in (left, right):
            words[y0:y1, x0:x1] = True
        # The words are white in every frame of the countdown. Find them, then the frames.
        some = only[0] if only else range(len(frames))
        strokes = words & (np.percentile(light_[some], 4, axis=0) > 175)
        shown = [n for n in some if light_[n][strokes].mean() > 205 and np.percentile(light_[n][strokes], 8) > 150]
        hole = grow(strokes, 1.7 if width == 320 else 2.6) & grow(words, 1)
        small = hole.reshape(height // 2, 2, width // 2, 2).any(axis=(1, 3))
        white = Image.new('RGBA', (width, height), (255, 255, 255, 0))
        for text, (x0, y0, x1, y1) in (('TIME LEFT', left), ('SEC', right)):
            high = (y1 - y0) * 0.1
            white = place(white, letters(text, 'arial', 'white'), rect(x0 + high, y0 + 2 * high, x1 - high, y1 - 1.6 * high))
        ink_ = np.asarray(white.getchannel('A')) / 255
        pale = ink_.reshape(height // 2, 2, width // 2, 2).mean(axis=(1, 3))
        for n in shown:
            frame = frames[n]
            above = np.asarray(mend(Image.fromarray(np.dstack([frame[:height]] * 3)), hole, steps=40))[..., 0]
            frame[:height] = (above * (1 - ink_) + 235 * ink_).round()
            for plane in np.split(frame[height:].reshape(2, height // 2, width // 2), 2):
                colour = np.asarray(mend(Image.fromarray(np.dstack([plane[0]] * 3)), small, steps=40))[..., 0]
                plane[0] = (colour * (1 - pale) + 128 * pale).round()
        return encoded(name, frames, width, height, ffprobe(source))

    return cached(source.read_bytes(), 'english countdown 2', COUNTDOWN[name], make=make)


# --- The credits of the Dreamcast version, which only the album shows -----------------

CAST, CREW = (307, 326), (275, 296)  # where the jobs end and the names begin
CREDITS = [  # columns, then lines: how far down the roll, job, name. A line without columns stands in the middle.
    (None, [(439, 'Cast'), (1298, 'PC Version Staff'), (3812, 'Dreamcast Version Staff'), (4297, 'Opening Theme: “Happiness Is the Scent of Sin”')]),
    (CAST, [
        (498, 'Rei Ayanami', 'Megumi Hayashibara'), (557, 'Shinji Ikari', 'Megumi Ogata'), (585, 'Asuka Langley Soryu', 'Yuko Miyamura'),
        (614, 'Misato Katsuragi', 'Kotono Mitsuishi'), (643, 'Ritsuko Akagi', 'Yuriko Yamaguchi'), (671, 'Toji Suzuhara', 'Tomokazu Seki'),
        (701, 'Kensuke Aida', 'Tetsuya Iwanaga'), (730, 'Hikari Horaki', 'Junko Iwao'), (759, 'Gendo Ikari', 'Fumihiko Tachiki'),
        (787, 'Kozo Fuyutsuki', 'Motomu Kiyokawa'), (816, 'Ryoji Kaji', 'Koichi Yamadera'), (845, 'Maya Ibuki', 'Miki Nagasawa'),
        (873, 'Shigeru Aoba', 'Takehito Koyasu'), (902, 'Makoto Hyuga', 'Hiro Yuki'), (931, 'Kaworu Nagisa', 'Akira Ishida'),
        (989, '', 'Eiji Maruyama'), (1018, '', 'Tomomichi Nishimura'), (1047, '', 'Jin Yamanoi'), (1076, '', 'Kumi Sakuma'),
        (1133, 'Lieutenant', 'Kenichi Suzumura'), (1191, 'Di Gi Charat', 'Asami Sanada')]),
    (CREW, [
        (1366, 'Key Art', 'Shuji Ono'), (1390, '', 'Ikuo Kuwana'), (1414, '', 'Shinichi Nishimura'), (1439, '', 'Tatsuro Motoki'),
        (1487, 'CG', 'Emiko Kubota (St. Revo)'), (1511, '', 'Shinichi Nishimura'), (1535, '', 'Tatsuro Motoki'), (1559, '', 'Kohei Eyama'),
        (1583, '', 'Masahiko Konishi'), (1607, '', 'Sesshu Kagawa'), (1631, '', 'Yoshimi Sato'), (1655, '', 'Shinichi Hamaya'),
        (1727, 'Scenario', 'Mitsuyasu Sakai'), (1752, '', 'Jun Tamaya'), (1800, 'Script', 'Nobuhiko Kobayashi'), (1824, '', 'Nobutaka Takeda'),
        (1848, '', 'Daisuke Hirose'), (1914, 'Sound Production', 'TWOFIVE'), (1938, '', 'Hiroshi Horiguchi (TWOFIVE)'),
        (1986, 'Sound Director', 'Hideyuki Tanaka (AUDIO TANAKA)'), (2010, '', 'Hitomi Matsumoto (TWOFIVE)'),
        (2058, 'Casting Cooperation', 'Nobue Yoshinaga (Arts Vision)'), (2106, 'Recording Studio', 'Tavac'), (2130, '', 'TWOFIVE Studio'),
        (2179, 'Voices, Sound Effects', 'Masayuki Jikihara'), (2203, '', 'Jun Tsukahara'), (2227, '', 'Ryoichi Sato'),
        (2299, 'Publishing Design', 'Yasuji Sugimoto'), (2347, 'Package Art', 'Light Artist Kira'), (2395, 'Promotional Art', 'Masayuki'),
        (2419, '', 'Shunji Suzuki'), (2467, 'Internet', 'Noriko Kamimura'), (2496, '', 'Yoshiro Manabe'), (2520, '', 'Hideo Seki'),
        (2544, '', 'Toru Tamagawa'), (2628, 'Publicity', ''), (2701, 'Production', 'Tomomi Nakamaru'), (2749, 'Coordinators', 'Masakatsu Ono'),
        (2773, '', 'Kazutaka Soekawa'), (2822, 'Debugging', 'Koichi Iwase (Prova Works Co., Ltd.)'), (2846, '', 'GAINAX Debug Team'),
        (2918, 'Programming', 'Tatsuro Hashimoto'), (3041, 'Cooperation', 'Animate Ltd.'), (3065, '', 'Culture Convenience'),
        (3089, '', 'Club Co., Ltd.'), (3113, '', 'Comiket Inc.'), (3134, '', '*Comic Market is a trademark and'),
        (3149, '', '*registered trademark of Comiket Inc.'), (3185, '', 'Tokyu Hands Inc.'), (3209, '', 'Big Apple Diner'),
        (3233, '', 'Matsumoto Kiyoshi Co., Ltd.'), (3252, '', '*(in Japanese syllabary order)'), (3278, '', '*Please note that the products shown here'),
        (3293, '', '*may differ from those actually sold.'), (3353, 'Supervision', 'Hiroki Sato'), (3377, '', 'Takami Akai (Nine Lives)'),
        (3449, 'Assistant Game Director', 'Miyuki Ito'), (3521, 'Producer', 'Yasuhiro Takeda'), (3594, 'Director', 'Jun Tamaya'),
        (3886, 'Product Manager', 'Ryuichi Nishizawa'), (3934, 'Director', 'Shinichi Sakamoto'), (3959, '', 'Naoyuki Watanabe'),
        (4007, 'Planner', 'Tsutomu Uchiyama'), (4055, 'Programming', 'Atsushi Joshu'), (4079, '', 'Shuichiro Moriyama'), (4103, '', 'Takeyuki Koso'),
        (4151, 'Graphics', 'Maki Ozora'), (4175, '', 'k2o'), (4327, 'Vocals', 'Yoko Takahashi'), (4375, 'Lyrics', 'Neko Oikawa'),
        (4399, 'Music and Arrangement', 'Toshiyuki Omori'), (4472, 'BGM Data', 'Tomoyuki Hamada (T’s Music)'),
        (4496, 'Sound Effects', 'Yoshiyuki Sumioka (T’s Music)'), (4567, 'Debugging', 'Iwao Yanagisawa'), (4591, '', 'Akira Iijima'),
        (4616, '', 'Yutaka Arima'), (4640, '', 'Takuro Matsuda'), (4712, 'PR and Publicity', 'Ken Harada'), (4736, '', 'Tomohiro Nakata'),
        (4808, 'Special Thanks', 'Tsuttsuu'), (4832, '', 'TAB Ltd.'), (4856, '', 'Yuka Sakurai'), (4976, 'Di Gi Charat Design', 'Koge-Donbo'),
        (5073, 'Producer', 'Hiroyuki Otaka'), (5145, 'Executive Producer', 'Takaaki Kidani'), (5699, 'Planning and Production', ''),
        (5751, 'Published and Sold by', '')]),
]
LOGOS = [(290, 2612, 640, 2645), (200, 2932, 640, 2967), (280, 5680, 640, 5800)]  # they stay


def credits_film():
    """White letters roll up over black, always at the same pace, and stop with the last two logos in the middle."""
    source = CACHE / entries()['staff']['file']
    width, height, pace, rest = 640, 448, 2.05, 2687

    def make():
        frames = yuv(source, width, height)
        tops = [round(pace * min(n // 2 * 2, rest)) for n in range(len(frames))]  # it moves with every second frame
        old = np.full((tops[-1] + height, width), 16, np.uint8)
        for n, y in enumerate(tops):  # the whole roll, from the middle of each frame
            old[y + 190:y + (250 if y < tops[-1] else 444)] = frames[n][190:250 if y < tops[-1] else 444]
        cover = Image.new('L', (width * 4, len(old) * 4))
        pen = ImageDraw.Draw(cover)
        for columns, lines in CREDITS:
            for y, *words in lines:
                spots = [(words[0], 17, 318, 'ms')] if not columns else [(words[0], 16.5, columns[0], 'rs'), (words[1], 18.5, columns[1], 'ls')]
                for text, size, x, anchor in spots:
                    size = 13.5 if text.startswith('*') else size
                    pen.text((x * 4, (y + size * 0.33) * 4), text.lstrip('*'), font=face('mincho', round(size * 4)), fill=255, stroke_width=1, stroke_fill=255, anchor=anchor)
        roll = 16 + np.asarray(cover.resize((width, len(old)), Image.LANCZOS), float) / 255 * 219
        for x0, y0, x1, y1 in LOGOS:
            roll[y0:y1, x0:x1] = old[y0:y1, x0:x1]
        roll = roll.round().clip(16, 235).astype(np.uint8)
        logo = frames[-1][:height][::2, ::2] > 225
        blue, red = (float(np.median(plane[logo])) for plane in frames[-1][height:].reshape(2, height // 2, width // 2))
        new = np.empty_like(frames)
        for n, y in enumerate(tops):
            new[n][:height] = roll[y:y + height]
            share = (new[n][:height].reshape(height // 2, 2, width // 2, 2).mean(axis=(1, 3)) - 16) / 219
            new[n][height:] = np.stack([128 + (tint_ - 128) * share for tint_ in (blue, red)]).round().reshape(height // 2, width)
        return encoded('staff', new, width, height, ffprobe(source))

    return cached(source.read_bytes(), 'english credits 1', CREDITS, LOGOS, make=make)


# ----------------------------------------------------------------------------------

def film(name):
    return credits_film() if name == 'staff' else countdown(name)


# --- Pictures made by hand -----------------------------------------------------------

PARTS = {  # what is taken of such a picture: the places with words, as boxes or outlines. The rest stays as it was drawn.
    'ac002': [(105, 84, 128, 190), (168, 4, 196, 82)], 'ac006': [(29, 88, 91, 146)], 'ac016': [(48, 101, 92, 145)],
    'ad033': [(449, 454, 500, 501), ((421, 194), (461, 119), (684, 256), (662, 282), (511, 289))],
    'ae017': [((612, 273), (737, 204), (737, 249), (612, 319))],
    'ae031': [((350, 344), (388, 348), (398, 418), (378, 422), (350, 378)), ((399, 412), (436, 404), (506, 508), (506, 556), (476, 552), (396, 436))],
    'ae052': [((31, 74), (62, 72), (100, 110), (100, 146), (74, 146), (31, 105))],
    'ae082': [((46, 64), (69, 53), (86, 54), (89, 68), (77, 71), (79, 87), (97, 97), (96, 105), (60, 108))],
    'am004': [(88, 76, 129, 131), (123, 74, 359, 119), (369, 76, 404, 124)],
    'am044': [((16, 164), (16, 120), (60, 84), (124, 75), (137, 82), (137, 99), (95, 116), (70, 136), (58, 152))],
    'ed008': [(56, 254, 118, 302), (0, 0, 104, 138)], 'ed015': [(630, 430, 720, 526)],
    'ed017': [(498, 444, 562, 532), (582, 478, 646, 566),
              ((741, 328), (800, 350), (800, 406), (750, 392), (738, 437), (704, 423)),
              ((656, 529), (708, 536), (772, 560), (800, 566), (800, 600), (700, 600), (634, 576))],
    'ed021': [(70, 422, 160, 484), (426, 82, 528, 194), (328, 232, 418, 290)],
    'h006': [((0, 0), (99, 0), (94, 149), (0, 114)), ((161, 65), (235, 113), (232, 237), (160, 212)),
             ((277, 22), (323, 63), (321, 169), (275, 135))],
}


def by_hand():
    return {path.stem: path for path in sorted(BY_HAND.glob('*.png'))}


def made(name):
    path = by_hand().get(name)
    if not path:
        return name, MADE[name]()
    old = picture(name)
    new = Image.open(path).convert('RGBA').resize(old.size, Image.LANCZOS)
    if old.getchannel('A').getextrema()[0] < 255:  # what was clear stays clear
        new.putalpha(old.getchannel('A'))
    if name not in PARTS:
        return name, new
    mask = Image.new('L', old.size)
    for part in PARTS[name]:
        ImageDraw.Draw(mask).polygon(part if isinstance(part[0], tuple) else rect(*part), fill=255)
    base = MADE[name]() if name in MADE else old
    return name, Image.composite(new, base, mask.filter(ImageFilter.GaussianBlur(1.5)))


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--look', type=Path, help='only write PNG files to this folder')
    parser.add_argument('names', nargs='*', help='only these pictures, with --look')
    options = parser.parse_args()
    if options.names and not options.look:
        parser.error('names need --look: the game takes all of them together')
    names = options.names or sorted({*MADE, *by_hand()})
    with ProcessPoolExecutor(6) as pool:
        done = dict(pool.map(made, names))
    for name, image in done.items():
        assert image.size == picture(name).size, name
    if options.look:
        options.look.mkdir(parents=True, exist_ok=True)
        for name, image in done.items():
            image.save(options.look / f'{name}.png')
        return
    result = Set('english_art')
    for name, image in done.items():
        old = entries()[name]
        result.picture(f'{name}.en', image, small='frames' in old or name.startswith('ui_'))
        result.entries[f'{name}.en'] |= {k: v for k, v in old.items() if k in ('size', 'frames', 'anim', 'scale')}
    films = [*COUNTDOWN, 'staff']
    with ProcessPoolExecutor(3) as pool:
        for name, path in zip(films, pool.map(film, films)):
            old = entries()[name]
            result.add(f'{name}.en', path, old['ext'], old['folder'], size=old.get('size'))
            if name in STILLS:
                frame = ffmpeg('-ss', STILLS[name], '-i', path, '-frames:v', 1, '-f', 'image2pipe', '-c:v', 'png', '-')
                result.picture(f'still_{name}.en', Image.open(io.BytesIO(frame)).convert('RGB').resize(SIZE, Image.LANCZOS))
    result.save()


if __name__ == '__main__':
    main()
