"""Take painted words out of a picture and paint others in, for english_art.py.

  letters(...)         words as a picture of their own, large and tightly cut
  place(...)           put such a picture into a box or any four corners, so it follows the perspective
  ink(...)             where a colour is, as a mask: the old words
  across(...)          fill a mask from left and right
  mend(...)            fill a mask smoothly from what is around it
  weave(...)           fill a mask with matching pieces from near by, where there are lines or a pattern
Pictures are Pillow RGBA. Masks are boolean arrays. Needs Pillow and numpy (work/venv), and the fonts of macOS.
"""
import functools
import math

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

SYSTEM = '/System/Library/Fonts/'
MORE = SYSTEM + 'Supplemental/'
FACES = {  # name: (file, number in the file)
    'times': (MORE + 'Times New Roman Bold.ttf', 0),
    'times-plain': (MORE + 'Times New Roman.ttf', 0),
    'mincho': (SYSTEM + 'ヒラギノ明朝 ProN.ttc', 0),
    'mincho-bold': (SYSTEM + 'ヒラギノ明朝 ProN.ttc', 2),
    'gothic': (SYSTEM + 'ヒラギノ角ゴシック W6.ttc', 0),
    'gothic-heavy': (SYSTEM + 'ヒラギノ角ゴシック W8.ttc', 0),
    'round': (SYSTEM + 'ヒラギノ丸ゴ ProN W4.ttc', 0),
    'arial': (MORE + 'Arial Bold.ttf', 0),
    'arial-plain': (MORE + 'Arial.ttf', 0),
    'arial-black': (MORE + 'Arial Black.ttf', 0),
    'arial-round': (MORE + 'Arial Rounded Bold.ttf', 0),
    'narrow': (MORE + 'Arial Narrow Bold.ttf', 0),
    'narrow-plain': (MORE + 'Arial Narrow.ttf', 0),
    'impact': (MORE + 'Impact.ttf', 0),
    'din': (MORE + 'DIN Condensed Bold.ttf', 0),
    'marker': (SYSTEM + 'MarkerFelt.ttc', 1),
    'marker-thin': (SYSTEM + 'MarkerFelt.ttc', 0),
    'hand': (MORE + 'Bradley Hand Bold.ttf', 0),
    'chalk': (MORE + 'Chalkduster.ttf', 0),
    'chalkboard': (MORE + 'ChalkboardSE.ttc', 2),
    'brush': (MORE + 'Brush Script.ttf', 0),
    'sign': (MORE + 'SignPainter.ttc', 0),
    'noteworthy': (SYSTEM + 'Noteworthy.ttc', 1),
    'chancery': (MORE + 'Apple Chancery.ttf', 0),
    'comic': (MORE + 'Comic Sans MS Bold.ttf', 0),
    'copper': (MORE + 'Copperplate.ttc', 0),
    'fat': (MORE + 'Phosphate.ttc', 1),
    'herculanum': (MORE + 'Herculanum.ttf', 0),
    'mono': (SYSTEM + 'Monaco.ttf', 0),
}
FINE = 4  # placing works on a picture this many times larger, then brings it down


@functools.cache
def face(name, size):
    path, index = FACES[name]
    return ImageFont.truetype(path, size, index=index)


def letters(text, font='arial', fill='black', size=160, stroke=0, edge=None, space=0, align='center', line=1.2,
            slant=0, narrow=1):
    """Words on nothing, cut to their ink. All measures are parts of `size`: `stroke` makes the letters heavier, or is
    the width of an `edge` in another colour; `space` goes between letters, `slant` leans them, `narrow` presses them."""
    kind, lines, thick = face(font, size), text.split('\n'), round(stroke * size)
    pad = size
    gap = space * size

    def width(words):
        return kind.getlength(words) if not space else sum(kind.getlength(c) + gap for c in words) - gap

    widths = [width(words) for words in lines]
    sheet = Image.new('RGBA', (round(max(widths)) + 2 * pad, round(size * line * len(lines)) + 2 * pad))
    pen = ImageDraw.Draw(sheet)
    if edge is None and fill is not None:  # the ink's colour everywhere, so nothing dark shows at the rim
        sheet.paste(Image.new('RGBA', sheet.size, Image.new('RGBA', (1, 1), fill).getpixel((0, 0))[:3] + (0,)))
    for n, words in enumerate(lines):
        x = pad + (max(widths) - widths[n]) * {'left': 0, 'center': 0.5, 'right': 1}[align]
        y = pad + n * size * line
        for piece in ([words] if not space else words):
            pen.text((x, y), piece, font=kind, fill=fill, stroke_width=thick, stroke_fill=edge or fill)
            x += kind.getlength(piece) + gap
    if slant:
        lean = slant * sheet.height
        sheet = sheet.transform((sheet.width + round(abs(lean)), sheet.height), Image.AFFINE,
                                (1, slant, -max(lean, 0), 0, 1, 0), Image.BICUBIC)
    sheet = sheet.crop(sheet.getchannel('A').getbbox())
    return sheet.resize((max(1, round(sheet.width * narrow)), sheet.height), Image.LANCZOS) if narrow != 1 else sheet


def tint(art, top, bottom, *between):
    """The same letters with colours running from top to bottom."""
    stops = [np.array(Image.new('RGB', (1, 1), c).getpixel((0, 0)), float) for c in (top, *between, bottom)]
    at = np.linspace(0, len(stops) - 1, art.height)
    ramp = np.stack([np.interp(at, range(len(stops)), [s[c] for s in stops]) for c in range(3)], axis=1)
    pixels = np.asarray(art).copy()
    pixels[..., :3] = ramp.round()[:, None]
    return Image.fromarray(pixels)


def stack(*rows, gap=0.2, align='center', width=None):
    """Pictures of words above each other. With `width`, each is brought to that width first."""
    if width:
        rows = [r.resize((width, max(1, round(r.height * width / r.width))), Image.LANCZOS) for r in rows]
    space = round(gap * min(r.height for r in rows))
    whole = Image.new('RGBA', (max(r.width for r in rows), sum(r.height + space for r in rows) - space))
    y = 0
    for r in rows:
        whole.alpha_composite(r, (round((whole.width - r.width) * {'left': 0, 'center': 0.5, 'right': 1}[align]), y))
        y += r.height + space
    return whole


def box(x, y, w, h, angle=0, lean=0):
    """Four corners of a rectangle around the middle (x, y), turned clockwise by `angle` degrees."""
    c, s = math.cos(math.radians(angle)), math.sin(math.radians(angle))
    return [(x + c * u - s * v, y + s * u + c * v)
            for u, v in ((-w / 2 + lean * h / 2, -h / 2), (w / 2 + lean * h / 2, -h / 2), (w / 2 - lean * h / 2, h / 2), (-w / 2 - lean * h / 2, h / 2))]


def between(corners, left, top, right, bottom):
    """A part of a four-cornered plane, given in parts of its width and height."""
    m = plane([(0, 0), (1, 0), (1, 1), (0, 1)], corners)
    return [spot(m, x, y) for x, y in ((left, top), (right, top), (right, bottom), (left, bottom))]


def plane(source, target):
    """The nine numbers of the perspective that takes four points to four others."""
    rows, right = [], []
    for (x, y), (u, v) in zip(source, target):
        rows += [[x, y, 1, 0, 0, 0, -u * x, -u * y], [0, 0, 0, x, y, 1, -v * x, -v * y]]
        right += [u, v]
    return np.append(np.linalg.solve(np.array(rows, float), np.array(right, float)), 1).reshape(3, 3)


def spot(m, x, y):
    u, v, w = m @ (x, y, 1)
    return u / w, v / w


def fitted(art, corners, align='center', valign='middle'):
    """The corners of the largest place in `corners` with the shape of `art`."""
    a, b, c, d = map(np.array, corners)
    wide, high = (np.hypot(*(b - a)) + np.hypot(*(c - d))) / 2, (np.hypot(*(d - a)) + np.hypot(*(c - b))) / 2
    k = min(wide / art.width, high / art.height)
    w, h = art.width * k / wide, art.height * k / high
    x = {'left': 0, 'center': (1 - w) / 2, 'right': 1 - w}[align]
    y = {'top': 0, 'middle': (1 - h) / 2, 'bottom': 1 - h}[valign]
    return between(corners, x, y, x + w, y + h)


def layer(size, art, corners, blur=0):
    """`art` in its place on an empty picture of this size."""
    pad = 4 + math.ceil(3 * blur)
    xs, ys = [p[0] for p in corners], [p[1] for p in corners]
    x0, y0 = math.floor(min(xs)) - pad, math.floor(min(ys)) - pad
    w, h = math.ceil(max(xs)) + pad - x0, math.ceil(max(ys)) + pad - y0
    # Bring a picture much larger than its place down first, so no thin line is lost.
    scale = max(np.hypot(*np.subtract(corners[1], corners[0])) / art.width, np.hypot(*np.subtract(corners[3], corners[0])) / art.height) * FINE
    if scale < 0.6:
        art = art.convert('RGBa').resize((max(1, round(art.width * scale)), max(1, round(art.height * scale))), Image.LANCZOS)
    else:
        art = art.convert('RGBa')
    frame = Image.new('RGBa', (art.width + 4, art.height + 4))  # a clear rim keeps the edges smooth
    frame.paste(art, (2, 2))
    inner = [(2, 2), (2 + art.width, 2), (2 + art.width, 2 + art.height), (2, 2 + art.height)]
    back = plane([((x - x0) * FINE, (y - y0) * FINE) for x, y in corners], inner).ravel()
    big = frame.transform((w * FINE, h * FINE), Image.PERSPECTIVE, tuple(back[:8] / back[8]), Image.BICUBIC)
    part = big.resize((w, h), Image.BOX)
    if blur:
        part = part.filter(ImageFilter.GaussianBlur(blur))
    whole = Image.new('RGBa', size)
    whole.paste(part, (x0, y0))
    return whole.convert('RGBA')


def place(image, art, corners, fit=None, blur=0, alpha=1, glow=None, under=None, keep=None, multiply=False, valign='middle'):
    """Paint `art` onto the picture. `fit` (left, center, right) keeps its shape; otherwise it is stretched to the corners.
    `glow` is (colour, width, strength) around it; `under` a mask of what lies in front of the words;
    `keep` how much of the old light and shade shows through."""
    if fit:
        corners = fitted(art, corners, fit, valign)
    new = layer(image.size, art, corners, blur)
    if glow:
        colour, width, strength = glow
        halo = new.getchannel('A').filter(ImageFilter.GaussianBlur(width)).point(lambda v: min(255, round(v * strength)))
        base = Image.new('RGBA', image.size, colour)
        base.putalpha(halo)
        base.alpha_composite(new)
        new = base
    if alpha != 1:
        new.putalpha(new.getchannel('A').point(lambda v: round(v * alpha)))
    if under is not None:
        new.putalpha(ImageChops.multiply(new.getchannel('A'), Image.fromarray(np.where(under, 0, 255).astype('uint8')).filter(ImageFilter.GaussianBlur(0.6))))
    out, shape = image.convert('RGBA'), image.getchannel('A') if image.mode == 'RGBA' else None
    if multiply:
        dark = Image.new('RGBA', image.size, 'white')
        dark.alpha_composite(new)
        mixed = ImageChops.multiply(out.convert('RGB'), dark.convert('RGB')).convert('RGBA')
        if shape:
            mixed.putalpha(shape)
        return mixed
    out.alpha_composite(new)
    return out


# --- Taking words out ----------------------------------------------------------

def area(image, corners):
    """The inside of a shape, as a mask."""
    mask = Image.new('L', image.size)
    ImageDraw.Draw(mask).polygon([tuple(p) for p in corners], fill=255)
    return np.asarray(mask) > 0


def rect(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


def grow(mask, by):
    if by <= 0:
        return mask
    wide = Image.fromarray((mask * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(by / 1.6))
    return np.asarray(wide) > 24


def ink(image, corners, test, by=1.5):
    """Where `test` says there are words, inside the corners. `test` gets red, green and blue as arrays from 0 to 255."""
    r, g, b = np.moveaxis(np.asarray(image.convert('RGB')).astype(int), 2, 0)
    inside = area(image, corners)
    return grow(test(r, g, b) & inside, by) & grow(inside, by)


def below(image, part, reach=9):
    """A test for ink on paper that is not lit evenly: what is darker than `part` of the brightest near by."""
    grey = image.convert('L')
    paper = np.asarray(grey.filter(ImageFilter.MaxFilter(2 * reach + 1)).filter(ImageFilter.BoxBlur(reach)), dtype=float)
    return lambda r, g, b: np.asarray(grey) < part * paper


def near(colour, within):
    """A test for a colour."""
    want = Image.new('RGB', (1, 1), colour).getpixel((0, 0))
    return lambda r, g, b: np.maximum(np.maximum(abs(r - want[0]), abs(g - want[1])), abs(b - want[2])) < within


def frame_of(mask, pad):
    ys, xs = np.nonzero(mask)
    return max(0, ys.min() - pad), min(mask.shape[0], ys.max() + pad + 1), max(0, xs.min() - pad), min(mask.shape[1], xs.max() + pad + 1)


def mend(image, mask, grain=0, seed=1, steps=400):
    """Fill the mask so that it runs over smoothly from one rim to the other; `grain` adds a little noise."""
    if not mask.any():
        return image
    whole = np.asarray(image).astype(float).copy()
    y0, y1, x0, x1 = frame_of(mask, 24)
    part, hole = whole[y0:y1, x0:x1], mask[y0:y1, x0:x1]
    part[hole] = spread(part, ~hole)[hole]
    for _ in range(steps):  # thin strokes need fewer
        p = np.pad(part, ((1, 1), (1, 1), (0, 0)), 'edge')
        part[hole] = ((p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]) / 4)[hole]
    if grain:
        noise = np.random.default_rng(seed).normal(0, grain, hole.shape)
        part[..., :3][hole] += noise[hole][:, None]
    return Image.fromarray(whole.clip(0, 255).round().astype('uint8'))


def across(image, mask):
    """Fill the mask row by row from the nearest clean pixels left and right: for shades and lines that run across."""
    pixels = np.asarray(image).astype(float).copy()
    for y in np.nonzero(mask.any(axis=1))[0]:
        hole, known = np.nonzero(mask[y])[0], np.nonzero(~mask[y])[0]
        for c in range(pixels.shape[2]):
            pixels[y, hole, c] = np.interp(hole, known, pixels[y, known, c])
    return Image.fromarray(pixels.round().astype('uint8'))


def spread(part, known):
    """A first guess for the unknown: averages of ever larger blocks."""
    if known.all() or min(known.shape) <= 1:
        return np.where(known[..., None], part, part[known].mean(axis=0) if known.any() else 0)
    h, w = known.shape
    H, W = (h + 1) // 2 * 2, (w + 1) // 2 * 2
    weight = np.pad(known.astype(float), ((0, H - h), (0, W - w)))
    colour = np.pad(part * known[..., None], ((0, H - h), (0, W - w), (0, 0)))
    count = weight.reshape(H // 2, 2, W // 2, 2).sum(axis=(1, 3))
    total = colour.reshape(H // 2, 2, W // 2, 2, -1).sum(axis=(1, 3))
    small = spread(total / np.maximum(count, 1)[..., None], count > 0)
    large = small.repeat(2, axis=0).repeat(2, axis=1)[:h, :w]
    return np.where(known[..., None], part, large)


def weave(image, mask, reach=48, patch=4, avoid=None):
    """Fill the mask from its rim inwards with the best matching pieces from `reach` pixels around. Pieces never come
    from the mask or from `avoid`."""
    if not mask.any():
        return image
    whole = np.asarray(image).astype(np.float32).copy()
    y0, y1, x0, x1 = frame_of(mask, reach + patch)
    part, hole = whole[y0:y1, x0:x1], mask[y0:y1, x0:x1].copy()
    size, n = 2 * patch + 1, patch
    bad = hole | (avoid[y0:y1, x0:x1] if avoid is not None else False)
    clean = np.lib.stride_tricks.sliding_window_view(~bad, (size, size)).all(axis=(2, 3))  # by the piece's corner
    source = part.copy()
    views = np.lib.stride_tricks.sliding_window_view(source, (size, size), axis=(0, 1))  # y, x, channel, py, px
    h, w = hole.shape
    while hole.any():
        solid = np.asarray(Image.fromarray(((~hole) * 255).astype('uint8')).filter(ImageFilter.BoxBlur(n)), dtype=float)
        rim = hole & (np.asarray(Image.fromarray((hole * 255).astype('uint8')).filter(ImageFilter.MinFilter(3))) == 0)
        grey = part[..., :3].mean(axis=2)
        edge = np.hypot(*np.gradient(np.where(hole, np.nan, grey)))
        edge = np.nan_to_num(edge)
        edge = np.asarray(Image.fromarray(np.clip(edge * 4, 0, 255).astype('uint8')).filter(ImageFilter.MaxFilter(5)), dtype=float)
        order = np.where(rim, solid + 0.6 * edge, -1)
        cy, cx = np.unravel_index(order.argmax(), order.shape)
        cy0, cx0 = min(max(cy, n), h - n - 1), min(max(cx, n), w - n - 1)
        here = part[cy0 - n:cy0 + n + 1, cx0 - n:cx0 + n + 1]
        open_ = hole[cy0 - n:cy0 + n + 1, cx0 - n:cx0 + n + 1]
        ya, yb = max(0, cy0 - n - reach), min(clean.shape[0], cy0 - n + reach + 1)
        xa, xb = max(0, cx0 - n - reach), min(clean.shape[1], cx0 - n + reach + 1)
        ok = clean[ya:yb, xa:xb]
        if not ok.any():
            break
        have = ~open_
        pieces = views[ya:yb, xa:xb][ok][:, :3][..., have]
        cost = ((pieces - here[..., :3][have].T) ** 2).mean(axis=(1, 2))
        ys, xs = np.nonzero(ok)
        cost = cost + 0.02 * np.hypot(ys + ya - cy0 + n, xs + xa - cx0 + n)
        best = cost.argmin()
        by, bx = ys[best] + ya, xs[best] + xa
        here[open_] = source[by:by + size, bx:bx + size][open_]
        hole[cy0 - n:cy0 + n + 1, cx0 - n:cx0 + n + 1] = False
    out = Image.fromarray(whole.clip(0, 255).round().astype('uint8'))
    return mend(out, mask & np.pad(hole, ((y0, mask.shape[0] - y1), (x0, mask.shape[1] - x1)))) if hole.any() else out


def soften(image, mask, by=0.8):
    """Smooth the filled part a little, to hide the seams between pieces."""
    smooth = image.filter(ImageFilter.GaussianBlur(by))
    return Image.composite(smooth, image, Image.fromarray((mask * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(1)))


def framed(image, x0, y0, x1, y1, colour, width, radius):
    """A frame with round corners."""
    big = Image.new('L', (image.width * FINE, image.height * FINE))
    ImageDraw.Draw(big).rounded_rectangle([v * FINE for v in (x0, y0, x1, y1)], radius * FINE, outline=255, width=max(1, round(width * FINE)))
    line = Image.new('RGBA', image.size, colour)
    line.putalpha(big.resize(image.size, Image.BOX))
    return line


def paint(image, corners, colour, blur=0):
    """Cover a shape with one colour."""
    big = Image.new('L', (image.width * FINE, image.height * FINE))
    ImageDraw.Draw(big).polygon([(x * FINE, y * FINE) for x, y in corners], fill=255)
    mask = big.resize(image.size, Image.BOX)
    if blur:
        mask = mask.filter(ImageFilter.GaussianBlur(blur))
    out = image.copy()
    out.paste(Image.new(image.mode, image.size, colour), (0, 0), mask)
    return out


def rule(image, start, end, colour, width=1):
    """A straight line, to mend one that ran under the old words."""
    a, b = np.array(start, float), np.array(end, float)
    side = np.array([a[1] - b[1], b[0] - a[0]]) / np.hypot(*(b - a)) * width / 2
    return paint(image, [tuple(a + side), tuple(b + side), tuple(b - side), tuple(a - side)], colour)
