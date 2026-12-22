"""Read the DS quiz's sound archive (sound_data.sdat): Nintendo's standard SDAT layout."""
import struct


class Sdat:
    KINDS = 'sequence', 'effects', 'bank', 'waves', 'player', 'group', 'player2', 'stream'

    def __init__(self, data):
        assert data[:4] == b'SDAT'
        self.data = data
        names, _, info, _, files, _ = struct.unpack('<6I', data[16:40])
        self._names, self._info = names, info
        count = struct.unpack('<I', data[files + 8:files + 12])[0]
        self.files = [struct.unpack('<2I', data[files + 12 + 16 * i:files + 20 + 16 * i]) for i in range(count)]

    def _table(self, base, kind):
        at = base + struct.unpack('<I', self.data[base + 8 + 4 * kind:base + 12 + 4 * kind])[0]
        count = struct.unpack('<I', self.data[at:at + 4])[0]
        return struct.unpack(f'<{count}I', self.data[at + 4:at + 4 + 4 * count])

    def names(self, kind):
        found = []
        for at in self._table(self._names, self.KINDS.index(kind)):
            at += self._names
            found.append(self.data[at:self.data.index(b'\0', at)].decode() if at > self._names else None)
        return found

    def info(self, kind, size):
        """The raw info record of each entry (None where there is none); a file number comes first."""
        return [self.data[self._info + at:self._info + at + size] if at else None for at in self._table(self._info, self.KINDS.index(kind))]

    def file(self, number):
        at, size = self.files[number]
        return self.data[at:at + size]

    def streams(self):
        for name, info in zip(self.names('stream'), self.info('stream', 4), strict=False):
            if name and info:
                yield name, self.file(struct.unpack('<H', info[:2])[0])
