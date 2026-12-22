"""The PC version's Russian lines under this edition's text ids: writes i18n/ru_pc_seed.json.

It is a start for a Russian translation, not a translation: only Rei's route, and only what can be paired safely.
  - a line with a recording belongs to the line that plays the same recording here
  - lines and choices without one are paired when they stand between two such pairs, in the same number on both
    sides, with a speaker on both or on neither
  - item names and interface words come from the PC's pictures, copied by hand below
The Russian is kept as it is, mistakes included; only the PC's line breaks inside a page are taken out.

Usage: python3 tools/pc_russian.py [-v]      (-v lists the lines by scene)
"""
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GAME = ROOT / 'pc-port/Ayanami Engine/game.json'
OUT = ROOT / 'i18n/ru_pc_seed.json'
VOICE_NAMES = [line.strip()[:-4].lower() for line in (ROOT / 'notes/ps2_afs_voice.txt').read_text().splitlines()]

VALUES = {'user': '{surname}', 'firstname': '{firstname}', 'gold': '{gold}', 'item.gold': '{price}',
          'itemname[item.number]': '{item}', 'DressName[c6]': '{outfit}'}
NAMES = {'綾波': 'Аянами', 'レイ': 'Аянами', '{surname}': '{surname}', 'アスカ': 'Аска', 'シンジ': 'Синдзи', 'ミサト': 'Мисато',
         'リツコ': 'Рицко', '伊吹': 'Ибуки', '日向': 'Хьюга', '青葉': 'Аоба', '加持': 'Кадзи', 'ゲンドウ': 'Гендо', 'ヒカリ': 'Хикари',
         'トウジ': 'Тодзи', 'ケンスケ': 'Кенске', '冬月': 'Фуюцуки', 'カヲル': 'Каору'}

# pc_ig_orig, the picture with the names of all items. Left out: four the PS2 has no counterpart for.
ITEMS = {
    0: 'Кеды', 1: 'Кож. туфли', 2: 'Лодочки', 3: 'Шпильки', 4: 'Гэта', 5: 'Тапочки', 6: 'Задачник', 7: 'Поэзия', 8: 'Новелла',
    9: 'За столом', 10: 'Манга', 11: 'Путеводитель', 12: 'Классика', 13: 'Поп-музыка', 14: 'Хэви метал', 15: 'Лёгкая музыка',
    16: 'Духи', 17: 'Аксессуары', 18: 'Кружка', 19: 'Чашка', 20: 'Кофе', 21: 'Крем-сода', 22: 'Пирожное', 23: 'Мороженое', 24: 'Салат',
    25: 'Картофель', 26: 'Омлет', 27: 'Гратэ', 28: 'Тофу', 29: 'Пицца', 30: 'Рамен', 31: 'Чипсы', 32: 'Сок', 33: 'Чай', 34: 'Протеины',
    35: 'Витамин Z EX', 36: 'Витамин С', 37: 'Стимулятор', 38: 'Рыбий жир', 39: 'Ромашка', 40: 'Комикет 85', 41: 'Комикет 86',
    42: 'Фигурка', 43: 'Кель', 44: 'Модель', 46: 'Аниме-ньюс', 70: 'Пл. с оборками', 71: 'Пл. с лентами', 73: 'Пуловер', 76: 'Бюстье',
    77: 'Бикини', 82: 'Нэкомими', 83: 'Ципао', 84: 'Костюм кролика', 90: 'Постер', 91: 'Мишки', 92: 'Обои 1', 93: 'Обои 2', 94: 'Обои 3',
    95: 'Шторы 1', 96: 'Шторы 2', 97: 'Шторы 3', 98: 'Постель 1', 99: 'Постель 2', 100: 'Постель 3', 101: 'Настил 1', 102: 'Настил 2',
    103: 'Настил 3', 104: 'Растение', 105: 'Цветы', 106: 'Платье',
}
UI = {
    'title.new': 'СТАРТ', 'title.load': 'ЗАГРУЗКА', 'title.album': 'АЛЬБОМ', 'title.back': 'НАЗАД', 'button.exit': 'ВЫХОД',
    'menu.save': 'ЗАПИСЬ', 'menu.load': 'ЗАГРУЗКА', 'menu.schedule': 'РАСПОРЯДОК', 'album.exit': 'ВЫХОД',
    **{f'weekday.{n}': day for n, day in enumerate(('ВС', 'ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ'))},
    **{f'activity.{n}': name for n, name in {
        0: 'ШКОЛА', 1: 'ДОПОЛНИТ. ЗАНЯТИЯ', 2: 'ЭКЗАМЕНЫ', 14: 'ПАРК', 15: 'МОРЕ', 16: 'КИНО', 17: 'СИНХРО ТЕСТ', 18: 'БОЕВОЙ СИМУЛЯТОР',
        19: 'СЕКРЕТНАЯ ТРЕНИРОВКА', 20: 'ОТДЫХ', 21: 'ПРОГУЛКА', 22: 'УХОД ЗА БОЛЬНЫМ', 23: 'БОЛЬНИЦА'}.items()},
}


# Japanese that the PC version never translated shows up as these letters.
GARBLED = re.compile('[‚„ѓЃЌЋЏђљњќћџЉЊ‰‹¤¦]')


class Page:
    """One page of text on either side: `voices` are the recordings that play with it."""

    def __init__(self, scene, text, voices=(), key=None, choice=False):
        self.scene, self.text, self.voices, self.key, self.choice = scene, text, set(voices), key, choice
        self.pair = None


def parts(argument):
    """A PC print's arguments: quoted text as it is, variables as {places}, unknown ones as {?}."""
    return [piece[1:-1] if piece[0] == '"' else VALUES.get(piece, '{?}') for piece in re.findall(r'"[^"]*"|[^,"]+', argument)]


def tidy(text):
    return re.sub(r'\s+', ' ', re.sub(r'@[cn]', ' ', text)).replace('{surname} :', '{surname}:').strip().removeprefix(': ')


def pc_scenes():
    scenes = {}
    for name, scene in json.loads(GAME.read_text()).items():
        pages, voices, fresh = [], [], True
        for op, *arguments in scene['code']:
            argument = str(arguments[0]) if arguments else ''
            if op == 'voice':
                voices.append(argument.strip().lower())
                fresh = True
            elif op == 'print':
                text = ''.join(parts(argument))
                if fresh or voices or text.startswith('@c'):
                    pages.append(Page(name, '', voices))
                    voices = []
                pages[-1].text += text
                fresh = False
            elif op == 'select':
                pages += [Page(name, option, choice=True) for option in parts(argument)]
                fresh = True
            elif op in ('text.wait', 'text.open', 'text.close'):
                fresh = True
        for page in pages:
            page.text = tidy(page.text)
        scenes[name] = [page for page in pages if page.text]
    return scenes


def our_scenes(strings):
    scenes = {}
    protagonist = json.loads((ROOT / 'notes/pc_voices.json').read_text())
    for route in ('rei', 'extra'):
        for name, ops in json.loads((ROOT / f'data/scripts_{route}.json').read_text()).items():
            if name == 'scr_ds22':
                continue  # Asuka's
            pages, voices = [], set()
            for op, *args in ops:
                if op == 0x1c:
                    for voice in (v for arg in args for v in (arg if isinstance(arg, list) else [arg])):
                        voices.add(VOICE_NAMES[voice] if isinstance(voice, int) else voice.removeprefix('pc_'))
                elif op == 0x0a:
                    take = protagonist['protagonist'].get(args[0])
                    pages.append(Page(name, strings[args[0]], voices | ({take} if take else set()), args[0]))
                    voices = set()
                elif op == 0x3d:
                    pages.append(Page(name, strings[args[1]], key=args[1], choice=True))
            scenes[name] = pages
    return scenes


def speaker(page, russian):
    found = re.match(r'([^:.!?,«(]{1,24}):' if russian else r'([^「（『]{1,12})[「（『]', page.text)
    return found and found[1].strip()


def agree(ours, theirs):
    """Can these be the same line? Both choices or neither, both spoken or neither, and by the same person."""
    if ours.choice != theirs.choice:
        return False
    a, b = speaker(ours, False), speaker(theirs, True)
    return bool(a) == bool(b) and (a not in NAMES or b not in NAMES.values() or NAMES[a] == b)


def usable(ours, russian):
    """The Russian with every place filled in as here, or None when it needs something this line does not have,
    or is not Russian."""
    if GARBLED.search(russian):
        return None
    places = set(re.findall(r'\{\w+\}', ours.text)) | {'{surname}', '{firstname}'}
    words = [place for place in places if re.match(r'\{(word|said|number|topic)', place)]
    if '{?}' in russian and len(words) == 1 and russian.count('{?}') == 1:
        russian = russian.replace('{?}', words[0])
    return russian if set(re.findall(r'\{[^}]*\}', russian)) <= places else None


def pair(ours, theirs):
    """Pair up both versions' pages, and say how."""
    count = Counter()
    by_voice = defaultdict(list)
    for scene, pages in theirs.items():
        for n, page in enumerate(pages):
            for voice in page.voices:
                by_voice[voice].append((scene, n))
    for pages in ours.values():
        home = Counter(scene for page in pages for voice in page.voices for scene in {s for s, _ in by_voice.get(voice, ())})
        last = {}
        for page in pages:
            places = [place for voice in sorted(page.voices) for place in by_voice.get(voice, ())]
            if places:
                # Of several places in the PC version, the scene that shares most with this one, and the next line of it.
                page.pair = min(places, key=lambda p: (-home[p[0]], p[1] <= last.get(p[0], -1), abs(p[1] - last.get(p[0], 0))))
                last[page.pair[0]] = page.pair[1]
                count['voice'] += 1
        known = [(i, *page.pair) for i, page in enumerate(pages) if page.pair]
        ends = [(-1, known[0][1], -1)] + known + [(len(pages), known[-1][1], len(theirs[known[-1][1]]))] if known else []
        for (i, scene, n), (j, other, m) in zip(ends, ends[1:]):
            if scene == other and j - i == m - n > 1:
                between = list(zip(range(i + 1, j), range(n + 1, m)))
                if all(agree(pages[a], theirs[scene][b]) and not theirs[scene][b].voices for a, b in between):
                    for a, b in between:
                        pages[a].pair = scene, b
                        count['choice' if pages[a].choice else 'between'] += 1
    return count


def main():
    strings = json.loads((ROOT / 'data/lang/ja.json').read_text())
    interface = json.loads((ROOT / 'data/lang/ja-ui.json').read_text())
    theirs, ours = pc_scenes(), our_scenes(strings)
    count = pair(ours, theirs)
    found, dropped, other_speaker = {}, [], []
    for pages in ours.values():
        for page in pages:
            if page.pair:
                source = theirs[page.pair[0]][page.pair[1]]
                russian = usable(page, source.text)
                if russian is None:
                    dropped.append((page.key, source.text))
                    continue
                a, b = NAMES.get(speaker(page, False)), speaker(source, True)
                if a and b in NAMES.values() and a != b:
                    other_speaker.append((page.key, page.text, russian))
                found.setdefault(page.key, russian)
    found |= {f'item:{n}.{form}': name for n, name in ITEMS.items() for form in ('short', 'name')}
    found |= {f'ui:{name}': text for name, text in UI.items()}
    order = [key for key in (*interface, *strings) if key in found]
    assert len(order) == len(found), set(found) - set(order)
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text('{\n' + ',\n'.join(f'{json.dumps(k)}:{json.dumps(found[k], ensure_ascii=False)}' for k in order) + '\n}\n', encoding='utf-8')
    rei = [page for pages in ours.values() for page in pages]
    used = {page.pair for page in rei if page.pair}
    print(f'{len(found)} Russian texts: {count["voice"]} lines by voice, {count["between"]} between two of those, {count["choice"]} choices, '
          f'{2 * len(ITEMS)} item names, {len(UI)} interface words')
    print(f'{sum(p.pair is not None for p in rei)} of {len(rei)} texts in Rei\'s scripts have one; '
          f'{len(used)} of {sum(map(len, theirs.values()))} PC pages used; {len(dropped)} left out')
    print(f'{len(other_speaker)} said by someone else in the PC version')
    if '-v' in sys.argv:
        for key, japanese, russian in other_speaker:
            print(f'  {key}  {japanese}  |  {russian}')
        print('\nLeft out:')
        for key, russian in dropped:
            print(f'  {key}  {russian}')
        for name, pages in ours.items():
            hits = [page for page in pages if page.pair]
            print(f'\n{name}: {len(hits)} of {len(pages)}')
            for page in hits:
                print(f'  {page.key}  {page.text}  |  {found.get(page.key)}')


if __name__ == '__main__':
    sys.exit(main())
