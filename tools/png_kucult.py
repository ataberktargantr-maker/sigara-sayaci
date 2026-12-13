# PNG ikonları 256 renkli paletli PNG olarak yeniden kaydeder (dosya boyutu ~10 kat küçülür).
# Kullanım: python3 tools/png_kucult.py icons/*.png
import sys, os
from PIL import Image
for p in sys.argv[1:]:
    im = Image.open(p).convert("RGBA")
    try:
        q = im.quantize(256, method=Image.Quantize.LIBIMAGEQUANT, dither=Image.Dither.FLOYDSTEINBERG)
        y = "liq"
    except Exception as e:
        q = im.quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG)
        y = "octree"
    once = os.path.getsize(p)
    q.save(p, optimize=True)
    print(p, y, once, "->", os.path.getsize(p))
