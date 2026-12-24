# python -I tools/crop.py in.png out.png x,y,w,h scale
import sys
from PIL import Image
i, o, c, k = sys.argv[1:5]
x, y, w, h = map(int, c.split(','))
k = float(k)
im = Image.open(i).convert('RGB').crop((x, y, x + w, y + h))
im.resize((round(w * k), round(h * k)), Image.LANCZOS if k < 1 else Image.BICUBIC).save(o)
