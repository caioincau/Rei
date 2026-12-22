"""Assemble the standalone build with embedded assets from an existing game file."""
import argparse
from pathlib import Path

root = Path(__file__).resolve().parent
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('game', type=Path, help='Path to the supplied offline HTML game')
parser.add_argument('output', type=Path, nargs='?', default=Path('Ayanami-rebuilt.html'))
args = parser.parse_args()
if args.output.resolve() == args.game.resolve():
    parser.error('Choose a different path for the new build.')

html = (root / 'src/template.html').read_text(encoding='utf-8')
for name, path in [('STYLE', 'src/style.css'), ('SCENARIOS', 'game.json'),
                   ('ENGINE', 'src/engine.js'), ('UI', 'src/ui.js')]:
    content = (root / path).read_text(encoding='utf-8').replace('</script', '<\\/script')
    html = html.replace('/*' + name + '*/', content)
prefix, suffix = html.split('<!--MEDIA-->')
with args.game.open('rb') as game, args.output.open('wb') as out:
    out.write(prefix.encode('utf-8'))
    count = 0
    for line in game:
        if line.startswith(b'<script type="application/octet-stream" id="') and line.endswith(b'</script>\n'):
            out.write(line)
            count += 1
    if not count:
        raise ValueError('No embedded media found in the input game.')
    out.write(suffix.encode('utf-8'))
print(f'Wrote {args.output} with {count} media records.')
