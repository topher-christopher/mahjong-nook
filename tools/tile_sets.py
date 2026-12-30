"""Cuts each extra tile design in art/source/tiles_<set>.jpg into a full set of 36 faces.

Nine faces come straight from the sheet. The other 27 are put together from pieces of the same
sheet, the way compose_tiles.py does it for the first set.

  python3 tools/tile_sets.py                   every set
  python3 tools/tile_sets.py jade marble       only these sets
  python3 tools/tile_sets.py jade:bam_7        only this face

Watercolour sheets (porcelain, blossom) are painted like the first set. The others are enamel:
every shape has a gold rim, and the bamboo sticks all come from the marble sheet, repainted
in each set's own colours. Needs pillow, numpy, scipy, fonttools, brotli.
"""
import sys
from functools import lru_cache
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
from slice_art import OUT, load, save
import compose_tiles as first
from compose_tiles import BAMS, CX, CY, DOTS, H, SS, W, element, glyph, largest, painted, upscale

SETS = ['porcelain', 'blossom', 'jade', 'wisteria', 'moonlight', 'marble', 'red']
WATER = {'porcelain', 'blossom'}
DARK = {'jade', 'moonlight', 'marble', 'red'}
CELLS = {'bam_1': (2, 0), 'dot_5': (3, 0), 'crak_5': (0, 1), 'wind_e': (1, 1), 'dragon_red': (2, 1), 'dragon_green': (3, 1),
         'dragon_soap': (0, 2), 'blank': (1, 2), 'flower': (2, 2), 'joker': (3, 2), 'tile_frame': (1, 0)}
PAINTED = [n for n in CELLS if n not in ('blank', 'tile_frame')]
MADE = [f'dot_{n}' for n in DOTS] + [f'bam_{n}' for n in BAMS] + [f'crak_{n}' for n in (1, 2, 3, 4, 6, 7, 8, 9)] + ['wind_n', 'wind_w', 'wind_s']
LUM = np.array([.3, .59, .11])


@lru_cache
def sheet(name):
    return load(f'tiles_{name}')


@lru_cache
def cell(name, face):
    col, row = CELLS[face]
    x, y = [200, 635, 1069, 1504][col], [115, 573, 1031][row]
    return sheet(name)[y:y + H, x:x + W].copy()


@lru_cache
def outline(name, face):
    """The tile's outline. Every tile has a dark rim, which tells it apart from the soft shadow on the paper."""
    paper = np.median(sheet(name)[:40].reshape(-1, 3), axis=0)
    rim = np.abs(cell(name, face) - paper).max(axis=2) > 72
    solid = largest(nd.binary_opening(nd.binary_fill_holes(nd.binary_closing(rim, iterations=2)), iterations=3))
    even = nd.gaussian_filter(solid.astype(np.float32), 1.5)
    return np.clip((even - .5) * 3 + .35, 0, 1) * 255


@lru_cache
def bare(name):
    """The blank tile, without marble veins or gold dust."""
    img = cell(name, 'blank')
    if name in WATER:
        return img
    smooth = np.dstack([nd.median_filter(img[..., c], 25) for c in range(3)])
    vein = nd.binary_dilation(np.abs(img - smooth).max(axis=2) > 14, iterations=2)
    vein[:, :22] = vein[:, 258:] = vein[:22] = vein[350:] = False
    a = nd.gaussian_filter(vein.astype(np.float32), 1)[..., None]
    return img * (1 - a) + smooth * a


def erase(name, img, mask, grow=3):
    """Fills the mask with bare tile, shifted to match the shading around it."""
    clean = bare(name)
    keep = nd.binary_erosion(np.abs(img - clean).max(axis=2) < 22, iterations=2)
    keep = (keep & ~nd.binary_dilation(mask, iterations=grow + 1)).astype(np.float32)
    keep[:, 258:] = keep[345:] = keep[:, :18] = keep[:18] = 0
    diff = np.dstack([nd.gaussian_filter((img - clean)[..., c] * keep, 14) for c in range(3)])
    fill = clean + diff / np.maximum(nd.gaussian_filter(keep, 14), 1e-4)[..., None]
    a = nd.gaussian_filter(nd.binary_dilation(mask, iterations=grow).astype(np.float32), 1.2)[..., None]
    return img * (1 - a) + fill * a


def empty(name, source):
    """A tile with nothing on it. The watercolour blanks have no coloured back, so those start from a painted face."""
    if name not in WATER:
        return cell(name, 'blank')
    face = np.zeros((H, W), bool)
    face[24:346, 18:262] = True
    return erase(name, cell(name, source), face)


def put(name, img, el, dx, dy, scale=1.0, turn=0.0, widen=1.0):
    """Places a piece (made at SS size) centred at (dx, dy) from the middle of the face.
    Enamel sits proud of the tile, so it gets the small shadow the painted pieces have."""
    big = el.resize((round(el.width * scale * widen), round(el.height * scale)), Image.LANCZOS)
    if turn:
        big = big.rotate(turn, Image.BICUBIC, expand=True)
    pad = 8  # room for the shadow
    left, top = (CX + dx) * SS - big.width / 2, (CY + dy) * SS - big.height / 2
    x, y = int(left // SS) - pad, int(top // SS) - pad
    w, h = big.width // SS + 2 * pad + 2, big.height // SS + 2 * pad + 2
    layer = Image.new('RGBA', (w * SS, h * SS))
    layer.paste(big, (round(left) - x * SS, round(top) - y * SS))
    layer = np.asarray(layer.resize((w, h), Image.LANCZOS)).astype(np.float32)
    # Only the part that lands on the tile.
    cut = slice(max(0, -y), min(h, H - y)), slice(max(0, -x), min(w, W - x))
    spot = slice(y + cut[0].start, y + cut[0].stop), slice(x + cut[1].start, x + cut[1].stop)
    out = img.copy()
    if name not in WATER:
        shade = nd.shift(nd.gaussian_filter(layer[..., 3] / 255, 1.3), (1.6, 1), order=1)[cut][..., None] * .42
        out[spot] = out[spot] * (1 - shade * .75)
    a = layer[cut][..., 3:] / 255
    out[spot] = out[spot] * (1 - a) + layer[cut][..., :3] * a
    return out


def ink_in(name, img, y0, y1, x0, x1, tol=48):
    """The painted shape inside a box, with any vein that touches it trimmed off."""
    ink = np.zeros((H, W), bool)
    ink[y0:y1, x0:x1] = np.abs(img - bare(name)).max(axis=2)[y0:y1, x0:x1] > tol
    ink = nd.binary_fill_holes(ink) if name in WATER else ink
    body = largest(nd.binary_opening(ink, iterations=2))
    return ink & nd.binary_dilation(body, iterations=4)


# ---- Dots ----

@lru_cache
def medallion(name, cx, cy):
    pad = 52
    crop = upscale(cell(name, 'dot_5')[cy - pad:cy + pad + 1, cx - pad:cx + pad + 1])
    c = np.arange(len(crop)) / SS - pad - .5 + .5 / SS
    return element(crop, np.hypot(c[:, None], c[None]) < (46 if name in WATER else 47))


def dot(name, n):
    img = empty(name, 'dot_5')
    kinds = {'B': medallion(name, 81, 98), 'G': medallion(name, 200, 98), 'R': medallion(name, 140, 187)}
    for kind, x, y, s in DOTS[n]:
        img = put(name, img, kinds[kind], x, y, s)
    return img


# ---- Bams ----

def joint(name, poly, lean):
    """Part of a painted bamboo stalk, cut inside a rough outline and stood upright."""
    img = cell(name, 'bam_1')
    x0, y0 = min(x for x, _ in poly) - 6, min(y for _, y in poly) - 6
    x1, y1 = max(x for x, _ in poly) + 7, max(y for _, y in poly) + 7
    art = upscale(img[y0:y1, x0:x1])
    area = Image.new('L', art.shape[1::-1])
    ImageDraw.Draw(area).polygon([((x - x0) * SS, (y - y0) * SS) for x, y in poly], fill=1)
    ink = upscale(np.abs(img - bare(name)).max(axis=2)[y0:y1, x0:x1]) > 55
    ink = nd.binary_fill_holes(ink & (np.asarray(area) > 0))
    core = nd.distance_transform_edt(ink) > 14  # rounds off the stems that touch the stalk
    ink = largest(nd.distance_transform_edt(~core) <= 14)
    el = element(art, ink).rotate(lean, Image.BICUBIC, expand=True)
    return el.crop(el.getchannel('A').point(lambda v: 255 * (v > 60)).getbbox())


@lru_cache
def stalk(name):
    source = name if name in WATER else 'marble'
    top = joint(source, *TOP[source])
    low = joint(source, *LOW[source])
    low = low.resize((top.width, round(low.height * top.width / low.width)), Image.LANCZOS)
    el = Image.new('RGBA', (top.width, top.height + low.height - SS))
    el.alpha_composite(low, (0, top.height - SS))
    el.alpha_composite(top, (0, 0))
    return el


# Rough outlines on the 308 x 396 tile, and how far each stalk leans.
TOP = {n: ([(134, 66), (161, 66), (161, 82), (155, 104), (151, 133), (128, 133), (128, 122), (138, 100)], 8) for n in WATER}
LOW = {n: ([(116, 194), (143, 194), (141, 218), (137, 261), (113, 261), (113, 250), (117, 226)], 3) for n in WATER}
TOP['marble'] = ([(60, 101), (81, 101), (84, 161), (64, 161)], -4)
LOW['marble'] = ([(65, 163), (87, 163), (90, 221), (69, 221)], -4)


def palette(name, hue):
    """Pixels of one of the set's own colours."""
    def lead(img, h, by):
        return img[(img[..., h] - img[..., [c for c in range(3) if c != h]].max(axis=2)) > by]
    if hue == 'G':
        img = cell(name, 'dragon_green')[80:300, 30:250]
        px = img[(img[..., 1] - img[..., 0]) > (18 if name in WATER else 60)]
    elif hue == 'R':
        px = lead(cell(name, 'dragon_red')[65:315, 45:235], 0, 60 if name != 'red' else 100)
        px = px[px[:, 1] - px[:, 2] < 45]  # leaves the gold rim out
    elif name in WATER:
        px = lead(cell(name, 'wind_e')[130:250, 90:190], 2, 12)
    else:
        px = lead(cell(name, 'dot_5')[52:144, 35:127], 2, 30)
    return px


def recolour(name, el, hue):
    """Repaints the bamboo with one of the set's colours, matching light to dark and leaving gold alone."""
    a = np.asarray(el).astype(np.float32)
    rgb, lum = a[..., :3], a[..., :3] @ LUM
    core = np.ones(lum.shape, np.float32)
    if name not in WATER:
        core = nd.gaussian_filter(((rgb[..., 1] - rgb[..., 0]) > 12).astype(np.float32), .8)
    solid = (a[..., 3] > 200) & (core > .9)
    ref = palette(name, hue)
    ref = ref[np.argsort(ref @ LUM)]
    ref = ref[int(len(ref) * .1):int(len(ref) * .95)]
    q = np.linspace(0, 1, 40)
    target = nd.gaussian_filter1d(np.array([ref[int(k * (len(ref) - 1))] for k in q]), 3, axis=0)
    src = np.quantile(lum[solid], q)
    new = np.dstack([np.interp(lum, src, target[:, c]) for c in range(3)])
    new *= (.55 + .45 * lum / np.median(lum[solid]))[..., None]
    if name in DARK:
        new = 255 - (255 - new) * .78  # brighter, to stand out on a dark face
    out = rgb * (1 - core[..., None]) + new * core[..., None]
    return Image.fromarray(np.clip(np.dstack([out, a[..., 3]]), 0, 255).astype(np.uint8))


@lru_cache
def sticks(name):
    el = stalk(name)
    return {'G': el if name in WATER else recolour(name, el, 'G'), 'R': recolour(name, el, 'R'), 'B': recolour(name, el, 'B')}


def bam(name, n):
    img = empty(name, 'tile_frame')
    kinds = sticks(name)
    fit = first_height() / kinds['G'].height  # the same stick length as the first set
    for kind, x, y, s, turn in BAMS[n]:
        wide = (1.45 if s < .8 else 1.3) * (1 if name in WATER else 1.42)  # enamel sticks are slim, and must read at discard size
        img = put(name, img, kinds[kind], x, y, s * fit, turn, wide)
    return img


@lru_cache
def first_height():
    return first.stalk().height


# ---- Craks and Winds ----

def numeral(name, ch, height, max_width, weight, img, ink):
    shape = glyph(ch, height, max_width, weight, 40)
    if name in WATER:
        return painted(shape, img, ink)
    # Enamel is smooth, so it gets the painted shading from the rim inwards and no brush texture.
    depth, d = nd.distance_transform_edt(ink), nd.distance_transform_edt(shape) / SS
    bins = np.arange(1, 9)
    prof = np.array([np.median(img[ink & (np.abs(depth - b) < .75)], axis=0) for b in bins])
    rgb = np.dstack([np.interp(d + .5, bins, prof[:, c]) for c in range(3)])
    alpha = nd.gaussian_filter(shape.astype(np.float32), .5 * SS) * 255
    return Image.fromarray(np.clip(np.dstack([rgb, alpha]), 0, 255).astype(np.uint8))


def crak(name, n):
    img = cell(name, 'crak_5')
    ink = nd.binary_fill_holes(ink_in(name, img, 45, 184, 85, 190))
    ys, xs = np.nonzero(ink)
    el = numeral(name, str(n), ys.max() - ys.min() + 1, 100, 560, img, ink)
    out = erase(name, img, ink, 5)
    return put(name, out, el, (xs.min() + xs.max()) / 2 - CX, (ys.min() + ys.max()) / 2 - CY)


def wind(name, ch):
    img = cell(name, 'wind_e')
    ink = ink_in(name, img, 130, 252, 93, 189)
    ys, xs = np.nonzero(ink)
    el = numeral(name, ch, ys.max() - ys.min() + 1, 122 if ch == 'W' else 96, 680, img, ink)
    cx, cy = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2
    gone = ink.copy()
    if name in WATER and ch != 'S':  # bare tile around the new letter, as the painted E has
        hh, hw = el.height / SS / 2 - 4, el.width / SS / 2 - 2
        gone[int(cy - hh):int(cy + hh), int(cx - hw):int(cx + hw)] = True
    return put(name, erase(name, img, gone, 4), el, cx - CX, cy - CY)


def make(name, face):
    if face in PAINTED:
        return cell(name, face), face
    kind, n = face.split('_')
    if kind == 'dot':
        return dot(name, int(n)), 'dot_5' if name in WATER else 'blank'
    if kind == 'bam':
        return bam(name, int(n)), 'tile_frame' if name in WATER else 'blank'
    if kind == 'crak':
        return crak(name, int(n)), 'crak_5'
    return wind(name, n.upper()), 'wind_e'


def build(job):
    name, faces = job
    for face in faces:
        rgb, shape = make(name, face)
        save(np.dstack([rgb, outline(name, shape)]), OUT / f'tiles/{name}/{face}.webp', (int(W * .86), int(H * .86)), quality=86, method=4)


if __name__ == '__main__':
    import os
    from concurrent.futures import ProcessPoolExecutor
    jobs = []
    for arg in sys.argv[1:] or SETS:
        name, _, face = arg.partition(':')
        faces = [face] if face else PAINTED + MADE
        jobs += [(name, faces[i::3]) for i in range(3) if faces[i::3]]
    with ProcessPoolExecutor(max(1, min(8, (os.cpu_count() or 2) - 2))) as ex:
        list(ex.map(build, jobs))
