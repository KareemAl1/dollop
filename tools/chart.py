import json, sys
from PIL import Image, ImageDraw, ImageFont
r = json.load(open(sys.argv[1])); n = max(len(x['cells']) for x in r)
im = Image.new('RGB', (230 + n * 90, len(r) * 52), '#d9dcdc'); d = ImageDraw.Draw(im); f = ImageFont.truetype('segoeui.ttf', 16)
for i, x in enumerate(r):
    d.text((6, i * 52 + 14), x['name'], fill='#111', font=f)
    for j, c in enumerate(x['cells']): d.rectangle((230 + j * 90, i * 52, 318 + j * 90, i * 52 + 48), fill=tuple(c))
im.save(sys.argv[2])
