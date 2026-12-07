# Rebuilds the Hybridman icon as clean geometry (measured from public/icon-512.png) at any size.
# Usage: python3 build_icon.py <out-1024.png> <public/icon-512.png>  (prints the difference to the 512 source)
# Made resources/icon-1024.png (the store master) and the iOS AppIcon and Splash images.
import sys
from PIL import Image, ImageDraw
import numpy as np

def render(size, ss=8):
    S = size * ss
    k = S / 512.0
    im = Image.new('RGB', (S, S), (0, 0, 0))
    d = ImageDraw.Draw(im)
    def rr(x0, y0, x1, y1, r, col):
        d.rounded_rectangle([x0 * k, y0 * k, x1 * k - 1, y1 * k - 1], radius=r * k, fill=col)
    W = (255, 255, 255)
    rr(106, 106, 199.0, 406, 12, W)          # H stem
    d.rectangle([150 * k, 219.93 * k, 300 * k - 1, 293.5 * k - 1], fill=W)  # crossbar
    rr(291.93, 106, 317.5, 406, 12.78, (224, 251, 172))  # lime
    rr(336.26, 106, 361.74, 406, 12.74, (36, 199, 214))      # teal
    rr(380.5, 106, 406, 406, 12.75, (0, 153, 255))        # blue
    return im.resize((size, size), Image.LANCZOS)

if __name__ == '__main__':
    out = sys.argv[1]
    ref = np.array(Image.open(sys.argv[2])).astype(int)
    small = np.array(render(512)).astype(int)
    diff = np.abs(small - ref)
    print('mean abs diff vs 512 source:', diff.mean(), 'pixels >40:', int((diff.max(2) > 40).sum()))
    render(1024).save(out, optimize=True)
