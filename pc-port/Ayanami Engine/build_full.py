#!/usr/bin/env python3
"""Assemble the standalone offline HTML with all 1,433 original WebP images and 4,890 MP3 recordings."""
import argparse
import base64
import re
from pathlib import Path


def main():
    root = Path(__file__).resolve().parent
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('existing_html', type=Path, help='Previous HTML containing existing MP3 audio tags')
    parser.add_argument('img_dir', type=Path, help='Directory of all 1,433 encoded .webp images')
    parser.add_argument('new_snd_dir', type=Path, help='Directory of newly encoded missing .mp3 recordings')
    parser.add_argument('output', type=Path, help='Output standalone HTML path')
    args = parser.parse_args()

    html = (root / 'src/template.html').read_text(encoding='utf-8')
    for name, path in [
        ('STYLE', 'src/style.css'),
        ('SCENARIOS', 'game.json'),
        ('ENGINE', 'src/engine.js'),
        ('UI', 'src/ui.js'),
    ]:
        content = (root / path).read_text(encoding='utf-8').replace('</script', '<\\/script')
        html = html.replace('/*' + name + '*/', content)

    prefix, suffix = html.split('<!--MEDIA-->')

    # Gather all existing snd-* tags from previous HTML
    snd_records = {}
    pat = re.compile(rb'^<script type="application/octet-stream" id="(snd-[^"]+)">')
    with args.existing_html.open('rb') as f:
        for line in f:
            m = pat.match(line)
            if m and line.endswith(b'</script>\n'):
                snd_records[m.group(1).decode('ascii')] = line

    # Add all newly encoded missing MP3s
    for mp3 in sorted(args.new_snd_dir.glob('*.mp3')):
        sid = 'snd-' + mp3.stem.lower()
        b64 = base64.b64encode(mp3.read_bytes()).decode('ascii')
        snd_records[sid] = f'<script type="application/octet-stream" id="{sid}">{b64}</script>\n'.encode('ascii')

    # Encode all 1,433 WebP images
    img_files = sorted(args.img_dir.glob('*.webp'))

    tmp_out = args.output.with_suffix('.html.tmp')
    with tmp_out.open('wb') as out:
        out.write(prefix.encode('utf-8'))
        for webp in img_files:
            iid = 'img-' + webp.stem.lower()
            b64 = base64.b64encode(webp.read_bytes()).decode('ascii')
            out.write(f'<script type="application/octet-stream" id="{iid}">{b64}</script>\n'.encode('ascii'))
        for sid in sorted(snd_records):
            out.write(snd_records[sid])
        out.write(suffix.encode('utf-8'))

    tmp_out.replace(args.output)
    print(
        f'Wrote {args.output} ({args.output.stat().st_size / 1024 / 1024:.2f} MB): '
        f'{len(img_files)} images, {len(snd_records)} sounds.'
    )


if __name__ == '__main__':
    main()
