# python -I tools/zoom.py out.png scale in.png x,y,w,h [x,y,w,h ...]   parts of one picture side by side, every dot as a square
import sys
from PIL import Image
o, k, i = sys.argv[1], int(sys.argv[2]), Image.open(sys.argv[3]).convert('RGB')
ps = [i.crop((x, y, x + w, y + h)).resize((w * k, h * k), Image.NEAREST) for x, y, w, h in (map(int, c.split(',')) for c in sys.argv[4:])]
s = Image.new('RGB', (sum(p.width + 8 for p in ps), max(p.height for p in ps)), (24, 24, 24))
x = 0
for p in ps:
    s.paste(p, (x, 0)); x += p.width + 8
s.save(o)
