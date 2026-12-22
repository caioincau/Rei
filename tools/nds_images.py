"""Read the DS version's image archives (cg_*.bin and friends).

An archive is a count, then (offset, size) pairs. If the count's top bit is set,
every entry is two pictures: one for the top screen and one for the bottom.
Palettes are BGR555, and index 0 is transparent.

Type 2 (sprites): type, pixel words, palette words; LZ10 pixels; palette.
  8x8 tiles grouped into 64x64 blocks. Each archive's colours start at its own index.
Type 3 (screens): type, pixel words, map words, palette words; LZ10 tiles; LZ10 map; palette.
  The map is 32 tiles wide. Each entry is a tile number plus flip and palette bits.
"""
import re
import struct
from pathlib import Path

from images import Image

ROOT = Path(__file__).resolve().parent.parent
ROM = ROOT / 'work/nds/game.nds'
PALETTE_BASE = {'cg_btspr.bin': 96, 'cg_cutin.bin': 96, 'cg_cutin_bt.bin': 96, 'cg_face.bin': 160, 'cg_item.bin': 64, 'cg_angel.bin': 0}


def _files():
    table = {}
    for line in (ROOT / 'notes/nds_files.txt').read_text().splitlines():
        m = re.match(r'(\S+)\t(\d+)\t0x([0-9a-f]+)\t(\d+)', line)
        if m:
            table[m[1]] = (int(m[3], 16), int(m[4]))
    return table


FILES = _files()


def read(name):
    offset, size = FILES[name]
    with ROM.open('rb') as f:
        f.seek(offset)
        return f.read(size)


def lz10(data):
    size, out, i = int.from_bytes(data[1:4], 'little'), bytearray(), 4
    assert data[0] == 0x10, 'not LZ10'
    while len(out) < size:
        flags = data[i]
        i += 1
        for bit in range(8):
            if len(out) >= size:
                break
            if flags & (0x80 >> bit):
                v = data[i] << 8 | data[i + 1]
                i += 2
                start = len(out) - (v & 0xfff) - 1
                for k in range((v >> 12) + 3):
                    out.append(out[start + k])
            else:
                out.append(data[i])
                i += 1
    return bytes(out[:size])


def entries(archive):
    """The archive's items; two-screen items are (top, bottom) pairs."""
    count = struct.unpack('<I', archive[:4])[0]
    paired, count = count >> 31, count & 0x7fffffff
    table = struct.unpack(f'<{2 * count << paired}I', archive[4:4 + (8 * count << paired)])
    items = [archive[o:o + n] for o, n in zip(table[::2], table[1::2])]
    return list(zip(items[::2], items[1::2])) if paired else items


def _palette(raw):
    return [bytes(((c & 31) * 255 // 31, (c >> 5 & 31) * 255 // 31, (c >> 10 & 31) * 255 // 31, 255))
            for c in struct.unpack(f'<{len(raw) // 2}H', raw[:len(raw) // 2 * 2])]


def decode(entry, base):
    """Return the image as stored: battle art is kept turned by 90 degrees."""
    kind, words, _tiles = struct.unpack('<III', entry[:12])
    assert kind == 2, f'image type {kind}'
    pixels, palette = lz10(entry[12:12 + 4 * words]), _palette(entry[12 + 4 * words:])
    blocks = len(pixels) // 4096
    image = Image(64 * blocks, 64)
    for k in range(blocks * 64):
        x0, y0 = k // 64 * 64 + k % 8 * 8, k % 64 // 8 * 8
        for y in range(8):
            row = pixels[k * 64 + y * 8:k * 64 + y * 8 + 8]
            at = ((y0 + y) * image.width + x0) * 4
            image.rgba[at:at + 32] = b''.join(palette[p - base] if p else bytes(4) for p in row)
    return image


def screen(entry):
    """Decode a type 3 image. Unused parts of the 256-pixel-wide screen stay transparent."""
    kind, pixel_words, map_words, palette_words = struct.unpack('<4I', entry[:16])
    assert kind == 3, f'image type {kind}'
    a, b = 16 + 4 * pixel_words, 16 + 4 * (pixel_words + map_words)
    pixels, raw, palette = lz10(entry[16:a]), lz10(entry[a:b]), _palette(entry[b:b + 4 * palette_words])
    cells = struct.unpack(f'<{len(raw) // 2}H', raw)
    if (max(c & 1023 for c in cells) + 1) * 64 > len(pixels) + 63:  # 16-colour tiles, two pixels a byte
        pixels = bytes(v for byte in pixels for v in (byte & 15, byte >> 4))
        base = 0
    else:
        # Colours are loaded at a multiple of 32, just below the lowest one used.
        base = min((p for p in pixels if p), default=0) // 32 * 32
    if base + len(palette) <= max(pixels):
        raise ValueError(f'palette of {len(palette)} at {base} does not reach colour {max(pixels)}')
    image = Image(256, len(cells) // 32 * 8)
    for k, cell in enumerate(cells):
        tile = pixels[(cell & 1023) * 64:(cell & 1023) * 64 + 64]
        x0, y0 = k % 32 * 8, k // 32 * 8
        for y in range(8):
            row = tile[y * 8:y * 8 + 8]
            if cell & 1024:
                row = row[::-1]
            at = ((y0 + (7 - y if cell & 2048 else y)) * 256 + x0) * 4
            image.rgba[at:at + 32] = b''.join(palette[p - base] if p else bytes(4) for p in row)
    return image


def upright(image):
    """Turn a picture stored sideways the right way up (a quarter turn anticlockwise)."""
    out = Image(image.height, image.width)
    for x in range(image.width):  # each stored column, from the right, becomes a row
        at = (image.width - 1 - x) * out.width * 4
        column = bytearray(out.width * 4)
        for c in range(4):
            column[c::4] = image.rgba[x * 4 + c::image.width * 4]
        out.rgba[at:at + len(column)] = column
    return out


def spread(pair):
    """A two-screen picture: the DS is held like a book, top screen on the left."""
    left, right = upright(screen(pair[0])), upright(screen(pair[1]))
    out = Image(left.width + right.width, left.height)
    out.paste(left, 0, 0)
    out.paste(right, left.width, 0)
    return out


def body(entry):
    """Full-length standing art, stored with the legs before the head: 256x512."""
    halves, out = upright(screen(entry)), Image(256, 512)
    for y in range(256):
        row = halves.rgba[y * 2048:(y + 1) * 2048]
        out.rgba[y * 1024:(y + 1) * 1024], out.rgba[(y + 256) * 1024:(y + 257) * 1024] = row[1024:], row[:1024]
    return out
