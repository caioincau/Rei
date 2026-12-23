"""Check the languages in data/lang: the list of them, their files, every text, and that no words hide in the code.

A translation may be incomplete, the game shows the Japanese for the rest, or the language its entry names in `rest`. It may not have ids the Japanese lacks,
places like {gold} that the line cannot fill, codes of the old games, or a text too long for its window.

Usage: python3 tools/validate_i18n.py [-v]      (-v lists what is not translated and what else to look at)
"""
import json
import re
import sys
import unicodedata
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LANG = ROOT / 'data/lang'
PARTS = {'ui': '-ui', 'story': '', 'ds': '-ds', 'quiz': '-quiz'}  # as in web/js/i18n.js
PLACE = re.compile(r'\{[^{}]*\}')
JAPANESE = re.compile(r'[\u3040-\u30ff\u3400-\u9fff\uff66-\uff9f]')
ALWAYS = {'{surname}', '{firstname}'}  # the player's name can stand in every line

# The story's text window (web/js/ui.js): 22.5 letters of full width by 4 rows, or 60 % of the size to fit more.
ROW, ROWS, SMALLEST = 22.5, 4, 0.6


def load(file):
    def once(pairs):
        assert len(dict(pairs)) == len(pairs), f'{file.name}: {[k for k, n in Counter(k for k, _ in pairs).items() if n > 1][:3]} appear twice'
        return dict(pairs)
    return json.loads(file.read_text(encoding='utf-8'), object_pairs_hook=once)


def width(text):
    """About how wide a text is, in full-width letters."""
    return sum(1 if unicodedata.east_asian_width(c) in 'WFA' and not 0xa1 <= ord(c) < 0x530 else
               0 if unicodedata.combining(c) else 0.7 if c.isupper() else 0.3 if c in ' .,:;!\'"il' else 0.54 for c in text)


def same_word(text):
    """A word as the game compares it: full or half width, capitals, spaces and long marks make no difference."""
    return re.sub(r'[\s\-ー－‐]', '', unicodedata.normalize('NFKC', text).lower())


def check(texts, source, original=False):
    """(problems, remarks) of one part of a language, against the same part in Japanese."""
    problems, remarks, words = [], [], {}
    for name, pages in texts.items():
        if name not in source:
            problems.append(f'{name}: there is no such text')
            continue
        line = bool(re.match(r'[^.]+:\d+$', name)) and not name.startswith(('stat:', 'word:'))
        if isinstance(pages, list) and not (line and pages and all(isinstance(page, str) and page for page in pages)):
            problems.append(f'{name}: only a line of the story can have several pages, and none of them may be empty')
            continue
        if not isinstance(pages, (str, list)):
            problems.append(f'{name}: not a text')
            continue
        if not pages:
            continue
        text, japanese = ('\n'.join(value) if isinstance(value, list) else value for value in (pages, source[name]))
        places, known = set(PLACE.findall(text)), set(PLACE.findall(japanese))
        if places - known - ALWAYS:
            problems.append(f'{name}: nothing here fills {" ".join(sorted(places - known - ALWAYS))}: {text}')
        if re.search(r'[{}]', PLACE.sub('', text)):
            problems.append(f'{name}: a stray bracket: {text}')
        if re.search(r'[\\\r\t\x00-\x09\x0b-\x1f]|@[a-z]', text):
            problems.append(f'{name}: a code of the old games: {text!r}')
        if known - places:
            remarks.append(f'{name}: leaves out {" ".join(sorted(known - places))}: {text}')
        if not original:
            if text != text.strip():
                problems.append(f'{name}: space at the start or end: {text!r}')
            if JAPANESE.search(text):
                remarks.append(f'{name}: still has Japanese in it: {text}')
            for page in (pages if isinstance(pages, list) else [pages]) if line else []:
                if sum(max(1, -(-width(part) * SMALLEST // ROW)) for part in page.split('\n')) * SMALLEST > ROWS:
                    problems.append(f'{name}: {len(page)} letters do not fit the text window; make it ["one page","and another"]: {page}')
        if name.startswith('word:'):
            for spelling in text.split('\n'):
                if not spelling.strip():
                    problems.append(f'{name}: an empty line among the spellings')
                other = words.setdefault(same_word(spelling), name)
                if other != name:
                    problems.append(f'{name}: “{spelling}” is also {other}')
    return problems, remarks


def whole(texts, source):
    """Does a part of a translation have every text? Then the game does not fetch the original beside it. An empty page may stay one."""
    return all(texts.get(name) or name in texts and not japanese for name, japanese in source.items())


def base():
    """The original's id and its texts by part."""
    first = load(LANG / 'index.json')['languages'][0]
    return first['id'], {part: load(LANG / f'{first["id"]}{PARTS[part]}.json') for part in PARTS}


def without_comments(code):
    return re.sub(r'/\*.*?\*/|<!--.*?-->|(?<!:)//[^\n]*', '', code, flags=re.S)


def check_code(interface):
    """No Japanese in the engine or the data, and every interface id they name exists."""
    problems, named = [], set()
    for file in sorted((ROOT / 'web').rglob('*')):
        if file.suffix not in ('.js', '.html'):
            continue
        code = without_comments(file.read_text(encoding='utf-8'))
        for name in re.findall(r"""ui:([\w.]+(?:\$\{)?)""", code):
            named.add(name)
            if name.endswith('${'):
                if not any(key.startswith(f'ui:{name[:-2]}') for key in interface):
                    problems.append(f'{file.name}: no text starts with ui:{name[:-2]}')
            elif f'ui:{name}' not in interface:
                problems.append(f'{file.name}: no text is called ui:{name}')
        if file.name == 'index.html':  # the notice for when the language files do not load, and the title before they do
            code = re.sub(r'<div id="(?:arriving|offline)".*?</div>|<noscript>.*?</noscript>|<style>.*?</style>|<title>.*?</title>', '', code, flags=re.S)
            # Inline scripts still get the code checks, but their contents aren't visible page text.
            markup = re.sub(r'<!DOCTYPE[^>]*>|<script\b[^>]*>.*?</script\s*>', '', code, flags=re.I | re.S)
            words = re.findall(r'>\s*([^<>\s][^<>]*)<', markup)
            problems += [f'{file.name}: words in the page: {word.strip()}' for word in words]
        elif file.name == '404.html':  # stands alone, so it speaks both languages itself
            code = re.sub(r'<main>.*?</main>', '', code, flags=re.S)
        elif file.name == 'i18n.js':  # the two lists of marks that may not start or end a line
            code = re.sub(r'const NO_(START|END) = .*', '', code)
        problems += [f'{file.name}: Japanese in the code: {found[:30]}' for found in re.findall(rf'{JAPANESE.pattern}[^\n]*', code)]
    for file in sorted((ROOT / 'data').glob('*.json')):
        found = JAPANESE.findall(file.read_text(encoding='utf-8'))
        if found:
            problems.append(f'{file.name}: {len(found)} Japanese letters in the data')
    return problems, named


def main():
    listed = load(LANG / 'index.json')['languages']
    first, source = base()
    problems, remarks = [], []

    ids = [entry['id'] for entry in listed]
    problems += [f'index.json: {name} is listed twice' for name, n in Counter(ids).items() if n > 1]
    expected = {'index.json'}
    for entry in listed:
        for key in ('id', 'label', 'font', 'parts'):
            if not entry.get(key):
                problems.append(f'index.json: {entry.get("id")} has no {key}')
        for part in entry['parts']:
            if part not in PARTS:
                problems.append(f'index.json: {entry["id"]}: there is no part called {part}')
                continue
            expected.add(f'{entry["id"]}{PARTS[part]}.json')
    there = {file.name for file in LANG.iterdir() if not file.name.startswith('.')}
    problems += [f'{name}: listed in index.json, but not there' for name in sorted(expected - there)]
    problems += [f'{name}: there, but not listed in index.json, so the game never reads it' for name in sorted(there - expected)]

    story, extra = source['story'], source['ds'].keys() - source['story'].keys()
    problems += [f'{first}-ds: {name} is not in the story' for name in sorted(extra)]
    for a, b in (('ui', 'story'), ('ui', 'quiz'), ('story', 'quiz')):
        problems += [f'{name}: in both {a} and {b}' for name in sorted(source[a].keys() & source[b].keys())]
    hidden, named = check_code(source['ui'])
    problems += hidden

    for entry in listed:
        if 'rest' in entry and entry['rest'] not in {other['id'] for other in listed if other is not entry}:
            problems.append(f'index.json: {entry["id"]} takes the rest from {entry["rest"]}, which is no other language in the list')
        if entry.get('complete') and entry['id'] != first:
            here = {part: load(LANG / f'{entry["id"]}{PARTS[part]}.json') for part in PARTS if part in entry['parts']}
            problems += [f'index.json: {entry["id"]} is marked complete, but its {part} is not' for part in PARTS if not whole(here.get(part, {}), source[part])]
        for part in entry['parts']:
            file = LANG / f'{entry["id"]}{PARTS.get(part, "")}.json'
            if part not in PARTS or not file.exists():
                continue
            texts = load(file)
            wrong, look = check(texts, source[part], entry['id'] == first)
            problems += [f'{file.name}: {line}' for line in wrong]
            remarks += [f'{file.name}: {line}' for line in look] if entry['id'] != first else []
            missing = [name for name, japanese in source[part].items() if japanese and not texts.get(name)]
            remarks += [f'{file.name}: {name} is not translated: {source[part][name]!r}' for name in missing]
            print(f'{entry["id"]} {part}: {len(source[part]) - len(missing)} of {len(source[part])}')
    print(f'{len(named)} interface ids named by the page and the engine; {len(story)} texts in the story')
    if '-v' in sys.argv:
        print('\n'.join(remarks))
    print('\n'.join(problems))
    print(f'{len(problems)} problems, {len(remarks)} remarks{"" if "-v" in sys.argv or not remarks else " (-v lists them)"}')
    return bool(problems)


if __name__ == '__main__':
    sys.exit(main())
