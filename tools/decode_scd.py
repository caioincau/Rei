"""Decode PS2 and DS .SCD script bytecode into instructions.

Argument layouts were read from the handlers in CScriptPlayer::CommandProcess
(SLPM_653.34, 0x1b6590):
  v = 16-bit value   a = 32-bit script address   s = length-prefixed string
  F = ten strings, one portrait per mood (OpenFaceEx)
"""
import struct
import sys
from collections import Counter

import ps2disc

LAYOUT = dict(item.split(':') for item in (
    '00: 01:ss 02:a 03:v 04:a 05:a 06: 07:vv 08:v 09: 0a:s 0b: 0c: 0d:s 0e:s 0f: 10: 11: 12:vvv 13:vvs '
    '14:vvF 15:v 16: 17:v 18:vv 19:vv 1a: 1b:vv 1c:v 1d:v 1e: 1f:vv 20: 21: 22:vv 23:vs 24:vs 25: 26: 27:v '
    '28: 29: 2a: 2b: 2c: 2d: 2e: 2f: 30: 31:v 32: 33: 34: 35:v 36: 37: 38: 39:v 3a: 3b:vv 3c: 3d:vsa 3e:vv '
    '3f: 40:va 41:v 42:v 43:v 44:v 45:svv 46: 47:vv 48:vv 49:vvvv 4a:vvvv 4b:vvva 4c:vvva 4d:v 4e:vvv 4f:vv '
    '50:vv 51:vva 52:vv 53:vv 54:vv 55:v 56:v 57:vv 58:vv 59:v 5a:vv 5b:vv 5c:vv 5d:vv 5e:v 5f:va 60:va '
    '61:vv 62:v 63: 64:vvvv 65: 66:vv 67:svv 68: 69:v 6a:vva 6b:vv 6c:vv 6d: 6e:vv 6f: 70:vvvvvvva '
    '71:vvvvvvv 72:v 73:vvsa 74:vs 75:v 76:v 77:v 78:v 79:vv 7a:v 7b:vv 7c:v 7d: 7e:v 7f: 80:v 81:vv 82:vv '
    '83:vv 84:vv 85:vv 86:v 87:vsvvvvv 88:vv 89:vvv 8a:vvvv 8b:vvvvvv 8c:vvvv 8d:v 8e:vs 8f: 90:v 91:s 92:v '
    '93:vv 94:v 95:v 96:v 97:v 98: 99:vvvvv 9a:vv').split())
LAYOUT = {int(op, 16): args for op, args in LAYOUT.items()}

# The DS has the same engine with its own numbering, read from its interpreter's switch (arm9, 0x203979c).
# Faces, pictures and other art are numbers there instead of names: see notes/ds_map.json.
LAYOUT_DS = dict(item.split(':') for item in (
    '00: 01:ss 02:a 03:v 04:a 05:a 06: 07:v 08:vvvvvvvvvv 09: 0a:s 0b: 0c: 0d:v 0e: 0f:v 10: 11:v 12: 13:vvv '
    '14:vv 15: 16:v 17:v 18: 19: 1a: 1b:v 1c:vv 1d:v 1e:v 1f: 20: 21:v 22: 23: 24: 25: 26: 27: 28: 29: 2a: 2b:v '
    '2c: 2d: 2e: 2f:v 30: 31: 32: 33:v 34: 35: 36:vsa 37:vv 38: 39:va 3a:v 3b:v 3c:v 3d:v 3e: 3f:vv 40:vv 41:vvvv '
    '42:vvvv 43:vvva 44:vvva 45:v 46:vvv 47:vv 48:vv 49:vva 4a:vv 4b:vv 4c:vv 4d:vv 4e:v 4f:v 50:vv 51:vv 52:v '
    '53:vv 54:vv 55:vv 56:vv 57:v 58:va 59:va 5a:vv 5b:v 5c: 5d:vvv 5e: 5f:vv 60:v 61:v 62:vva 63:vv 64:vv 65:vv '
    '66: 67: 68: 69:vvsa 6a:vs 6b:v 6c:v 6d:v 6e:v 6f:vv 70:v 71: 72: 73: 74:v 75: 76:v 77:vv 78:v 79:v 7a:v '
    '7b:vv 7c: 7d:vv 7e:v 7f:vv 80:vv 81:vv 82:vv 83:vv 84:v 85: 86:v 87: 88:v 89:vv 8a:v 8b: 8c:v 8d:v 8e: 8f:v '
    '90:v').split())
LAYOUT_DS = {int(op, 16): args for op, args in LAYOUT_DS.items()}


class DecodeError(Exception):
    pass


class Archive:
    """One .SCD file: named entry points into a single block of bytecode.

    Archive('AYA.SCD') is read from the PS2 disc; Archive('aya.scd', data) is a DS file.
    """

    def __init__(self, name, data=None):
        self.layout = LAYOUT_DS if data else LAYOUT
        data = data or ps2disc.read(name)
        if data[:4] != b'SCR\0':
            raise DecodeError(f'{name}: not a script archive')
        self.name = name
        count, header = struct.unpack('<II', data[4:12])
        self.code = data[header:]
        self.entries = {}
        for i in range(count):
            raw = data[16 + 16 * i:32 + 16 * i]
            self.entries[raw[:12].split(b'\0')[0].decode('ascii')] = struct.unpack('<I', raw[12:])[0]

    def extent(self, name):
        start = self.entries[name]
        later = [o for o in self.entries.values() if o > start]
        return start, min(later) if later else len(self.code)

    def decode(self, name):
        start, end = self.extent(name)
        pos, out = start, []
        while pos < end:
            if end - pos == 1 and self.code[pos] == 0:
                break
            at = pos
            op, pos = self._u16(pos)
            if op not in self.layout:
                raise DecodeError(f'{name}+{at - start:#x}: unknown opcode {op:#x}')
            args = []
            for kind in self.layout[op]:
                if kind == 'v':
                    value, pos = self._u16(pos)
                elif kind == 'a':
                    value, pos = struct.unpack_from('<I', self.code, pos)[0], pos + 4
                elif kind == 's':
                    value, pos = self._string(pos)
                else:
                    value = []
                    for _ in range(10):
                        face, pos = self._string(pos)
                        value.append(face)
                args.append(value)
            out.append((at, op, args))
        if pos > end:
            raise DecodeError(f'{name}: ran {pos - end} bytes past the end')
        return out

    def _u16(self, pos):
        return struct.unpack_from('<H', self.code, pos)[0], pos + 2

    def _string(self, pos):
        size, pos = self._u16(pos)
        raw = self.code[pos:pos + size]
        if not raw.endswith(b'\0'):
            raise DecodeError(f'string at {pos:#x} has no terminator')
        return raw.rstrip(b'\0').decode('cp932'), pos + size


def main():
    failed = 0
    import nds_images as nds
    archives = [Archive(name) for name in ('AYA.SCD', 'ASUKA.SCD', 'BATTLE.SCD', 'TITLE.SCD')]
    archives += [Archive(name, nds.read(name)) for name in ('aya.scd', 'asuka.scd', 'title.scd')]  # DS
    for arc in archives:
        name = arc.name
        starts, jumps, ok = set(), [], 0
        for script in arc.entries:
            try:
                code = arc.decode(script)
            except (DecodeError, struct.error, UnicodeDecodeError) as err:
                failed += 1
                if failed < 12:
                    print('  FAIL', name, err)
                continue
            ok += 1
            starts.update(at for at, _, _ in code)
            jumps += [(script, at, op, a) for at, op, args in code for k, a in zip(arc.layout[op], args) if k == 'a']
        bad = [j for j in jumps if j[3] not in starts]
        print(f'{name}: {ok}/{len(arc.entries)} scripts decoded, {len(jumps)} jumps, {len(bad)} land off an instruction')
        for script, at, op, a in bad[:4]:
            print(f'    {script} op {op:#x} at {at:#x} -> {a:#x}')
    return failed


if __name__ == '__main__':
    sys.exit(1 if main() else 0)
