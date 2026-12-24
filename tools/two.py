# two pictures of the same place, one above the other: python -I tools/two.py a.png b.png out.png x,y [x,y ...]
import sys
from PIL import Image
a,b=(Image.open(p).convert('RGB') for p in sys.argv[1:3]); at=[tuple(map(int,q.split(','))) for q in sys.argv[4:]]
s=Image.new('RGB',(960*len(at)-10,1290),'white')
for i,(x,y) in enumerate(at):
    s.paste(a.crop((x,y,x+950,y+640)),(i*960,0)); s.paste(b.crop((x,y,x+950,y+640)),(i*960,650))
s.save(sys.argv[3])
