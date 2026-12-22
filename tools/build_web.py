"""Copy the page, the engine and the game's data into dist/, next to the assets from build_assets.py."""
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / 'dist'


def sync(source, target, pattern):
    """Make the files in `target` the same as in `source`, and remove the ones that are gone."""
    target.mkdir(parents=True, exist_ok=True)
    files = {path.name for path in source.glob(pattern) if path.is_file() and path.name != '.DS_Store'}
    for old in target.glob(pattern):
        if old.is_file() and old.name not in files:
            old.unlink()
    for name in files:
        shutil.copy2(source / name, target / name)
    return len(files)


def main():
    assert (DIST / 'assets/manifest.json').exists(), 'run build_assets.py first'
    count = sync(ROOT / 'web', DIST, '*') + sync(ROOT / 'web/js', DIST / 'js', '*.js')
    count += sync(ROOT / 'data', DIST / 'data', '*.json') + sync(ROOT / 'data/lang', DIST / 'data/lang', '*.json')
    print(f'{count} files copied to dist/')


if __name__ == '__main__':
    sys.exit(main())
