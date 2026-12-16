"""Texturas procedurales (ruido, piedra, madera, pasto, cuero) y conversiones cairo <-> numpy.

Todo se dibuja con código: no se usan imágenes de otros juegos.
"""
import math

import cairocffi as cairo
import cv2
import numpy as np


def rng(seed):
    return np.random.default_rng(seed)


def fbm(h, w, seed, octaves=5, base=4, persistence=0.55):
    """Ruido fractal en [0, 1] (suma de ruido aleatorio a varias escalas)."""
    r = rng(seed)
    out = np.zeros((h, w), np.float32)
    amp, total = 1.0, 0.0
    cells = base
    for _ in range(octaves):
        small = r.random((cells + 1, cells + 1)).astype(np.float32)
        out += amp * cv2.resize(small, (w, h), interpolation=cv2.INTER_CUBIC)
        total += amp
        amp *= persistence
        cells *= 2
    out /= total
    out -= out.min()
    out /= max(out.max(), 1e-6)
    return out


def colorize(t, stops):
    """Mapea un campo [0, 1] a colores por tramos. stops = [(pos, (r, g, b)), ...] con 0-255."""
    t = np.clip(t, 0, 1)
    out = np.zeros(t.shape + (3,), np.float32)
    for (p0, c0), (p1, c1) in zip(stops, stops[1:]):
        m = (t >= p0) & (t <= p1)
        k = ((t - p0) / max(p1 - p0, 1e-6))[..., None]
        out[m] = (np.array(c0) * (1 - k) + np.array(c1) * k)[m]
    return out


def to_u8(rgb):
    return np.clip(rgb, 0, 255).astype(np.uint8)


def stone(h, w, seed):
    n = fbm(h, w, seed, 6, 3)
    veins = fbm(h, w, seed + 1, 4, 6)
    v = 0.65 * n + 0.35 * np.abs(veins - 0.5) * 2
    return colorize(v, [(0, (28, 24, 22)), (0.5, (52, 45, 40)), (1, (78, 68, 58))])


def leather(h, w, seed):
    n = fbm(h, w, seed, 6, 5)
    return colorize(n, [(0, (38, 20, 16)), (0.5, (64, 32, 24)), (1, (92, 52, 36))])


def wood(h, w, seed, horizontal=True):
    r = rng(seed)
    n = fbm(h, w, seed, 5, 3)
    ys = np.arange(h)[:, None] if horizontal else np.arange(w)[None, :]
    freq = r.uniform(0.18, 0.26)
    grain = 0.5 + 0.5 * np.sin(ys * freq + n * 9.0)
    v = 0.6 * grain + 0.4 * fbm(h, w, seed + 3, 4, 12)
    return colorize(v, [(0, (60, 34, 18)), (0.5, (104, 64, 34)), (1, (146, 96, 54))])


def grass(h, w, seed, dry=0.0):
    n = fbm(h, w, seed, 6, 4)
    fine = fbm(h, w, seed + 7, 3, 48)
    v = 0.7 * n + 0.3 * fine
    green = colorize(v, [(0, (46, 70, 30)), (0.5, (78, 108, 44)), (1, (122, 146, 66))])
    straw = colorize(v, [(0, (82, 72, 40)), (0.5, (120, 104, 58)), (1, (160, 142, 86))])
    out = green * (1 - dry) + straw * dry
    # manchas de tierra
    dirt = fbm(h, w, seed + 11, 4, 3)
    mask = np.clip((dirt - 0.72) * 6, 0, 1)[..., None]
    out = out * (1 - mask * 0.6) + np.array([110, 86, 52]) * mask * 0.6
    # matas de pasto
    r = rng(seed + 5)
    for _ in range(h * w // 70):
        y, x = r.integers(0, h), r.integers(0, w)
        shade = r.uniform(0.75, 1.25)
        cv2.line(out, (int(x), int(y)), (int(x + r.integers(-2, 3)), int(y - r.integers(2, 5))),
                 tuple(float(c) for c in (out[y, x] * shade)), 1, cv2.LINE_AA)
    return out


def vignette(h, w, strength=0.6):
    ys, xs = np.mgrid[0:h, 0:w].astype(np.float32)
    d = np.sqrt(((xs - w / 2) / (w / 2)) ** 2 + ((ys - h / 2) / (h / 2)) ** 2) / math.sqrt(2)
    return 1 - strength * np.clip(d, 0, 1) ** 2


def surface_from_rgba(rgba):
    """numpy RGBA uint8 -> cairo ImageSurface (ARGB32 premultiplicado)."""
    h, w = rgba.shape[:2]
    a = rgba[..., 3:4].astype(np.float32) / 255
    bgra = np.dstack([rgba[..., 2:3] * a, rgba[..., 1:2] * a, rgba[..., 0:1] * a, rgba[..., 3:4]]).astype(np.uint8)
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, w, h)
    stride = surf.get_stride()
    buf = np.ndarray((h, stride // 4, 4), np.uint8, buffer=surf.get_data())
    buf[:, :w] = bgra
    surf.mark_dirty()
    return surf


def rgba_from_surface(surf):
    surf.flush()
    w, h = surf.get_width(), surf.get_height()
    buf = np.ndarray((h, surf.get_stride() // 4, 4), np.uint8, buffer=surf.get_data())[:, :w].copy()
    a = buf[..., 3:4].astype(np.float32)
    safe = np.where(a == 0, 1, a)
    rgb = buf[..., [2, 1, 0]].astype(np.float32) * 255 / safe
    return np.dstack([np.clip(rgb, 0, 255), a]).astype(np.uint8)


def opaque(rgb):
    return np.dstack([to_u8(rgb), np.full(rgb.shape[:2], 255, np.uint8)])


def save(rgba, path):
    cv2.imwrite(str(path), cv2.cvtColor(rgba, cv2.COLOR_RGBA2BGRA))


# ── Oro ────────────────────────────────────────────────────────────

def gold_gradient(x0, y0, x1, y1):
    g = cairo.LinearGradient(x0, y0, x1, y1)
    for pos, (r, gg, b) in [(0, (0.42, 0.28, 0.08)), (0.25, (0.95, 0.80, 0.42)), (0.5, (0.70, 0.50, 0.16)),
                            (0.75, (0.98, 0.86, 0.50)), (1, (0.45, 0.30, 0.09))]:
        g.add_color_stop_rgb(pos, r, gg, b)
    return g


def gold_frame(ctx, x, y, w, h, t=6, radius=4):
    """Marco dorado con bisel: borde oscuro, oro y filete claro."""
    ctx.save()
    ctx.set_line_join(cairo.LINE_JOIN_MITER)
    ctx.rectangle(x + t / 2, y + t / 2, w - t, h - t)
    ctx.set_source_rgb(0.12, 0.08, 0.04)
    ctx.set_line_width(t + 2)
    ctx.stroke()
    ctx.rectangle(x + t / 2, y + t / 2, w - t, h - t)
    ctx.set_source(gold_gradient(x, y, x + w, y + h))
    ctx.set_line_width(t)
    ctx.stroke()
    ctx.rectangle(x + t - 0.5, y + t - 0.5, w - 2 * t + 1, h - 2 * t + 1)
    ctx.set_source_rgba(0.1, 0.06, 0.02, 0.9)
    ctx.set_line_width(1.5)
    ctx.stroke()
    ctx.rectangle(x + 1.5, y + 1.5, w - 3, h - 3)
    ctx.set_source_rgba(1, 0.93, 0.7, 0.5)
    ctx.set_line_width(1)
    ctx.stroke()
    ctx.restore()


def corner_ornament(ctx, cx, cy, size, rot):
    """Adorno de esquina: rombo con volutas."""
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(rot)
    s = size
    ctx.set_source(gold_gradient(-s, -s, s, s))
    ctx.move_to(0, -s * 0.55)
    ctx.line_to(s * 0.55, 0)
    ctx.line_to(0, s * 0.55)
    ctx.line_to(-s * 0.55, 0)
    ctx.close_path()
    ctx.fill_preserve()
    ctx.set_source_rgb(0.15, 0.09, 0.03)
    ctx.set_line_width(1.2)
    ctx.stroke()
    # gema
    ctx.arc(0, 0, s * 0.18, 0, 2 * math.pi)
    ctx.set_source_rgb(0.55, 0.08, 0.06)
    ctx.fill_preserve()
    ctx.set_source_rgb(0.12, 0.05, 0.03)
    ctx.set_line_width(1)
    ctx.stroke()
    ctx.arc(-s * 0.05, -s * 0.06, s * 0.06, 0, 2 * math.pi)
    ctx.set_source_rgba(1, 0.8, 0.7, 0.8)
    ctx.fill()
    # volutas
    ctx.set_line_width(1.6)
    for sign in (1, -1):
        ctx.new_path()
        ctx.move_to(sign * s * 0.5, -s * 0.05)
        ctx.curve_to(sign * s * 0.85, -s * 0.05, sign * s * 0.9, s * 0.35, sign * s * 0.62, s * 0.38)
        ctx.set_source(gold_gradient(-s, -s, s, s))
        ctx.stroke()
    ctx.restore()
