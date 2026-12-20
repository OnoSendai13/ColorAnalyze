#!/usr/bin/env python3
# scripts/generate-icons.py
#
# Genere les icones de l'app ColorAnalyze a partir d'un logo vectoriel unique
# (roue chromatique RGB + palette de couleurs), en coherence avec le theme
# sombre de l'application (lib/theme.js) et avec la roue reelle de l'app
# (components/ColorWheel.js : modele RGB, rouge en haut, vert en bas a droite,
# bleu en bas a gauche).
#
# Sorties :
#   assets/icon.png                    1024x1024  icone principale (iOS/Android)
#   assets/android-icon-foreground.png 1024x1024  couche avant (adaptive icon)
#   assets/android-icon-background.png 1024x1024  fond de l'adaptive icon
#   assets/android-icon-monochrome.png 1024x1024  variante monochrome (Android 13+)
#   assets/favicon.png                 96x96     favicon web
#   assets/splash-icon.png             1024x1024  splash screen
#
# Usage : python scripts/generate-icons.py
#
# Aucune dependance externe hors Pillow + NumPy.

import math
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, "assets")

# --- Palette (coherente avec lib/theme.js) -------------------------------
BG_INNER = (0x16, 0x1A, 0x22)   # centre du fond, legerement bleute
BG_OUTER = (0x09, 0x0B, 0x0F)   # bords du fond
DISC = (0x14, 0x18, 0x20)       # disque central
RIM = (0x25, 0x2A, 0x34)

# Les quatre echantillons de palette au centre de la roue.
# Le corail est volontairement pousse vers le rose : a 48 px, un rouge-orange
# et un orange se confondent, un rose et un ambre restent separables.
# Les decalages (0.112) placent les carres sur une grille 2x2 avec une
# gouttiere proportionnelle a leur taille.
CHIPS = [
    ((0xFF, 0x5C, 0x7A), (-1, -1)),  # rose corail
    ((0xFF, 0xB0, 0x20), (1, -1)),   # ambre
    ((0x2E, 0xD3, 0xB7), (-1, 1)),   # turquoise
    ((0x7C, 0x5C, 0xFF), (1, 1)),    # violet (accent de l'app)
]

MASTER = 2048  # supersampling 2x sur la sortie 1024


# ---------------------------------------------------------------- helpers
def hsv_to_rgb(h_deg, s, v):
    """h_deg : tableau de teintes en degres. s, v : scalaires 0..1."""
    h = np.mod(h_deg, 360.0) / 60.0
    i = h.astype(np.int32)
    f = h - i
    p = v * (1.0 - s)
    q = v * (1.0 - s * f)
    t = v * (1.0 - s * (1.0 - f))
    r = np.select([i == 0, i == 1, i == 2, i == 3, i == 4, i == 5],
                  [v, q, p, p, t, v])
    g = np.select([i == 0, i == 1, i == 2, i == 3, i == 4, i == 5],
                  [t, v, v, q, p, p])
    b = np.select([i == 0, i == 1, i == 2, i == 3, i == 4, i == 5],
                  [p, p, t, v, v, q])
    return np.stack([r, g, b], axis=-1)


def background(size):
    """Degrade radial sombre + vignette."""
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    c = (size - 1) / 2.0
    dx = (xx - c) / c
    dy = (yy - c) / c
    d = np.sqrt(dx * dx + dy * dy) / math.sqrt(2.0)

    t = np.clip(d, 0, 1)[..., None]
    inner = np.array(BG_INNER, dtype=np.float32)
    outer = np.array(BG_OUTER, dtype=np.float32)
    rgb = inner * (1 - t) + outer * t

    # vignette leger pour asseoir le logo
    rgb *= (1.0 - 0.22 * np.clip(d - 0.55, 0, 1) * 2.0)[..., None]
    return np.clip(rgb, 0, 255).astype(np.uint8)


def wheel_ring(size, r_inner, r_outer, monochrome=False):
    """Anneau chromatique RGB : rouge en haut, vert en bas-droite, bleu en bas-gauche.

    En mode monochrome, l'anneau devient une silhouette d'une seule couleur
    (variante thematique Android 13+) : on garde la forme, on jette la couleur.
    """
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    c = (size - 1) / 2.0
    dx = xx - c
    dy = yy - c
    r = np.sqrt(dx * dx + dy * dy)

    # Convention de l'app : angle 0 en haut, sens horaire.
    angle = np.degrees(np.arctan2(dx, -dy)) % 360.0

    if monochrome:
        rgb = np.ones((size, size, 3), dtype=np.float32)
    else:
        rgb = hsv_to_rgb(angle, 0.90, 1.0)

        # Eclairage : source en haut a gauche.
        light = np.clip(1.0 + 0.24 * (-(dx + dy)) / (np.maximum(r, 1.0) * 1.4142), 0.70, 1.16)
        rgb = np.clip(rgb * light[..., None], 0, 1)

        # Assombrissement des bords de l'anneau (donne du relief).
        span = max(r_outer - r_inner, 1.0)
        edge_out = np.clip((r - (r_outer - 0.013 * size)) / (0.013 * size), 0, 1)
        edge_in = np.clip(((r_inner + 0.011 * size) - r) / (0.011 * size), 0, 1)
        rgb *= (1.0 - 0.30 * edge_out)[..., None]
        rgb *= (1.0 - 0.16 * edge_in)[..., None]

        # Reflet speculaire discret sur le bord haut-gauche.
        hl = np.clip(1.0 - np.sqrt((dx + 0.30 * size) ** 2 + (dy + 0.34 * size) ** 2) / (0.30 * size), 0, 1)
        rgb += (hl ** 2.2)[..., None] * np.array([0.55, 0.58, 0.62]) * 0.30

    alpha = ((r >= r_inner) & (r <= r_outer)).astype(np.float32)

    # Anticrenelage du bord de l'anneau.
    px = 1.6
    a_out = np.clip((r_outer + px - r) / (2 * px), 0, 1)
    a_in = np.clip((r - (r_inner - px)) / (2 * px), 0, 1)
    alpha = np.clip(np.minimum(a_out, a_in), 0, 1)

    rgba = np.zeros((size, size, 4), dtype=np.uint8)
    rgba[..., :3] = np.clip(rgb * 255, 0, 255).astype(np.uint8)
    rgba[..., 3] = (alpha * 255).astype(np.uint8)
    return rgba


def center_disc(size, radius):
    """Disque central sombre, legerement plus clair au centre."""
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    c = (size - 1) / 2.0
    r = np.sqrt((xx - c) ** 2 + (yy - c) ** 2)

    t = np.clip(r / max(radius, 1.0), 0, 1)[..., None]
    base = np.array(DISC, dtype=np.float32)
    edge = np.array(RIM, dtype=np.float32)
    rgb = base * (1 - t) + edge * t

    px = 1.6
    alpha = np.clip((radius + px - r) / (2 * px), 0, 1)
    # Ombre portee de l'anneau sur le disque.
    shadow = np.clip((r - radius * 0.72) / (radius * 0.28), 0, 1)
    rgb *= (1.0 - 0.30 * shadow)[..., None]

    rgba = np.zeros((size, size, 4), dtype=np.uint8)
    rgba[..., :3] = np.clip(rgb, 0, 255).astype(np.uint8)
    rgba[..., 3] = (alpha * 255).astype(np.uint8)
    return rgba


def chip_cluster(size, scale, r_inner, monochrome=False):
    """Les quatre echantillons de palette, en carres arrondis legerement pivotes.

    La geometrie est deduite du rayon interne du disque : les carres restent
    dans le disque et la gouttiere entre eux reste visible meme a 32 px
    (des carres qui se touchent fusionnent en une masse multicolore).
    """
    S = size
    side = int(0.150 * S * scale)
    radius = int(side * 0.28)
    cx = S / 2.0
    cy = S / 2.0

    # Grille 2x2 pivotote de -9 degres pour la dynamise.
    angle = math.radians(-9)
    ca, sa = math.cos(angle), math.sin(angle)

    # Distance du centre du disque au centre d'une pastille (en pixels).
    # Elle doit rester telle que le coin le plus eloigne de la pastille
    # touche le bord du disque, et que la gouttiere entre deux pastilles
    # reste visible (sinon elles fusionnent a petite taille).
    reach = (side / 2.0) * math.sqrt(2.0)
    max_off = r_inner * scale * 0.94 - reach
    min_off = side * 0.62  # au-dela, les pastilles se touchent
    off = max(min_off, max_off)
    if off < min_off:
        # Le disque est trop petit pour 4 pastilles bien espacees :
        # on reduit la pastille plutot que de la faire chevaucher.
        side = int(off / 0.62 / 2 * 2)
        radius = int(side * 0.28)
        reach = (side / 2.0) * math.sqrt(2.0)
        off = r_inner * scale * 0.94 - reach

    layer = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)

    for color, (ox, oy) in CHIPS:
        px = ox * off
        py = oy * off
        rx = px * ca - py * sa
        ry = px * sa + py * ca
        x0 = cx + rx - side / 2.0
        y0 = cy + ry - side / 2.0
        x1 = x0 + side
        y1 = y0 + side
        fill = (255, 255, 255, 255) if monochrome else tuple(color) + (255,)
        draw.rounded_rectangle([x0, y0, x1, y1], radius=radius, fill=fill)

    return layer


def build_logo(size, scale=1.0, monochrome=False, with_background=True):
    """Compose le logo complet. with_background=False -> fond transparent.

    En mode monochrome, le disque central est CREUSE (transparent) : la
    silhouette reste lisible (anneau + 4 echantillons) au lieu de devenir un
    disque plein qui masquerait tout. Android 13+ recolore cette couche.
    """
    S = size
    r_outer = 0.400 * S * scale
    r_inner = 0.276 * S * scale

    if with_background:
        base = Image.fromarray(background(S), "RGB").convert("RGBA")
    else:
        base = Image.new("RGBA", (S, S), (0, 0, 0, 0))

    ring = Image.fromarray(wheel_ring(S, r_inner, r_outer, monochrome=monochrome), "RGBA")

    if not monochrome:
        # Ombre portee de la roue sur le fond (donne du relief).
        ring_shadow = ring.split()[3].filter(ImageFilter.GaussianBlur(radius=max(3, int(0.022 * S))))
        shadow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        shadow.putalpha(ring_shadow.point(lambda v: int(v * 0.42)))
        shadow = Image.composite(Image.new("RGBA", (S, S), (0, 0, 0, 255)), shadow, shadow.split()[3])
        base = Image.alpha_composite(base, shadow)

    base = Image.alpha_composite(base, ring)

    if monochrome:
        # Disque central creux : on ne garde que les 4 echantillons.
        disc = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    else:
        disc = Image.fromarray(center_disc(S, r_inner), "RGBA")
    base = Image.alpha_composite(base, disc)

    chips = chip_cluster(S, scale, r_inner, monochrome=monochrome)
    if not monochrome:
        # Ombre douce sous le groupe de pastilles.
        chips_alpha = chips.split()[3].filter(ImageFilter.GaussianBlur(radius=max(2, int(0.010 * S))))
        chip_shadow = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        chip_shadow.putalpha(chips_alpha.point(lambda v: int(v * 0.50)))
        chip_shadow = Image.composite(
            Image.new("RGBA", (S, S), (0, 0, 0, 255)), chip_shadow, chip_shadow.split()[3]
        )
        base = Image.alpha_composite(base, chip_shadow)

    base = Image.alpha_composite(base, chips)

    return base


def save(img, name, size=None):
    out = img
    if size is not None and img.size[0] != size:
        out = img.resize((size, size), Image.Resampling.LANCZOS)
    path = os.path.join(ASSETS, name)
    out.save(path, "PNG", optimize=True)
    print(f"[OK] {name} {out.size[0]}x{out.size[1]}  {os.path.getsize(path)/1024:.1f} Ko")


def main():
    os.makedirs(ASSETS, exist_ok=True)

    # Icone principale : fond + logo plein.
    logo = build_logo(MASTER, scale=1.0, monochrome=False, with_background=True)
    save(logo, "icon.png", 1024)

    # Adaptive icon : le logo doit tenir dans la zone sure (66 dp central sur
    # 108 dp, soit 61% du diametre). 0.72 donne un anneau de ~58% : lisible
    # sur un launcher et jamais rogne par le masque.
    fg = build_logo(MASTER, scale=0.72, monochrome=False, with_background=False)
    save(fg, "android-icon-foreground.png", 1024)

    # Fond de l'adaptive icon (le logo est deja sur fond transparent).
    bg = Image.fromarray(background(MASTER), "RGB").convert("RGBA")
    save(bg, "android-icon-background.png", 1024)

    # Variante monochrome (thematique Android) : silhouette blanche.
    mono = build_logo(MASTER, scale=0.72, monochrome=True, with_background=False)
    save(mono, "android-icon-monochrome.png", 1024)

    # Favicon web.
    fav = build_logo(512, scale=1.0, monochrome=False, with_background=True)
    save(fav, "favicon.png", 96)

    # Splash : logo seul sur fond transparent.
    splash = build_logo(MASTER, scale=0.58, monochrome=False, with_background=False)
    save(splash, "splash-icon.png", 1024)

    print("\nToutes les icones ont ete generees.")


if __name__ == "__main__":
    main()
