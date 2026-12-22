"""Read files straight out of the PS2 disc image and the script archives inside it."""
import struct
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ISO = ROOT / 'work/ps2/game.iso'
DATA_BIN_LBA = 1946          # DATA.BIN on the ISO
CVM_FILE_BASE = DATA_BIN_LBA + 3  # sectors in ps2_cvm_files.txt count from here
ELF_LBA, ELF_SIZE = 797, 2351764


def file_table():
    table = {}
    for line in (ROOT / 'notes/ps2_cvm_files.txt').read_text().splitlines():
        name, sector, size = line.split('\t')
        table[name.upper()] = (int(sector), int(size))
    return table


FILES = file_table()


def read(name):
    sector, size = FILES[name.upper()]
    with ISO.open('rb') as f:
        f.seek((CVM_FILE_BASE + sector) * 2048)
        return f.read(size)


def elf():
    with ISO.open('rb') as f:
        f.seek(ELF_LBA * 2048)
        return f.read(ELF_SIZE)


class Afs:
    """An AFS sound archive; entries are read on demand."""

    def __init__(self, name):
        self.base = (CVM_FILE_BASE + FILES[name][0]) * 2048
        with ISO.open('rb') as f:
            f.seek(self.base)
            magic, count = struct.unpack('<4sI', f.read(8))
            assert magic == b'AFS\0', magic
            self.entries = [struct.unpack('<II', f.read(8)) for _ in range(count)]

    def __len__(self):
        return len(self.entries)

    def read(self, i):
        offset, size = self.entries[i]
        with ISO.open('rb') as f:
            f.seek(self.base + offset)
            return f.read(size)
