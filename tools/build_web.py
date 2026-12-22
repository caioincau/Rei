"""Copy the page, the engine and the game's data into dist/, next to the assets from build_assets.py.

index.html names pictures of the game as picture:NAME. Their files are called after their content, so the names are put in
here: src="picture:NAME" and url(picture:NAME) get the file. data-src="picture:NAME" also gets one attribute for each
language that has a picture of its own, such as data-src-en, and js/i18n.js picks.
"""
import json
import re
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


def with_pictures(html, manifest):
    def file(match):
        return manifest[match[1]]['src']

    def files(match):
        name = match[1]
        own = {asset[len(name) + 1:]: entry['src'] for asset, entry in manifest.items() if asset.startswith(f'{name}.')}
        return ' '.join([f'data-src="{manifest[name]["src"]}"', *(f'data-src-{language}="{src}"' for language, src in own.items())])

    return re.sub(r'picture:(\w+)(?=[")])', file, re.sub(r'data-src="picture:(\w+)"', files, html))


def main():
    assert (DIST / 'assets/manifest.json').exists(), 'run build_assets.py first'
    manifest = json.loads((DIST / 'assets/manifest.json').read_text())
    count = sync(ROOT / 'web', DIST, '*') + sync(ROOT / 'web/js', DIST / 'js', '*.js')
    count += sync(ROOT / 'data', DIST / 'data', '*.json') + sync(ROOT / 'data/lang', DIST / 'data/lang', '*.json')
    (DIST / 'index.html').write_text(with_pictures((ROOT / 'web/index.html').read_text(), manifest))
    print(f'{count} files copied to dist/')


if __name__ == '__main__':
    sys.exit(main())
