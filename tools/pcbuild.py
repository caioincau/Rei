"""Read media embedded in the finished PC build (one HTML file, read-only)."""
import base64
import re
from pathlib import Path

HTML = Path(__file__).resolve().parents[2] / 'Ayanami Raising Project.html'


def media(wanted=None):
    """{id: bytes} for the embedded blocks, e.g. img-h005 (WebP) or snd-v001001 (MP3).

    Without `wanted`, return {id: encoded length} for all of them.
    """
    text, out = HTML.read_text(encoding='utf-8'), {}
    for m in re.finditer(r'<script type="application/octet-stream" id="([^"]+)">', text):
        if wanted is None or m[1] in wanted:
            end = text.index('</script>', m.end())
            out[m[1]] = base64.b64decode(text[m.end():end]) if wanted is not None else end - m.end()
    return out
