# Source images for @capacitor/assets (custom mode), drawn from the Hybridman mark as clean geometry.
# The geometry is the one in resources/build_icon.py (measured from public/icon-512.png, mean difference 0.14/255).
# Usage, from app/: python3 assets/build_assets.py
# Writes, in assets/:
#   icon-only.png        1024x1024, RGB, no alpha: the store master (App Store icon, Play listing icon at 512)
#   icon-foreground.png  1024x1024, RGBA: the mark on transparent, for an Android adaptive foreground
#   icon-background.png  1024x1024, RGB: plain black, the adaptive background (values/ic_launcher_background.xml)
#   splash.png, splash-dark.png  2732x2732, RGB: the mark small and centered on the app background #0C0D0E
# Then: PATH=/opt/node24/bin:$PATH npx @capacitor/assets@3 generate --ios
#   Tested on Linux (2026-12-07): the AppIcon it writes is pixel-identical to icon-only.png (1024, RGB, no alpha); the
#   splash goes to Splash.imageset as Default@{1,2,3}x~universal~anyany(-dark).png (delete the old splash-2732x2732*.png).
# Android: do NOT pass --android. The hand-made mipmaps (adaptive foreground, monochrome, round, 48 to 192 px) stay;
#   the tool would overwrite them (its monochrome support was not checked).
import os
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
BLACK = (0, 0, 0)
APP_BG = (12, 13, 14)  # #0C0D0E, capacitor.config.ts backgroundColor


def mark(size, bg, ss=8):
    """The icon at size px: the mark on bg (an RGB tuple) or on transparent (bg None)."""
    S = size * ss
    k = S / 512.0
    im = Image.new('RGBA', (S, S), (0, 0, 0, 0) if bg is None else bg + (255,))
    d = ImageDraw.Draw(im)

    def rr(x0, y0, x1, y1, r, col):
        d.rounded_rectangle([x0 * k, y0 * k, x1 * k - 1, y1 * k - 1], radius=r * k, fill=col + (255,))
    W = (255, 255, 255)
    rr(106, 106, 199.0, 406, 12, W)  # H stem
    d.rectangle([150 * k, 219.93 * k, 300 * k - 1, 293.5 * k - 1], fill=W + (255,))  # crossbar
    rr(291.93, 106, 317.5, 406, 12.78, (224, 251, 172))  # lime
    rr(336.26, 106, 361.74, 406, 12.74, (36, 199, 214))  # teal
    rr(380.5, 106, 406, 406, 12.75, (0, 153, 255))  # blue
    im = im.resize((size, size), Image.LANCZOS)
    return im if bg is None else im.convert('RGB')


def splash(size=2732, glyph=556):
    """The mark (its 512 frame scaled to `glyph` px) centered on the app background."""
    im = Image.new('RGB', (size, size), APP_BG)
    m = mark(glyph, None)
    im.paste(m, ((size - glyph) // 2, (size - glyph) // 2), m)
    return im


if __name__ == '__main__':
    mark(1024, BLACK).save(os.path.join(HERE, 'icon-only.png'), optimize=True)
    mark(1024, None).save(os.path.join(HERE, 'icon-foreground.png'), optimize=True)
    Image.new('RGB', (1024, 1024), BLACK).save(os.path.join(HERE, 'icon-background.png'), optimize=True)
    s = splash()
    s.save(os.path.join(HERE, 'splash.png'), optimize=True)
    s.save(os.path.join(HERE, 'splash-dark.png'), optimize=True)
    print('wrote icon-only, icon-foreground, icon-background, splash, splash-dark')
