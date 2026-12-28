"""Builds the tile faces that have no painting yet, using pieces of the painted ones.

Dots reuse the five medallions, Bams reuse the bamboo stalk, Craks keep the painted
character and corners, and Winds keep the painted compass. The numerals and the letters
N, W and S are shaped with Fraunces (SIL Open Font License) and coloured with the paint
measured from the original "5" and "E".

  python3 tools/compose_tiles.py            all 27 faces
  python3 tools/compose_tiles.py bam_7      only the faces named

A real painting always wins: save it over the PNG and don't name that face again.
Needs pillow, numpy, scipy, fonttools, brotli.
"""
import io
import sys
from functools import lru_cache
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as nd
from fontTools.ttLib import TTFont
from slice_art import ROOT, OUT, load, save, cutout

FONT = ROOT / 'node_modules/@fontsource-variable/fraunces/files/fraunces-latin-full-normal.woff2'
W, H, SS = 308, 396, 4
CX, CY = 140, 187  # centre of the tile's face
SHEET = load('tiles_sheet')
PAPER = np.median(SHEET[:40].reshape(-1, 3), axis=0)


def tile(col, row):
    x, y = [200, 635, 1069, 1504][col], [115, 573, 1031][row]
    return SHEET[y:y + H, x:x + W].copy()


FRAME, BAM1, DOT5, CRAK5, EAST, BLANK = tile(1, 0), tile(2, 0), tile(3, 0), tile(0, 1), tile(1, 1), tile(1, 2)


def erase(img, mask):
    """Fills the mask with bare tile, shifted to match the shading around it."""
    bare = np.abs(img - BLANK).max(axis=2) < 22
    keep = (nd.binary_erosion(bare, iterations=2) & ~nd.binary_dilation(mask, iterations=4)).astype(np.float32)
    keep[:, 262:] = keep[345:] = keep[:, :14] = keep[:14] = 0
    diff = np.dstack([nd.gaussian_filter((img - BLANK)[..., c] * keep, 14) for c in range(3)])
    fill = BLANK + diff / np.maximum(nd.gaussian_filter(keep, 14), 1e-4)[..., None]
    a = nd.gaussian_filter(nd.binary_dilation(mask, iterations=3).astype(np.float32), 1.2)[..., None]
    return img * (1 - a) + fill * a


def upscale(arr):
    return nd.zoom(arr, (SS, SS) + (1,) * (arr.ndim - 2), order=3, mode='nearest', grid_mode=True)


def element(rgb, mask, soft=.35):
    """A cut-out piece at SS times the painted size, from a mask at that size.
    Colour is spread past its edge so no paper fringe shows."""
    near = nd.distance_transform_edt(~nd.binary_erosion(mask, iterations=SS // 2), return_distances=False, return_indices=True)
    alpha = nd.gaussian_filter(mask.astype(np.float32), soft * SS) * 255
    return Image.fromarray(np.clip(np.dstack([rgb[near[0], near[1]], alpha]), 0, 255).astype(np.uint8))


def place(img, el, dx, dy, scale=1.0, turn=0.0, widen=1.0):
    """Composites a piece (made at SS size) centred at (dx, dy) from the middle of the face."""
    big = el.resize((round(el.width * scale * widen), round(el.height * scale)), Image.LANCZOS)
    if turn:
        big = big.rotate(turn, Image.BICUBIC, expand=True)
    left, top = (CX + dx) * SS - big.width / 2, (CY + dy) * SS - big.height / 2
    x, y = int(left // SS) - 1, int(top // SS) - 1
    w, h = big.width // SS + 4, big.height // SS + 4
    layer = Image.new('RGBA', (w * SS, h * SS))
    layer.paste(big, (round(left) - x * SS, round(top) - y * SS))
    layer = np.asarray(layer.resize((w, h), Image.LANCZOS)).astype(np.float32)
    a = layer[..., 3:] / 255
    out = img.copy()
    out[y:y + h, x:x + w] = img[y:y + h, x:x + w] * (1 - a) + layer[..., :3] * a
    return out


# ---- Dots ----

@lru_cache
def medallion(cx, cy):
    pad = 50
    crop = upscale(DOT5[cy - pad:cy + pad + 1, cx - pad:cx + pad + 1])
    c = np.arange(len(crop)) / SS - pad - .5 + .5 / SS
    return element(crop, np.hypot(c[:, None], c[None]) < 46)


DOTS = {
    1: [('B', 0, 0, 2.15), ('R', 0, 0, .98)],
    2: [('G', 0, -76, 1.3), ('B', 0, 76, 1.3)],
    3: [('B', -62, -96, 1), ('R', 0, 0, 1), ('G', 62, 96, 1)],
    4: [('B', -60, -88, 1), ('G', 60, -88, 1), ('G', -60, 88, 1), ('B', 60, 88, 1)],
    6: [('G', x, -103, .95) for x in (-54, 54)] + [('R', x, y, .95) for y in (0, 103) for x in (-54, 54)],
    7: [('B', -72, -121, .7), ('R', 0, -93, .7), ('G', 72, -65, .7)] + [('R', x, y, .74) for y in (34, 113) for x in (-43, 43)],
    8: [('B', x, y, .78) for y in (-115.5, -38.5, 38.5, 115.5) for x in (-46, 46)],
    9: [(c, x, y, .8) for c, y in (('B', -100), ('R', 0), ('G', 100)) for x in (-78, 0, 78)],
}


def dot(n):
    face = np.zeros((H, W), bool)
    face[36:340, 22:258] = True
    img = erase(DOT5, face)
    kinds = {'B': medallion(81, 98), 'G': medallion(200, 98), 'R': medallion(140, 187)}
    for kind, x, y, s in DOTS[n]:
        img = place(img, kinds[kind], x, y, s)
    return img


# ---- Bams ----

def segment(poly, lean):
    """One bamboo joint, cut along its outline and stood upright."""
    # The outline was traced on a 4.151x enlargement of the sheet, starting at (1120, 175).
    pts = [(1120 + x / 4.151 - 1069, 175 + y / 4.151 - 115) for x, y in poly]
    x0, y0 = int(min(x for x, _ in pts)) - 6, int(min(y for _, y in pts)) - 6
    x1, y1 = int(max(x for x, _ in pts)) + 7, int(max(y for _, y in pts)) + 7
    crop = BAM1[y0:y1, x0:x1]
    art = upscale(crop)
    area = Image.new('L', art.shape[1::-1])
    ImageDraw.Draw(area).polygon([((x - x0) * SS, (y - y0) * SS) for x, y in pts], fill=1)
    ink = upscale(np.abs(crop - BLANK[y0:y1, x0:x1]).max(axis=2)) > 55
    ink = nd.binary_fill_holes(ink & (np.asarray(area) > 0))
    core = nd.distance_transform_edt(ink) > 14  # rounds off the stems that touch the stalk
    ink = largest(nd.distance_transform_edt(~core) <= 14)
    ys, xs = np.nonzero(ink)
    box = slice(ys.min() - 12, ys.max() + 13), slice(xs.min() - 12, xs.max() + 13)
    el = element(art[box], ink[box]).rotate(lean, Image.BICUBIC, expand=True)
    return el.crop(el.getchannel('A').point(lambda v: 255 * (v > 60)).getbbox())


@lru_cache
def stalk():
    top = segment([(360, 38), (452, 38), (452, 85), (428, 180), (418, 295), (325, 292), (325, 255), (362, 170)], 8)
    low = segment([(280, 555), (380, 557), (372, 650), (361, 822), (268, 818), (268, 780), (282, 700)], 3)
    low = low.resize((top.width, round(low.height * top.width / low.width)), Image.LANCZOS)
    lap = SS  # the joints touch, so one stick reads as one stick
    el = Image.new('RGBA', (top.width, top.height + low.height - lap))
    el.alpha_composite(low, (0, top.height - lap))
    el.alpha_composite(top, (0, 0))
    return el


def recolour(el, ref):
    """Repaints the bamboo with another painted colour, matching light to dark."""
    a = np.asarray(el).astype(np.float32)
    lum = a[..., :3] @ (.3, .59, .11)
    solid = a[..., 3] > 200
    ref = ref[np.argsort(ref @ (.3, .59, .11))]
    q = np.linspace(0, 1, 40)
    target = np.array([ref[int(k * (len(ref) - 1))] for k in q])
    target = nd.gaussian_filter1d(target, 3, axis=0)
    src = np.quantile(lum[solid], q)
    rgb = np.dstack([np.interp(lum, src, target[:, c]) for c in range(3)])
    rgb *= (.55 + .45 * lum / np.median(lum[solid]))[..., None]
    return Image.fromarray(np.clip(np.dstack([rgb, a[..., 3]]), 0, 255).astype(np.uint8))


def grid(kinds, xs, y, s):
    return [(k, x, y, s, 0) for k, x in zip(kinds, xs)]


TWO, THREE = (-76, 76), (-105, 0, 105)  # row centres; the gaps keep sticks easy to count
BAMS = {
    2: grid('G', [0], TWO[0], 1) + grid('B', [0], TWO[1], 1),
    3: grid('G', [0], TWO[0], 1) + grid('GG', [-50, 50], TWO[1], 1),
    4: grid('GB', [-50, 50], TWO[0], 1) + grid('BG', [-50, 50], TWO[1], 1),
    5: grid('GB', [-68, 68], TWO[0], 1) + grid('R', [0], 0, 1) + grid('BG', [-68, 68], TWO[1], 1),
    6: grid('GGG', [-66, 0, 66], TWO[0], 1) + grid('BBB', [-66, 0, 66], TWO[1], 1),
    7: grid('R', [0], THREE[0], .7) + grid('GGG', [-66, 0, 66], THREE[1], .7) + grid('GGG', [-66, 0, 66], THREE[2], .7),
    8: [('G', -88, -76, 1, 0), ('G', -31, -76, .96, 20), ('G', 31, -76, .96, -20), ('G', 88, -76, 1, 0),
        ('B', -88, 76, 1, 0), ('B', -31, 76, .96, -20), ('B', 31, 76, .96, 20), ('B', 88, 76, 1, 0)],
    9: [p for y in THREE for p in grid('GRB', [-68, 0, 68], y, .7)],
}


def paint(img, hue):
    """Pixels of one painted colour: hue is the index of the channel that leads."""
    others = [c for c in range(3) if c != hue]
    return img[(img[..., hue] - img[..., others].max(axis=2)) > 18]


def bam(n):
    face = np.zeros((H, W), bool)
    face[24:346, 18:262] = True
    img = erase(FRAME, face)
    green = stalk()
    kinds = {'G': green, 'R': recolour(green, paint(CRAK5[50:180, 90:185], 0)), 'B': recolour(green, paint(EAST[130:250, 90:190], 2))}
    for kind, x, y, s, turn in BAMS[n]:
        img = place(img, kinds[kind], x, y, s, turn, 1.45 if s < .8 else 1.3)
    return img


# ---- Craks and Winds ----

def glyph(ch, height, max_width, weight, soft):
    font = TTFont(FONT)
    font.flavor = None
    buf = io.BytesIO()
    font.save(buf)
    buf.seek(0)
    f = ImageFont.truetype(buf, 1000)
    axes = {'Weight': weight, 'Optical Size': 60, 'Softness': soft, 'Wonky': 0}
    f.set_variation_by_axes([axes[a['name'].decode()] for a in f.get_variation_axes()])
    x0, y0, x1, y1 = f.getbbox(ch)
    im = Image.new('L', (x1 - x0 + 80, y1 - y0 + 80))
    ImageDraw.Draw(im).text((40 - x0, 40 - y0), ch, font=f, fill=255)
    s = min(height / (y1 - y0), max_width / (x1 - x0)) * SS
    im = im.resize((round(im.width * s), round(height * SS / (y1 - y0) * im.height)), Image.LANCZOS)
    return np.asarray(im) > 127


def painted(shape, art, ink):
    """Colours a shape the way the painted glyph is coloured from its edge inwards."""
    depth = nd.distance_transform_edt(ink)
    bins = np.arange(1, 9)
    prof = np.array([art[ink & (np.abs(depth - b) < .75)].mean(axis=0) for b in bins])
    d = nd.distance_transform_edt(shape) / SS
    rgb = np.dstack([np.interp(d + .5, bins, prof[:, c]) for c in range(3)])
    # Brush texture: what is left of the painted glyph once that edge shading is removed.
    smooth = np.dstack([np.interp(depth, bins, prof[:, c]) for c in range(3)])
    rest = np.where((depth > 3)[..., None], art - smooth, 0).mean(axis=2)
    ys, xs = np.nonzero(depth > 3)
    grain = rest[ys.min():ys.max(), xs.min():xs.max()]
    grain = np.pad(grain, ((0, grain.shape[0]), (0, grain.shape[1])), 'symmetric')
    grain = np.tile(nd.zoom(grain, SS, order=1), (2, 2))[:shape.shape[0], :shape.shape[1]]
    rgb = rgb + (grain * np.clip(d / 3, 0, 1))[..., None]
    alpha = nd.gaussian_filter(shape.astype(np.float32), .5 * SS) * 255
    return Image.fromarray(np.clip(np.dstack([rgb, alpha]), 0, 255).astype(np.uint8))


def largest(mask):
    lab, n = nd.label(mask)
    return lab == 1 + int(np.argmax(nd.sum(mask, lab, range(1, n + 1))))


def crak(n):
    ink = np.zeros((H, W), bool)
    ink[45:182, 85:190] = (CRAK5[45:182, 85:190, 0] - CRAK5[45:182, 85:190, 2]) > 60
    ink = nd.binary_fill_holes(largest(ink))
    ys, xs = np.nonzero(ink)
    el = painted(glyph(str(n), ys.max() - ys.min() + 1, 100, 560, 40), CRAK5, ink)
    img = erase(CRAK5, nd.binary_dilation(ink, iterations=2))
    return place(img, el, (xs.min() + xs.max()) / 2 - CX, (ys.min() + ys.max()) / 2 - CY)


def wind(ch):
    ink = np.zeros((H, W), bool)
    ink[125:252, 85:195] = (EAST[125:252, 85:195] @ (.3, .59, .11)) < 140
    ink = largest(ink)
    ys, xs = np.nonzero(ink)
    shape = glyph(ch, ys.max() - ys.min() + 1, 122 if ch == 'W' else 96, 680, 40)
    el = painted(shape, EAST, ink)
    cx, cy = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2
    gone = nd.binary_dilation(ink, iterations=2)
    halo = np.zeros((H, W), bool)  # bare tile around the new letter, as the painted E has
    hh, hw = el.height / SS / 2 - 4, el.width / SS / 2 - 2
    if ch != 'S':
        halo[int(cy - hh):int(cy + hh), int(cx - hw):int(cx + hw)] = True
    return place(erase(EAST, gone | halo), el, cx - CX, cy - CY)


MAKE = {f'dot_{n}': (dot, n) for n in DOTS}
MAKE |= {f'bam_{n}': (bam, n) for n in BAMS}
MAKE |= {f'crak_{n}': (crak, n) for n in (1, 2, 3, 4, 6, 7, 8, 9)}
MAKE |= {f'wind_{c.lower()}': (wind, c) for c in 'NWS'}



def build(name):
    make, arg = MAKE[name]
    save(cutout(make(arg), PAPER, 9), OUT / f'tiles/{name}.png', (int(W * .86), int(H * .86)), optimize=True)


if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor
    with ProcessPoolExecutor(3) as ex:
        list(ex.map(build, sys.argv[1:] or MAKE, chunksize=3))
