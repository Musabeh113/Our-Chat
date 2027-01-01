"""The WebP files of a pack, from the pictures that render.mjs drew at 640 px. Pillow makes them 320 px, as make.mjs does with sharp.
   pack <out> <ms> <loops> <still.png> [frame.png ...]    <out>.webp, and <out>.a.webp when there are frames
   sheet <out.png> <still.png ...>                       all the still pictures side by side, on squares, to look at them"""
import sys
from PIL import Image

def small(f):
    return Image.open(f).convert('RGBA').resize((320, 320), Image.LANCZOS)

if sys.argv[1] == 'pack':
    out, ms, loops, still, frames = sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), sys.argv[5], sys.argv[6:]
    small(still).save(out + '.webp', 'WEBP', quality=86, alpha_quality=90, method=6)
    if frames:
        pics = [small(f) for f in frames]
        pics[0].save(out + '.a.webp', 'WEBP', save_all=True, append_images=pics[1:], duration=ms, loop=loops,
                     quality=66, alpha_quality=60, method=6, minimize_size=True, allow_mixed=True)
else:
    out, files = sys.argv[2], sys.argv[3:]
    n = 4; rows = (len(files) + n - 1) // n
    sheet = Image.new('RGBA', (n * 330, rows * 330), (236, 240, 245, 255))
    for i, f in enumerate(files):
        x, y = (i % n) * 330 + 5, (i // n) * 330 + 5
        sq = Image.new('RGBA', (320, 320), (214, 226, 232, 255) if (i + i // n) % 2 else (240, 222, 214, 255))
        sq.alpha_composite(small(f)); sheet.paste(sq, (x, y))
    sheet.save(out)
