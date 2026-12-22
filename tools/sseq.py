"""Play the DS quiz's tunes and effects (Nintendo SSEQ note sequences with SBNK/SWAR instruments).

Only what these files use: notes, rests, calls, one endless loop per track, program, volume, pan,
expression, tempo and pitch bend, with sampled instruments. Levels follow the DS sound driver:
every 0-127 volume is squared, and envelopes move in tenths of a decibel 192 times a second.
"""
import struct

import numpy as np

RATE = 44100
UPDATES = 33513982 / (64 * 2728)  # envelope steps a second; a tick is 240 / tempo of them
SILENCE = -723 * 128
ATTACK = [0, 1, 5, 14, 26, 38, 51, 63, 73, 84, 92, 100, 109, 118, 127, 137, 143, 153]  # for 127 down to 110
STEPS = [7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130,
         143, 157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963, 1060, 1166, 1282,
         1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630,
         9493, 10442, 11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767]


def _u32(data, at):
    return struct.unpack('<I', data[at:at + 4])[0]


class Waves:
    """A SWAR archive: waves as (samples, rate, loop start or None)."""

    def __init__(self, data):
        self.data, self.at = data, struct.unpack(f'<{_u32(data, 0x38)}I', data[0x3c:0x3c + 4 * _u32(data, 0x38)])
        self.ready = {}

    def __getitem__(self, i):
        if i not in self.ready:
            at = self.at[i]
            kind, loops, rate, _, start, words = struct.unpack('<BBHHHI', self.data[at:at + 12])
            body = self.data[at + 12:at + 12 + 4 * (start + words)]
            if kind == 2:
                samples, start = self._adpcm(body), (start - 1) * 8
            else:
                samples, start = np.frombuffer(body, '<i2' if kind else 'i1') * (1. if kind else 256.), start * (2 if kind else 4)
            self.ready[i] = samples, rate, start if loops else None
        return self.ready[i]

    @staticmethod
    def _adpcm(body):
        value, index = struct.unpack('<hB', body[:3])
        out = []
        for byte in body[4:]:
            for code in (byte & 15, byte >> 4):
                step = STEPS[index]
                change = step >> 3
                change += step * (code & 1) >> 2
                change += step * (code >> 1 & 1) >> 1
                change += step * (code >> 2 & 1)
                value = max(-32767, value - change) if code & 8 else min(32767, value + change)
                index = min(88, max(0, index + (-1, -1, -1, -1, 2, 4, 6, 8)[code & 7]))
                out.append(value)
        return np.array(out, float)


class Bank:
    """A SBNK: which wave, root key and envelope a program uses for a key."""

    def __init__(self, data):
        self.data = data

    def find(self, program, key):
        kind, at = struct.unpack('<BH', self.data[0x3c + 4 * program:0x3f + 4 * program])
        if kind == 16:  # one record for every key of a range
            low, high = self.data[at:at + 2]
            if not low <= key <= high:
                return None
            at += 2 + 12 * (key - low)
        elif kind == 17:  # split at up to eight keys
            at += 8 + 12 * next(i for i, top in enumerate(self.data[at:at + 8]) if key <= top)
        if kind >= 16:
            kind, at = self.data[at], at + 2
        if kind == 0:
            return None
        assert kind == 1, f'instrument type {kind}'
        return struct.unpack('<2H6B', self.data[at:at + 10])


def _fall(rate):
    return 0xffff if rate == 127 else 0x3c00 if rate == 126 else rate * 2 + 1 if rate < 50 else 0x1e00 // (126 - rate)


def envelope(attack, decay, sustain, release, held):
    """Loudness (0-1) at each update of a note held for that many updates."""
    rise = 255 - attack if attack < 110 else ATTACK[127 - attack]
    floor = 20 * np.log10(max(sustain, 1) / 127) * 20 * 128 if sustain else SILENCE
    level, out = SILENCE, []
    rising = True
    for _ in range(held):
        if rising:
            level = int(level * rise / 256)
            rising = level != 0
        else:
            level = max(level - _fall(decay), floor)
        out.append(level)
    while level > SILENCE:
        level -= _fall(release)
        out.append(level)
    return 10 ** (np.array(out) / 128 / 200) * (np.array(out) > SILENCE)


def _amount(data, p):
    value = 0
    while True:
        value = value << 7 | data[p] & 127
        p += 1
        if data[p - 1] < 128:
            return value, p


def notes(code, start, passes):
    """([time, length, key, velocity, program, volume, pan, bend]... in seconds, loop or None)"""
    tracks, played, loops, tempo = [(start, 0)], [], [], 120
    while tracks:
        p, now = tracks.pop(0)
        program, volume, expression, pan, bend, reach, wait, back = 0, 127, 127, 64, 0, 2, True, []
        seen, left = {}, passes
        while True:
            seen.setdefault(p, now)
            op, here = code[p], p
            p += 1
            if op < 128:
                length, end = _amount(code, p + 1)
                played.append([now, length, op, code[p], program, volume / 127 * expression / 127, pan, bend / 128 * reach])
                p, now = end, now + (length if wait else 0)
            elif op == 0x80:
                length, p = _amount(code, p)
                now += length
            elif op == 0x81:
                program, p = _amount(code, p)
            elif op == 0x93:
                tracks.append((int.from_bytes(code[p + 1:p + 4], 'little'), now))
                p += 4
            elif op == 0x94:
                target = int.from_bytes(code[p:p + 3], 'little')
                loops.append((seen[target], now))
                left -= 1
                if not left:
                    break
                # Later passes run on in time; positions inside the loop are met again.
                p, seen = target, {k: v for k, v in seen.items() if k < target}
            elif op == 0x95:
                back.append(p + 3)
                p = int.from_bytes(code[p:p + 3], 'little')
            elif op == 0xfd:
                p = back.pop()
            elif op == 0xfe:
                p += 2
            elif op == 0xe1:
                tempo = struct.unpack('<H', code[p:p + 2])[0]
                p += 2
            elif op == 0xff:
                break
            else:
                value = code[p]
                p += 1
                if op == 0xc0:
                    pan = value
                elif op == 0xc1:
                    volume = value
                elif op == 0xc4:
                    bend = value - 256 if value > 127 else value
                elif op == 0xc5:
                    reach = value
                elif op == 0xc7:
                    wait = bool(value)
                elif op == 0xd5:
                    expression = value
                else:
                    raise ValueError(f'command {op:x} at {here}')
    tick = 240 / tempo / UPDATES
    lengths = {end - begin for begin, end in loops}
    assert len(lengths) <= 1 or max(lengths) % min(lengths) == 0, f'the tracks loop apart: {loops}'
    loop = max(loops, key=lambda span: (span[1] - span[0], span[1])) if loops else None
    return [[n[0] * tick, n[1] * tick, *n[2:]] for n in played], loop and [at * tick for at in loop]


def render(code, start, bank, waves, volume, passes=2):
    """(16-bit stereo at RATE, loop in seconds or None). A loop is played twice and marked on the second pass."""
    played, loop = notes(code, start, passes)
    end = max(n[0] + n[1] for n in played) + 3
    out = np.zeros((int(end * RATE) + 1, 2))
    for at, length, key, velocity, program, level, pan, bend in played:
        found = bank.find(program, key)
        if not found:
            continue
        wave, _, root, attack, decay, sustain, release, place = found
        samples, rate, again = waves[wave]
        shape = envelope(attack, decay, sustain, release, max(1, round(length * UPDATES)))
        count = min(int(len(shape) / UPDATES * RATE), len(out) - int(at * RATE))
        position = np.arange(count) * (rate / RATE * 2 ** ((key - root + bend) / 12))
        if again is None:
            position = position[position < len(samples) - 1]
        else:
            samples = np.append(samples, samples[again])
            position = np.where(position < len(samples) - 1, position, again + (position - again) % (len(samples) - 1 - again))
        whole = position.astype(int)
        sound = samples[whole] * (1 - position % 1) + samples[np.minimum(whole + 1, len(samples) - 1)] * (position % 1)
        sound *= np.interp(np.arange(len(sound)) / RATE * UPDATES, np.arange(len(shape)), shape)
        sound *= (velocity / 127 * level * volume / 127) ** 2
        side = min(127, max(0, pan + place - 64)) / 127
        first = int(at * RATE)
        out[first:first + len(sound)] += np.stack([sound * (1 - side), sound * side], 1)
    if loop:
        out = out[:int((loop[1] + .5) * RATE)]
    else:
        loud = np.flatnonzero(np.abs(out).max(1) > 8)
        out = out[:loud[-1] + 1]
    return out, loop
