"""Decode PS2 TIM2 textures (.TEX) and .ACS sprite containers to RGBA."""
import struct


class Image:
    def __init__(self, width, height, rgba=None):
        self.width, self.height = width, height
        self.rgba = bytearray(rgba) if rgba is not None else bytearray(width * height * 4)

    def paste(self, src, x, y):
        for row in range(min(src.height, self.height - y)):
            n = min(src.width, self.width - x) * 4
            a, b = row * src.width * 4, ((y + row) * self.width + x) * 4
            self.rgba[b:b + n] = src.rgba[a:a + n]


_ALPHA = bytes(min(255, a * 2) for a in range(256))  # the PS2 stores opaque as 0x80


def _palette(raw, count):
    colours = [raw[i * 4:i * 4 + 3] + _ALPHA[raw[i * 4 + 3]:raw[i * 4 + 3] + 1] for i in range(count)]
    if count == 256:  # CSM1 order: the middle two groups of eight in every 32 are swapped
        for b in range(0, 256, 32):
            colours[b + 8:b + 16], colours[b + 16:b + 24] = colours[b + 16:b + 24], colours[b + 8:b + 16]
    return colours


def tim2_pictures(data):
    """Return (sheet size or None, [Image]) for one TIM2 file."""
    assert data[:4] == b'TIM2', data[:4]
    version, aligned, count, sheet_w, sheet_h = struct.unpack('<BBHHH', data[4:12])
    pos, pictures = 128 if aligned else 16, []
    for _ in range(count):
        total, clut, size, header, colours, _f, _m, _ct, kind, w, h = struct.unpack('<IIIHHBBBBHH', data[pos:pos + 24])
        pixels = data[pos + header:pos + header + size]
        table = data[pos + header + size:pos + header + size + clut]
        if kind == 3:
            out = bytearray(pixels[:w * h * 4])
            out[3::4] = out[3::4].translate(_ALPHA)
        elif kind == 2:
            out = b''.join(pixels[i:i + 3] + b'\xff' for i in range(0, w * h * 3, 3))
        elif kind == 5:
            pal = _palette(table, 256)
            out = b''.join(pal[p] for p in pixels[:w * h])
        elif kind == 4:
            pal = _palette(table, 16)
            out = b''.join(pal[p & 15] + pal[p >> 4] for p in pixels[:w * h // 2])
        else:
            raise ValueError(f'TIM2 image type {kind}')
        pictures.append(Image(w, h, out))
        pos += total
    return ((sheet_w, sheet_h) if sheet_w else None), pictures


def tex(data):
    """A TIM2 file as one image; big pictures are stored as tiles up to 256 pixels."""
    sheet, pictures = tim2_pictures(data)
    if len(pictures) == 1:
        return pictures[0]
    if not sheet:  # size left blank: only a full 256-pixel tile has more below it, ending with a shorter one
        first = pictures[0].height
        last = next(i for i, p in enumerate(pictures) if p.height < first) if first == 256 else 0
        column = pictures[:last + 1]
        sheet = sum(p.width for p in pictures[::len(column)]), sum(p.height for p in column)
    out, x, y = Image(*sheet), 0, 0
    for p in pictures:  # tiles run down each column, then across
        out.paste(p, x, y)
        y += p.height
        if y >= sheet[1]:
            x, y = x + p.width, 0
    return out


def acs_members(data):
    """{extension: bytes} for the files packed in an .ACS container."""
    assert data[:4] == b'ACSF', data[:4]
    count = struct.unpack('<I', data[8:12])[0]
    members = []
    for i in range(count):
        entry = data[32 + 28 * i:60 + 28 * i]
        name = entry[4:20].split(b'\0')[0].decode('ascii', 'replace')
        offset, size = struct.unpack('<II', entry[20:28])
        members.append((entry[:4][::-1].rstrip(b'\0').decode('ascii', 'replace'), name, data[offset:offset + size]))
    return members


def frames(frm, tiles):
    """Compose the frames of an .FRM table from its texture tiles.

    Each frame is a list of textured quads placed around an origin. Returns
    [(Image, x, y)], where x, y is the image's top-left corner relative to it.
    """
    assert frm[:4] == b'FRM\0', frm[:4]
    count, out = struct.unpack('<I', frm[16:20])[0], []
    for i in range(count):
        quads, offset = struct.unpack('<II', frm[20 + 8 * i:28 + 8 * i])
        parts = []
        for q in range(quads):
            quad = frm[offset + 144 * q:offset + 144 * (q + 1)]
            corners, uv = struct.unpack('<16h', quad[36:68]), struct.unpack('<8f', quad[72:104])
            tile = tiles[struct.unpack('<I', quad[132:136])[0]]
            u0, v0, u1, v1 = (int(c * 256) for c in (uv[0], uv[1], uv[6], uv[7]))  # always relative to 256 pixels
            parts.append((tile, corners[0], corners[1], corners[12] - corners[0], corners[13] - corners[1], u0, v0, u1 - u0, v1 - v0))
        if not parts:
            out.append((Image(1, 1), 0, 0))
            continue
        left, top = min(p[1] for p in parts), min(p[2] for p in parts)
        image = Image(max(p[1] + p[3] for p in parts) - left, max(p[2] + p[4] for p in parts) - top)
        for tile, x, y, w, h, u, v, uw, vh in parts:
            for row in range(h):
                sy = min(v + row * vh // h, tile.height - 1)
                for col in range(w):
                    s = (sy * tile.width + min(u + col * uw // w, tile.width - 1)) * 4
                    if tile.rgba[s + 3]:
                        d = ((y - top + row) * image.width + x - left + col) * 4
                        image.rgba[d:d + 4] = tile.rgba[s:s + 4]
        out.append((image, left, top))
    return out


def sequences(anm):
    """[[(ticks, frame), ...], ...] from an .ANM table; ticks of 0xf200 mean "loop"."""
    assert anm[:4] == b'ANM\0', anm[:4]
    count, out = struct.unpack('<I', anm[12:16])[0], []
    for i in range(count):
        steps, offset = struct.unpack('<II', anm[16 + 8 * i:24 + 8 * i])
        out.append([struct.unpack('<HH', anm[offset + 4 * s:offset + 4 * s + 4]) for s in range(steps)])
    return out


def acs(data):
    """(frames, sequences) of an .ACS sprite; a bare texture is one centred frame."""
    parts = {tag: body for tag, _name, body in acs_members(data)}
    if 'FRM' not in parts:
        sheet = tex(parts['TEX'])
        return [(sheet, -(sheet.width // 2), -(sheet.height // 2))], []
    return frames(parts['FRM'], tim2_pictures(parts['TEX'])[1]), sequences(parts['ANM']) if 'ANM' in parts else []
