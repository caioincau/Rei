"""Check dist/ as it would be handed to a web host: check_dist.py

Every file must be small enough, asked for by something and named after its content; every file asked for must be
there; and nothing of this computer or its owner may be inside. The files' own content is check_assets.py's work.
"""
import hashlib
import json
import re
import socket
import sys
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / 'dist'
MOST_FILES, MANY_FILES = 20_000, 18_000
MOST_BYTES, MANY_BYTES = 25 * 2**20, 18 * 2**20
PRIVATE = [b'/Users/', b'/home/', b'\\Users\\', socket.gethostname().encode()]  # folders and the name of this computer
PAGE = {'index.html', '_headers', '404.html'}  # without a 404.html every lost file is answered with the start page

problems, notes = [], []


def main():
    files = {str(path.relative_to(DIST)): path for path in DIST.rglob('*') if path.is_file()}
    manifest = json.loads(files['assets/manifest.json'].read_text())
    sizes = {name: path.stat().st_size for name, path in files.items()}

    if len(files) >= MOST_FILES:
        problems.append(f'{len(files)} files, {MOST_FILES} is the limit')
    elif len(files) >= MANY_FILES:
        notes.append(f'{len(files)} files, close to the limit')
    for name, size in sizes.items():
        if size >= MOST_BYTES:
            problems.append(f'{name} has {size / 2**20:.1f} MiB')
        elif size >= MANY_BYTES:
            notes.append(f'{name} has {size / 2**20:.1f} MiB')
        elif size == 0:
            problems.append(f'{name} is empty')

    # Pictures, sounds and movies: what the list names is there, and nothing else is.
    named = {entry['src'] for entry in manifest.values()}
    problems.extend(f'{src} is in the list but not there' for src in sorted(named - files.keys()))
    extra = [name for name in files if name.startswith('assets/') and name not in named and name != 'assets/manifest.json']
    problems.extend(f'{name} is not in the list' for name in extra)

    # The page and its modules: every address in them leads somewhere, and every file is reached.
    asked = set(PAGE)
    html = files['index.html'].read_text()
    asked |= {address for pair in re.findall(r'(?:src|src-\w+|href)="([^"#:]+)"|url\(([^)]+)\)', html) for address in pair if address}
    for name in [name for name in files if name.startswith('js/')]:
        code = files[name].read_text()
        asked |= {f'js/{address}' for address in re.findall(r"(?:from |import\()'\./([^']+)'", code)}
    languages = json.loads(files['data/lang/index.json'].read_text())['languages']
    parts = dict(re.findall(r"(\w+): '(-?\w*)'", re.search(r'const FILES = \{(.*?)\}', files['js/i18n.js'].read_text())[1]))
    asked |= {'data/lang/index.json', *(f'data/lang/{one["id"]}{parts[part]}.json' for one in languages for part in one['parts'])}
    scripts = re.search(r'const SCRIPTS = \[(.*?)\]', files['js/main.js'].read_text())[1]
    asked |= {f'data/scripts_{name}.json' for name in re.findall(r"'(\w+)'", scripts)}
    tables = re.search(r'const TABLES = \[(.*?)\]', files['js/main.js'].read_text(), re.S)[1]
    first = {'assets/manifest.json', 'data/lang/index.json', 'data/scripts_title.json', *(f'data/{name}.json' for name in re.findall(r"'(\w+)'", tables))}
    asked |= first

    # The page names what it starts with, so that a browser asks for all of it at once.
    first |= {name for name in files if name.startswith('js/')} - {'js/front.js'}
    hints = [(kind, name) for kind, name in re.findall(r'<link rel="(modulepreload|preload)"[^>]* href="([^"]+)"', html)]
    hinted = {name for _, name in hints}
    problems.extend(f'index.html does not ask for {name} early' for name in sorted(first - hinted))
    problems.extend(f'index.html asks for {name} early, but the page does not start with it' for name in sorted(hinted - first))
    problems.extend(f'index.html names {name} twice' for name, count in Counter(name for _, name in hints).items() if count > 1)
    problems.extend(f'index.html has crossorigin, and Safari would load the file twice: {tag}' for tag in re.findall(r'<link rel="preload"[^>]*crossorigin[^>]*>', html))
    problems.extend(f'index.html asks for {name} as the wrong kind' for kind, name in hints if (kind == 'modulepreload') != name.endswith('.js'))
    for name in files:
        if name.startswith('data/'):
            json.loads(files[name].read_text())
    problems.extend(f'{name} is asked for but not there' for name in sorted(asked - files.keys()))
    problems.extend(f'nothing asks for {name}' for name in sorted(files) if not name.startswith('assets/') and name not in asked)

    # Names that hold a piece of the file's fingerprint may be kept for ever by a browser, so it has to be right.
    def look(name):
        content = files[name].read_bytes()
        found = [f'{name} holds {word.decode()}' for word in PRIVATE if word in content]
        if name in named:
            print_ = re.search(r'\.([0-9a-f]{6,})\.\w+$', name)
            if not print_:
                found.append(f'{name} has no fingerprint in its name')
            elif not any(hashlib.new(kind, content).hexdigest().startswith(print_[1]) for kind in ('sha256', 'sha1', 'md5')):
                found.append(f'{name} is named after other content')
        return found
    with ThreadPoolExecutor(8) as pool:
        for found in pool.map(look, files):
            problems.extend(found)

    headers = files['_headers'].read_text()
    folders = {'/'.join(name.split('/')[:-1]) for name in named}
    kept = set(re.findall(r'^/(\S+)/\*\n\s+Cache-Control:.*immutable', headers, re.M))
    problems.extend(f'_headers says nothing about {folder}' for folder in sorted(folders - kept))
    problems.extend(f'_headers speaks of {folder}, which is not there' for folder in sorted(kept - folders))
    # What keeps its name when it changes may not be kept for long: old code beside new data can stop the game.
    timed = set(re.findall(r'^(/\S*)\n(?:[ \t]+.*\n)*?[ \t]+Cache-Control:', headers, re.M))
    problems.extend(f'_headers sets a time for {path}, whose files keep their names' for path in sorted(timed - {f'/{folder}/*' for folder in kept} - {'/favicon.ico'}))

    kinds = Counter(name.rsplit('.', 1)[-1] for name in files)
    print(f'{len(files)} files, {sum(sizes.values()) / 2**20:.0f} MiB, largest {max(sizes, key=sizes.get)} with {max(sizes.values()) / 2**20:.1f} MiB')
    print(', '.join(f'{count} {kind}' for kind, count in kinds.most_common()))
    for line in notes:
        print('note:', line)
    for line in problems[:40]:
        print('PROBLEM', line)
    print(f'{len(problems)} problems')
    return bool(problems)


if __name__ == '__main__':
    sys.exit(main())
