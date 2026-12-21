"""Optional: regenerate the self-hosted reading font after major content changes.

Install fonttools and brotli. Pass the path to NotoSansSC[wght].ttf from
https://github.com/google/fonts/tree/main/ofl/notosanssc (v2.004).
Keep assets/fonts/OFL.txt alongside the subset. Rare characters use OS fallback.
"""
import sys
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[1]
chars = set()
for pattern in ('index.html','assets/*.js','data/*.json','news/content/*.tsx','news/content/*.json'):
    for path in root.glob(pattern):
        chars.update(ord(c) for c in path.read_text('utf8') if 0x3000 <= ord(c) <= 0x9fff or 0xff01 <= ord(c) <= 0xffef)
font = TTFont(sys.argv[1], recalcTimestamp=False)
worker = subset.Subsetter()
worker.populate(unicodes=chars)
worker.subset(font)
font.flavor = 'woff2'
font.save(root/'assets/fonts/study-sc.woff2')
