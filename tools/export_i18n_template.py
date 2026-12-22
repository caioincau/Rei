"""Make the files a translator fills in, and turn them into a language of the game.

  python3 tools/export_i18n_template.py ru
      Writes i18n/ru/: every text in the order of the game, one per line, as "id":["Japanese","translation"].
      A line too long for its window can have several pages: "id":["Japanese",["one page","and another"]].
      What is translated already is filled in: from these files, from data/lang, from i18n/ru_pc_seed.json, and for
      a line that comes up again, from its other places. Run it again at any time; nothing translated gets lost.
  python3 tools/export_i18n_template.py ru --install "Русский"
      Checks the translations and writes them to data/lang, under this name in the game's language list.
"""
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

import validate_i18n
from validate_i18n import LANG, PARTS, ROOT, load

WORK = ROOT / 'i18n'
FONT = '"Helvetica Neue", Arial, "Noto Sans"'  # has Latin, Greek and Cyrillic; change it in index.json for others


def write(file, texts):
    dump = lambda value: json.dumps(value, ensure_ascii=False, separators=(',', ':'))
    file.parent.mkdir(parents=True, exist_ok=True)
    file.write_text('{\n' + ',\n'.join(f'{dump(k)}:{dump(v)}' for k, v in texts.items()) + '\n}\n', encoding='utf-8')


def files(language):
    return {part: f'{language}{ending}.json' for part, ending in PARTS.items()}


def export(language, source):
    seed = WORK / f'{language}_pc_seed.json'
    seed = load(seed) if seed.exists() else {}
    for part, name in files(language).items():
        mine, installed, changed = {}, {}, []
        if (WORK / language / name).exists():
            for key, (japanese, text) in load(WORK / language / name).items():
                if text and key in source[part]:
                    mine[key] = text
                    if japanese != source[part][key]:
                        changed.append(key)
                elif text:
                    print(f'{name}: {key} is no longer in the game; its translation was: {text}')
        if (LANG / name).exists():
            installed = load(LANG / name)
        known = {key: mine.get(key) or installed.get(key) or (seed.get(key) if part != 'ds' else None) for key in source[part]}
        said = defaultdict(Counter)
        for key, text in known.items():
            if isinstance(text, str) and text:
                said[str(source[part][key])][text] += 1
        again = 0
        for key, japanese in source[part].items():
            if japanese and not known[key] and said[str(japanese)]:
                known[key] = said[str(japanese)].most_common(1)[0][0]
                again += 1
        write(WORK / language / name, {key: [japanese, known[key] or ''] for key, japanese in source[part].items()})
        done = sum(map(bool, known.values()))
        print(f'i18n/{language}/{name}: {done} of {len(known)} filled in' + (f', {again} of them from the same line elsewhere' if again else ''))
        for key in changed:
            print(f'  the Japanese of {key} has changed: look at its translation again')


def install(language, label, source):
    ready, problems = {}, []
    for part, name in files(language).items():
        texts = {key: text for key, (_, text) in load(WORK / language / name).items() if text or key in source[part] and not source[part][key]}  # an empty page stays one
        problems += [f'{name}: {line}' for line in validate_i18n.check(texts, source[part])[0]]
        if any(texts.values()):
            ready[part] = texts
    if problems or not ready:
        print('\n'.join(problems) or 'Nothing is translated yet.')
        print('Nothing was installed.')
        return 1
    index = load(LANG / 'index.json')
    entry = next((entry for entry in index['languages'] if entry['id'] == language), None)
    if not entry:
        entry = {'id': language, 'label': label, 'parts': [], 'font': FONT}
        index['languages'].append(entry)
    entry |= {'label': label, 'parts': list(ready), 'complete': all(validate_i18n.whole(ready.get(part, {}), source[part]) for part in source)}
    for part, texts in ready.items():
        write(LANG / files(language)[part], texts)
        print(f'data/lang/{files(language)[part]}: {len(texts)} of {len(source[part])}')
    (LANG / 'index.json').write_text(json.dumps(index, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f'{label} is in the language list. Run tools/build_web.py to put it into the game.')
    return 0


def main():
    language, *options = sys.argv[1:] or ['']
    first, source = validate_i18n.base()
    if not re.fullmatch(r'[a-z]{2,3}(-\w+)*', language) or language == first or options and (options[0] != '--install' or len(options) != 2):
        print(__doc__)
        return 1
    return install(language, options[1], source) if options else export(language, source)


if __name__ == '__main__':
    sys.exit(main())
