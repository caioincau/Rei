"""Interface plates without painted words, so the game can write on them in the player's language.

  ui_board_SHOP   the PC's item board for each of the eight shops, with the shop's own logo; ui_board_goods is plain.
                  Gamers is only on the PS2, so its board is the PC's frame with the PS2's stripes
  ui_schedule, ui_schedule_button, ui_album, ui_files   the PC's schedule, its button, the album, saving and loading
  ui_logo         the title of the game with Asuka's part, from the PS2
  ui_window, ui_window_battle   the PC's two text windows, wide enough for the PS2's lines
  ui_quiz_title   the title picture of the DS's quiz without its name and its small print
  ui_face, ui_face_battle, ui_status, ui_card, ui_mark   PC frames with their masks applied

The cleaned areas are given by hand. Run after extract_pc.py and extract_ps2.py, before build_assets.py.
"""
import json

import numpy as np
from PIL import Image, ImageDraw

from media import CACHE, SETS, Set

FOUND = {name: entry for part in ('ps2_images', 'pc_images', 'ds_images') for name, entry in json.loads((SETS / f'{part}.json').read_text()).items()}
SIGN = 104, 0, 380, 66   # on a board
EXIT = 410, 48, 462, 100  # the round button
BACK = 406, 100, 466, 122  # the word under it
GREY = (62, 90, 69)      # a square the PC paints where an icon goes


def picture(name):
    return Image.open(CACHE / FOUND[name]['file']).convert('RGBA')


def outside(image):
    """The black around a plate becomes transparent."""
    pixels = np.asarray(image).copy()
    black = Image.fromarray(np.where(pixels[..., :3].max(axis=2) < 12, 255, 0).astype('uint8')).copy()
    w, h = black.size
    for corner in ((0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)):
        if black.getpixel(corner) == 255:
            ImageDraw.floodfill(black, corner, 128)
    pixels[np.asarray(black) == 128] = 0
    return Image.fromarray(pixels)


def fill(image, box, colour=(0, 0, 0, 255)):
    image.paste(colour, box)


def across(image, box, down=False):
    """Fill a box with what is left and right of it (or above and below), going over from one to the other."""
    pixels = np.asarray(image).astype(float).copy()
    if down:
        pixels = pixels.swapaxes(0, 1)
        box = box[1], box[0], box[3], box[2]
    x0, y0, x1, y1 = box
    left, right = pixels[y0:y1, x0 - 3:x0].mean(axis=1), pixels[y0:y1, x1:x1 + 3].mean(axis=1)
    t = np.linspace(0, 1, x1 - x0)[None, :, None]
    pixels[y0:y1, x0:x1] = left[:, None] * (1 - t) + right[:, None] * t
    if down:
        pixels = pixels.swapaxes(0, 1)
    return Image.fromarray(pixels.round().astype('uint8'))


def patch(image, box, back):
    """Cover a box with the pattern at the same height from `back` on, its tones shifted so no edge shows."""
    pixels = np.asarray(image).astype(float).copy()
    x0, y0, x1, y1 = box
    around = np.s_[y0 - 1:y1 + 1, x0 - 1:x1 + 1]
    pattern = pixels[y0 - 1:y1 + 1, back - 1:back - 1 + x1 - x0 + 2]
    shift = pixels[around] - pattern  # only its rim counts; the inside is evened out from there
    shift[1:-1, 1:-1] = 0
    for _ in range(2000):
        shift[1:-1, 1:-1] = (shift[:-2, 1:-1] + shift[2:, 1:-1] + shift[1:-1, :-2] + shift[1:-1, 2:]) / 4
    pixels[around] = pattern + shift
    return Image.fromarray(pixels.clip(0, 255).round().astype('uint8'))


def ps2_logo(shop, size):
    """The sign of a PS2 board without its rounded frame."""
    return picture(f'shop{shop}').crop((142, 10, 308, 52)).resize(size, Image.LANCZOS)


def on_sign(board, colour, logo, at):
    """Paint the inside of the sign in one colour and put a logo on it."""
    inside = Image.new('L', board.size)
    ImageDraw.Draw(inside).polygon([(134, 5), (350, 5), (372, 33), (350, 60), (134, 60), (112, 33)], fill=255)
    board.paste(Image.new('RGBA', board.size, colour), (0, 0), inside)
    board.paste(logo, at)


def board(name, back=None):
    """A PC board. `back` is where the pattern that covers the painted word comes from: its left edge."""
    image = picture(name)
    pixels = np.asarray(image).copy()
    near = np.abs(pixels[..., :3].astype(int) - GREY).max(axis=2) < 40
    near[:186] = near[444:] = False
    slots = np.zeros_like(near)
    for column in range(3):
        for row in range(5):
            slots[190 + 53 * row:228 + 53 * row, 28 + 146 * column:62 + 146 * column] = True
    pixels[near & slots] = 0, 0, 0, 255
    image = Image.fromarray(pixels)
    if back is None:
        image = across(image, BACK, down=True)
    else:
        image = patch(image, BACK, back)
    arrow = picture('pc_it1gp').crop(EXIT)
    ring = Image.new('L', arrow.size)
    ImageDraw.Draw(ring).ellipse((5, 6, 46, 47), fill=255)
    image.paste(arrow, EXIT[:2], ring)
    return outside(image)


def gamers():
    """The PC's frame around the PS2's yellow stripes and paw prints."""
    image = board('pc_it1kubo')
    pixels = np.asarray(image).astype(int)
    r, g, b = pixels[..., 0], pixels[..., 1], pixels[..., 2]
    green = (g > r + 6) & (g > 60) | (pixels[..., :3].min(axis=2) > 200)
    green[:70, 100:384] = False  # the sign
    y, x = np.mgrid[:image.height, :image.width]
    green &= (x > 7) & (x < image.width - 8) & (y > 40) & (y < image.height - 8)
    near = (x - 435) ** 2 + (y - 75) ** 2 < 27 ** 2
    green &= ~near
    paper = picture('shop1').crop((356, 46, 410, 136)).resize((68, 120), Image.LANCZOS).convert('RGB')
    tiled = Image.new('RGB', image.size)
    for tx in range(0, image.width, paper.width):
        for ty in range(0, image.height, paper.height):
            tiled.paste(paper, (tx, ty))
    image.paste(tiled, (0, 0), Image.fromarray((green * 255).astype('uint8')))
    return image


def masked(name, mask, invert=True):
    """A PC picture with the picture that says where it is see-through: white is."""
    image = picture(name)
    alpha = picture(mask).convert('L')
    image.putalpha(alpha.point(lambda v: 255 - v) if invert else alpha)
    return image


def wider(image, *places):
    """Make room at each (x0, x1, width): the strip between x0 and x1 is repeated, turned round each time."""
    for x0, x1, width in sorted(places, reverse=True):
        strip = image.crop((x0, 0, x1, image.height))
        out = Image.new('RGBA', (image.width + width, image.height))
        out.paste(image.crop((0, 0, x1, image.height)), (0, 0))
        done = 0
        while done < width:
            strip = strip.transpose(Image.FLIP_LEFT_RIGHT)
            piece = strip.crop((0, 0, min(strip.width, width - done), image.height))
            out.paste(piece, (x1 + done, 0))
            done += piece.width
        out.paste(image.crop((x1, 0, image.width, image.height)), (x1 + width, 0))
        image = out
    return image


def whole_stage(album):
    """The album's frame without the black around it, as large as the stage. Its shape is narrower than the stage, so
    there is more of its metal between the pictures; beside the arc and in the bar it goes elsewhere."""
    frame = album.crop((61, 17, 738, 588))
    rows = np.arange(frame.height)
    # The metal that is added comes from a little higher or lower, or its grains would mirror those beside it.
    # Not at the edges above and below and at the two lines between the pictures.
    level = np.where((rows < 24) | (rows >= 496), 0, np.where(rows < 100, -9, np.where(rows < 234, 9, np.where((rows < 262) | ((rows >= 362) & (rows < 390)), 0, -9))))
    moved = Image.fromarray(np.asarray(frame)[rows + level])

    def grown(*places):
        out, fresh = np.asarray(wider(frame, *places)).copy(), np.asarray(wider(moved, *places))
        for i, (_, x1, width) in enumerate(places):
            x = x1 + sum(place[2] for place in places[:i])
            out[:, x:x + width] = fresh[:, x:x + width]
        return out

    top = grown((50, 100, 42), (576, 604, 42))
    middle = grown((12, 34, 17), (176, 194, 17), (329, 347, 16), (482, 494, 17), (636, 662, 17))
    bottom = np.asarray(wider(frame, (239, 439, 84)))
    grain = np.random.default_rng(1).random(top.shape[:2])
    pixels = np.where(((rows[:, None] - 107) / 24 > grain)[..., None], middle, top)  # going over from one to the other, grain by grain
    pixels[507:] = bottom[507:]
    return Image.fromarray(pixels).resize((800, 600), Image.LANCZOS)


def main():
    made = Set('clean_plates')
    show = lambda name, image, **more: made.picture(f'ui_{name}', image, **more)

    show('board_hand', board('pc_it1kubo'))
    animate = board('pc_it1gp', 12)
    blue = animate.getpixel((140, 52))
    fill(animate, (160, 45, 320, 62), blue)
    words = picture('shop4').crop((166, 34, 286, 48)).resize((146, 17), Image.LANCZOS)
    animate.paste(words, (167, 45))
    show('board_anim', animate)
    chemist = board('pc_it1matsu', 12)
    logo = ps2_logo(2, (208, 48))
    on_sign(chemist, logo.getpixel((3, 24)), logo, (138, 9))
    show('board_matk', chemist)
    show('board_sphi', board('pc_it1sv', 12))
    fair = board('pc_it1komi', 12)
    logo = ps2_logo(7, (208, 48))
    on_sign(fair, (0, 0, 0, 255), logo, (138, 9))
    show('board_event', fair)
    show('board_tsut', board('pc_it1shida', 12))
    show('board_dinr', board('pc_it1guest', 12))
    game = gamers()
    logo = ps2_logo(1, (208, 48))
    on_sign(game, logo.getpixel((3, 24)), logo, (138, 9))
    show('board_game', game)
    goods = board('pc_it1goods')
    fill(goods, (200, 38, 280, 60))
    show('board_goods', goods)

    schedule = picture('pc_scbase01')
    fill(schedule, (150, 4, 300, 26))
    for day in range(6):
        schedule = across(schedule, (30 + 70 * day, 84, 72 + 70 * day, 104), down=True)
    show('schedule', outside(schedule))
    button = picture('pc_cmd1sc1')
    ImageDraw.Draw(button).ellipse((5, 6, 73, 74), fill=(0, 0, 0, 255))
    show('schedule_button', button)

    album = picture('pc_albm01')
    fill(album, (300, 42, 490, 88))
    for x, width in ((562, 76), (647, 42)):  # the arrows and their words, under a piece of the next field
        album.paste(album.crop((420, 416, 420 + width, 504)), (x, 416))
    show('album', whole_stage(album))
    files = picture('pc_frmload1')
    fill(files, (22, 20, 160, 440))
    show('files', files)

    show('window', wider(picture('pc_frmmes1'), (150, 188, 55), (310, 380, 55)))
    battle = picture('pc_frmmes2')
    show('window_battle', wider(battle, (200, 240, 50)))
    show('face', masked('pc_frmface0', 'pc_frmfacem'))
    show('face_battle', masked('pc_frmface2', 'pc_frmfacem'))
    show('status', masked('pc_frmstats', 'pc_frmstatm'))
    show('card', masked('pc_scbase02', 'pc_scbasm02'))
    show('mark', masked('pc_frmslcc1', 'pc_frmslcm1'))

    quiz = picture('ds_quiz_title').crop((0, 0, 384, 222))  # below that is the small print
    sky, cross = (49, 180, 205, 255), (255, 139, 172, 255)
    fill(quiz, (5, 5, 184, 80), sky)
    fill(quiz, (71, 5, 121, 80), cross)
    fill(quiz, (5, 32, 184, 80), cross)
    show('quiz_title', quiz)

    logo = picture('title_0')
    pixels = np.asarray(logo)[..., :3].max(axis=2) > 40
    rows, columns = np.where(pixels.any(axis=1))[0], np.where(pixels.any(axis=0))[0]
    show('logo', logo.crop((int(columns[0]), int(rows[0]), int(columns[-1]) + 1, int(rows[-1]) + 1)))
    made.save()


if __name__ == '__main__':
    main()
