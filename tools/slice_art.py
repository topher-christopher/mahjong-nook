"""Cuts the original paintings in art/source/ into the sprites the app loads.

Every output pixel comes from the original artwork; nothing is drawn here.
Run after replacing a source file (needs pillow, numpy, scipy):
  python3 tools/slice_art.py                 everything, in parallel
  python3 tools/slice_art.py table owl       only the parts that changed
"""
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / 'art/source', ROOT / 'public/assets'


def load(name):
    return np.asarray(Image.open(SRC / f'{name}.jpg').convert('RGB')).astype(np.float32)


def save(arr, path, size=None, **kw):
    im = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    if size:
        im = im.resize(size, Image.LANCZOS)
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path, **kw)


def cutout(rgb, bg, tol, hole_area=None):
    """Transparent wherever paper-coloured pixels connect to the crop's border."""
    near = np.abs(rgb - bg).max(axis=2) < tol
    lab, n = nd.label(near)
    edge = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    back = np.isin(lab, edge[edge > 0])
    if hole_area:  # paper showing through a gap, such as between an arm and a cheek
        sizes = nd.sum(near, lab, range(1, n + 1))
        flat = nd.mean(np.abs(rgb - bg).max(axis=2), lab, range(1, n + 1))
        holes = [i + 1 for i in range(n) if sizes[i] > hole_area and flat[i] < 4.2 and (i + 1) not in edge]
        back |= np.isin(lab, holes)
    fg = nd.binary_opening(~back, iterations=1)
    lab, n = nd.label(fg)
    if n:
        sizes = nd.sum(fg, lab, range(1, n + 1))
        fg = np.isin(lab, [i + 1 for i in range(n) if sizes[i] > 24])
    alpha = nd.gaussian_filter(nd.binary_erosion(fg, iterations=1).astype(np.float32), 0.8)
    return np.dstack([rgb, alpha * 255])


def tiles():
    im = load('tiles_sheet')
    bg = np.median(im[:40].reshape(-1, 3), axis=0)
    names = [['tile_base', 'tile_frame', 'bam_1', 'dot_5'],
             ['crak_5', 'wind_e', 'dragon_red', 'dragon_green'],
             ['dragon_soap', 'blank', 'flower', 'joker']]
    xs, ys = [204, 639, 1073, 1508], [119, 577, 1035]
    for r, row in enumerate(names):
        for c, name in enumerate(row):
            if name == 'tile_base':
                x0, y0, x1, y1 = 176, 98, 534, 512
            else:
                x0, y0 = xs[c] - 4, ys[r] - 4
                x1, y1 = x0 + 308, y0 + 396
            save(cutout(im[y0:y1, x0:x1], bg, 9), OUT / f'tiles/{name}.png', (int((x1 - x0) * .86), int((y1 - y0) * .86)), optimize=True)


def isolate(alpha, keep_sparkles):
    """Drops bits of the neighbouring pose; sparkles stay unless they touch the crop's edge."""
    lab, n = nd.label(alpha > 8)
    sizes = nd.sum(alpha > 8, lab, range(1, n + 1))
    keep = {1 + int(np.argmax(sizes))}
    if keep_sparkles:
        edge = set(np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])))
        keep |= set(range(1, n + 1)) - edge
    solid = np.isin(lab, list(keep))
    trimmed = nd.gaussian_filter(nd.binary_erosion(solid, iterations=1).astype(np.float32), .7) * 255
    return np.minimum(alpha, trimmed)


def coach_poses(coach):
    poses = ['welcome', 'thinking', 'pointing', 'impressed', 'shrug', 'celebrating']
    im = load(f'{coach}_expressions')
    bg = np.median(im[:40].reshape(-1, 3), axis=0)
    for i, pose in enumerate(poses):
        c, r = i % 3, i // 3
        x0, y0 = [60, 660, 1316][c], [70, 742][r]
        x1, y1 = [690, 1314, 1950][c], [742, 1440][r]
        cut = cutout(im[y0:y1, x0:x1], bg, 7, 500)
        cut[..., 3] = isolate(cut[..., 3], pose == 'celebrating')
        a = cut[..., 3] > 40
        yy, xx = np.where(a)
        cut = cut[yy.min():yy.max() + 1, xx.min():xx.max() + 1]
        side = 680
        canvas = np.zeros((side, side, 4), np.float32)
        h, w = cut.shape[:2]
        ox = (side - w) // 2
        canvas[side - h:, ox:ox + w] = cut
        save(canvas, OUT / f'coach/{coach}_{pose}.webp', (560, 560), quality=88, method=6)


def icons(coach):
    im = Image.open(SRC / f'{coach}_icon.jpg').convert('RGB')
    for px in (512, 192, 180, 48):
        im.resize((px, px), Image.LANCZOS).save(ROOT / f'public/icons/{coach}-{px}.png', optimize=True)
    # Android crops these to a circle or squircle and only promises to show the middle 80%.
    # Mirroring the plain background outwards keeps ears and tile corners inside that.
    pad = round(im.width * .06)
    wide = Image.fromarray(np.pad(np.asarray(im), ((pad, pad), (pad, pad), (0, 0)), 'reflect'))
    for px in (512, 192):
        wide.resize((px, px), Image.LANCZOS).save(ROOT / f'public/icons/{coach}-maskable-{px}.png', optimize=True)
    d = ROOT / 'art/app-icons'
    d.mkdir(exist_ok=True)
    im.resize((1024, 1024), Image.LANCZOS).save(d / f'{coach}_icon_1024.png', optimize=True)


def wordmark():
    im = load('mahjong_nook')[500:1620, 180:1820]
    bg = np.median(im[:20].reshape(-1, 3), axis=0)
    d = np.abs(im - bg).max(axis=2)
    a = np.clip((d - 14) / 60, 0, 1)
    rgb = np.clip((im - bg * (1 - a[..., None])) / np.maximum(a[..., None], .05), 0, 255)
    save(np.dstack([rgb, a * 255]), OUT / 'ui/mahjong_nook.webp', (820, 560), quality=90, method=6)
    paper = load('mahjong_nook')[20:480, 20:1980]
    tex = paper - nd.gaussian_filter(paper, (30, 30, 0)) + bg
    tex = tex[:440, :440]
    tex = np.vstack([np.hstack([tex, tex[:, ::-1]]), np.hstack([tex[::-1], tex[::-1, ::-1]])])
    save(tex, OUT / 'ui/paper.webp', (660, 660), quality=80)


def table():
    im, tall = load('table_landscape'), load('table_portrait')
    # Player's tray and the recessed discard area become stretchable frames.
    save(im[873:1010, 520:1480], OUT / 'table/rack_tray.webp', quality=90, method=6)
    save(im[256:788, 519:1481], OUT / 'table/discard_area.webp', quality=88, method=6)
    for name, box in {'rail_top': (704, 106, 1296, 158), 'rail_left': (320, 278, 370, 822), 'rail_right': (1630, 278, 1680, 822)}.items():
        x0, y0, x1, y1 = box
        crop = im[y0:y1, x0:x1]
        m = nd.binary_fill_holes(nd.binary_opening(crop[..., 0] > crop[..., 1] + 14, iterations=1))
        lab, n = nd.label(m)
        m = lab == 1 + np.argmax(nd.sum(m, lab, range(1, n + 1)))
        save(np.dstack([crop, nd.gaussian_filter(m.astype(np.float32), .8) * 255]), OUT / f'table/{name}.webp', quality=90)

    # Felt: a clean patch of the painted linen, evened out so it can repeat.
    patch = im[340:770, 392:508]
    tone = im[800:860, 560:1440].reshape(-1, 3).mean(axis=0)
    tex = patch - nd.gaussian_filter(patch, (18, 18, 0)) + tone
    def felt(h, w):
        t = np.hstack([tex, tex[:, ::-1]])
        t = np.vstack([t, t[::-1]])
        return np.tile(t, (h // t.shape[0] + 1, w // t.shape[1] + 1, 1))[:h, :w]

    # Even out the sunlight so corners from opposite sides of the painting match.
    felt_px = ((im[..., 1] > im[..., 0] + 4) & (im[..., 1] > im[..., 2] - 4)).astype(np.float32)
    small = lambda a: a[::4, ::4]
    wt = nd.gaussian_filter(small(felt_px), 9) + 1e-3
    low = np.dstack([nd.gaussian_filter(small(im[..., c] * felt_px), 9) / wt for c in range(3)])
    low = np.dstack([nd.zoom(low[..., c], 4, order=1) for c in range(3)])[:im.shape[0], :im.shape[1]]
    low = np.pad(low, ((0, im.shape[0] - low.shape[0]), (0, im.shape[1] - low.shape[1]), (0, 0)), mode='edge')
    inside = nd.gaussian_filter(nd.binary_erosion(nd.binary_fill_holes(nd.binary_opening(felt_px > 0, iterations=2)), iterations=6).astype(np.float32), 4)
    im = im - (low - tone) * inside[..., None]

    # Mat: four painted corners joined by painted edges, with the racks left out.
    cw, ch, mid = 270, 236, 190
    W, H = cw * 2 + mid, ch * 2 + mid
    out = felt(H, W).copy()
    def paste(dst_y, dst_x, src, weight):
        h, w = src.shape[:2]
        out[dst_y:dst_y + h, dst_x:dst_x + w] = src * weight[..., None] + out[dst_y:dst_y + h, dst_x:dst_x + w] * (1 - weight[..., None])
    x0, y0, x1, y1 = 214, 40, 1786, 1088
    band, fade = 54, 8
    ramp = np.clip((band + fade - np.arange(band + fade)) / fade, 0, 1)
    top = im[y0:y0 + band + fade, 1312:1312 + mid]; bot = im[y1 - band - fade:y1, 500:500 + mid]
    paste(0, cw, top, np.repeat(ramp[:, None], mid, 1)); paste(H - band - fade, cw, bot, np.repeat(ramp[::-1][:, None], mid, 1))
    right = im[450:450 + mid, x1 - band - fade:x1]; left = right[:, ::-1]
    paste(ch, 0, left, np.repeat(ramp[None], mid, 0)); paste(ch, W - band - fade, right, np.repeat(ramp[::-1][None], mid, 0))
    yy, xx = np.mgrid[0:ch, 0:cw]
    w = np.maximum(np.clip((cw - xx) / 34, 0, 1) * np.clip((ch - yy) / 34, 0, 1), 0)
    edge = np.maximum(np.clip((band + fade - yy) / fade, 0, 1), np.clip((band + fade - xx) / fade, 0, 1))
    w = np.maximum(w, edge)
    corner = im[y0:y0 + ch, x1 - cw:x1]  # the left corner has a sunbeam, so mirror the right one
    paste(0, 0, corner[:, ::-1], w); paste(0, W - cw, im[y0:y0 + ch, x1 - cw:x1], w[:, ::-1])
    paste(H - ch, 0, im[y1 - ch:y1, x0:x0 + cw], w[::-1]); paste(H - ch, W - cw, im[y1 - ch:y1, x1 - cw:x1], w[::-1, ::-1])
    green = nd.binary_fill_holes(nd.binary_opening(out[..., 1] > out[..., 0] - 2, iterations=2))
    lab, n = nd.label(green)
    green = lab == 1 + np.argmax(nd.sum(green, lab, range(1, n + 1)))
    a = nd.gaussian_filter(nd.binary_erosion(green, iterations=1).astype(np.float32), .8)
    save(np.dstack([out, a * 255]), OUT / 'table/mat_frame.webp', quality=90, method=6)

    # Wood, plus the teacup and eucalyptus that sit beside the mat on wide screens.
    wood = tall[1886:1998, 0:1125]
    wood = wood - nd.gaussian_filter(wood, (60, 60, 0)) + wood.reshape(-1, 3).mean(axis=0)
    wood = np.vstack([wood, wood[::-1]]); wood = np.hstack([wood, wood[:, ::-1]])
    save(wood, OUT / 'table/wood.webp', quality=84)
    for name, (ax0, ay0, ax1, ay1), sides in [('teacup', (0, 96, 216, 640), 'tbr'), ('eucalyptus', (1786, 90, 2000, 576), 'tbl')]:
        crop = im[ay0:ay1, ax0:ax1]; h, wd = crop.shape[:2]
        f = np.ones((h, wd), np.float32); r = 16
        yy, xx = np.mgrid[0:h, 0:wd]
        f *= np.clip(yy / 56, 0, 1) * np.clip((h - 1 - yy) / 40, 0, 1)
        f *= np.clip((wd - 1 - xx) / r, 0, 1) if 'r' in sides else np.clip(xx / r, 0, 1)
        save(np.dstack([crop, f * 255]), OUT / f'table/{name}.webp', quality=88)


COACHES = ['magoo', 'owl', 'otter']
JOBS = {'tiles': [(tiles,)], 'wordmark': [(wordmark,)], 'table': [(table,)],
        **{c: [(coach_poses, c), (icons, c)] for c in COACHES}}

if __name__ == '__main__':
    import os
    import sys
    from concurrent.futures import ProcessPoolExecutor
    wanted = sys.argv[1:] or list(JOBS)
    with ProcessPoolExecutor(max(1, (os.cpu_count() or 2) - 1)) as ex:
        for job in [ex.submit(*call) for name in wanted for call in JOBS[name]]:
            job.result()
