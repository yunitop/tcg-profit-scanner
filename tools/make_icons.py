#!/usr/bin/env python3
"""Generate the extension icons (16/48/128 PNG) — Full Art Hunter dark + gold/purple card + green DEAL dot."""
import os
from PIL import Image, ImageDraw, ImageFilter

S = 1024  # supersampled canvas
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "icons")
os.makedirs(OUT, exist_ok=True)


def gradient(size, c1, c2, direction="diag"):
    w, h = size
    img = Image.new("RGB", (w, h))
    px = img.load()
    for y in range(h):
        for x in range(w):
            if direction == "diag":
                t = (x / max(1, w - 1) + y / max(1, h - 1)) / 2
            elif direction == "v":
                t = y / max(1, h - 1)
            else:
                t = x / max(1, w - 1)
            px[x, y] = tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(3))
    return img


def rounded_mask(size, radius):
    mask = Image.new("L", size, 0)
    d = ImageDraw.Draw(mask)
    d.rounded_rectangle([0, 0, size[0] - 1, size[1] - 1], radius=radius, fill=255)
    return mask


def card_layer(size, box, radius, grad_top, grad_bottom, angle=0):
    layer = Image.new("RGBA", size, (0, 0, 0, 0))
    w, h = box[2] - box[0], box[3] - box[1]
    g = gradient((w, h), grad_top, grad_bottom, "diag").convert("RGBA")
    m = rounded_mask((w, h), radius)
    g.putalpha(m)
    layer.paste(g, (box[0], box[1]))
    if angle:
        layer = layer.rotate(angle, resample=Image.BICUBIC, center=(box[0] + w // 2, box[1] + h // 2))
    return layer


def build():
    # Background: deep ink rounded square
    bg = gradient((S, S), (28, 21, 48), (11, 9, 18), "diag").convert("RGBA")
    bg.putalpha(rounded_mask((S, S), int(S * 0.22)))

    # Back card (purple, tilted)
    back = card_layer((S, S), (int(S * 0.40), int(S * 0.10), int(S * 0.86), int(S * 0.72)), int(S * 0.065),
                      (167, 139, 250), (91, 33, 182), angle=11)

    # Front card (gold)
    front = card_layer((S, S), (int(S * 0.16), int(S * 0.13), int(S * 0.68), int(S * 0.83)), int(S * 0.065),
                       (255, 224, 138), (217, 154, 30), angle=-3)

    canvas = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    canvas.alpha_composite(bg)
    canvas.alpha_composite(back)
    canvas.alpha_composite(front)

    d = ImageDraw.Draw(canvas)
    # dark art window
    d.rounded_rectangle([int(S * 0.22), int(S * 0.20), int(S * 0.62), int(S * 0.55)], radius=int(S * 0.045), fill=(20, 16, 33, 255))
    # purple orb in the window
    cx, cy, r = int(S * 0.42), int(S * 0.375), int(S * 0.095)
    d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(124, 58, 237, 255))
    d.ellipse([cx - int(r * 0.62), cy - int(r * 0.78), cx - int(r * 0.12), cy - int(r * 0.30)], fill=(196, 181, 253, 255))
    # stripe on the card
    d.rounded_rectangle([int(S * 0.24), int(S * 0.63), int(S * 0.58), int(S * 0.665)], radius=int(S * 0.016), fill=(20, 16, 33, 255))
    d.rounded_rectangle([int(S * 0.24), int(S * 0.70), int(S * 0.46), int(S * 0.73)], radius=int(S * 0.014), fill=(20, 16, 33, 170))

    # green DEAL dot (bottom-right, with white ring + glow)
    gx, gy, gr = int(S * 0.76), int(S * 0.775), int(S * 0.135)
    glow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([gx - gr - 10, gy - gr - 10, gx + gr + 10, gy + gr + 10], fill=(22, 163, 74, 170))
    glow = glow.filter(ImageFilter.GaussianBlur(18))
    canvas.alpha_composite(glow)
    d = ImageDraw.Draw(canvas)
    d.ellipse([gx - gr, gy - gr, gx + gr, gy + gr], fill=(255, 255, 255, 255))
    d.ellipse([gx - gr + int(S * 0.022), gy - gr + int(S * 0.022), gx + gr - int(S * 0.022), gy + gr - int(S * 0.022)], fill=(22, 163, 74, 255))
    # check mark
    w = int(S * 0.026)
    d.line([(gx - int(gr * 0.42), gy + int(gr * 0.02)), (gx - int(gr * 0.10), gy + int(gr * 0.32))], fill=(255, 255, 255, 255), width=w, joint="curve")
    d.line([(gx - int(gr * 0.10), gy + int(gr * 0.32)), (gx + int(gr * 0.46), gy - int(gr * 0.30))], fill=(255, 255, 255, 255), width=w, joint="curve")

    # small sparkle top-right
    sx, sy = int(S * 0.79), int(S * 0.19)
    sr = int(S * 0.045)
    d.polygon([(sx, sy - sr), (sx + sr * 0.28, sy - sr * 0.28), (sx + sr, sy), (sx + sr * 0.28, sy + sr * 0.28),
               (sx, sy + sr), (sx - sr * 0.28, sy + sr * 0.28), (sx - sr, sy), (sx - sr * 0.28, sy - sr * 0.28)], fill=(255, 224, 138, 255))

    for size in (128, 48, 16):
        out = canvas.resize((size, size), Image.LANCZOS)
        out.save(os.path.join(OUT, f"icon{size}.png"))
        print("wrote", os.path.join(OUT, f"icon{size}.png"))


if __name__ == "__main__":
    build()
