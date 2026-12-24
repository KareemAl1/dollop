# python -I tools/sheet.py out.png columns width picture...   puts pictures on one sheet, in order
import sys
from PIL import Image
out, cols, wide = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
ims = [Image.open(p).convert('RGB') for p in sys.argv[4:]]
h = [round(i.height * wide / i.width) for i in ims]
H = max(h); rows = -(-len(ims) // cols); g = 8
s = Image.new('RGB', (cols * (wide + g) + g, rows * (H + g) + g), (24, 24, 24))
for k, i in enumerate(ims):
    s.paste(i.resize((wide, h[k]), Image.LANCZOS), (g + k % cols * (wide + g), g + k // cols * (H + g)))
s.save(out)
