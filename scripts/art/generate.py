"""Genera el arte del juego en public/assets/art/.

Uso: python3 scripts/art/generate.py
Requisitos: pip install cairocffi opencv-python-headless numpy

Estilo: fantasía clásica pintada (marcos dorados, piedra, madera, pasto) con tablero en
perspectiva. Todo es original y se dibuja con código; para cambiar un retrato por arte a mano,
reemplazá el PNG con el mismo nombre y tamaño.
"""
import json
import math
from pathlib import Path

import cairocffi as cairo
import cv2
import numpy as np

import textures as tx
from portraits import CHARACTERS, render_portrait, render_token

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public' / 'assets' / 'art'
LAYOUT = json.loads((ROOT / 'src' / 'ui' / 'layout.json').read_text())
W, H = 1280, 720
CELL = 96  # tamaño de una casilla en la textura plana antes de la perspectiva


def quad(name):
    b = LAYOUT[name]
    return b['cols'], b['rows'], np.float32([b['tl'], b['tr'], b['br'], b['bl']])


def flat_board(cols, rows, seed, enemy_rows=0):
    h, w = rows * CELL, cols * CELL
    img = tx.grass(h, w, seed)
    if enemy_rows:
        dry = tx.grass(h, w, seed + 1, dry=0.55)
        img[: enemy_rows * CELL] = dry[: enemy_rows * CELL]
    # casillas alternadas apenas más claras, y bordes de casilla oscuros
    for r in range(rows):
        for c in range(cols):
            if (r + c) % 2 == 0:
                img[r * CELL:(r + 1) * CELL, c * CELL:(c + 1) * CELL] *= 1.07
    for r in range(rows + 1):
        cv2.line(img, (0, r * CELL), (w, r * CELL), (34, 44, 22), 3, cv2.LINE_AA)
    for c in range(cols + 1):
        cv2.line(img, (c * CELL, 0), (c * CELL, h), (34, 44, 22), 3, cv2.LINE_AA)
    if enemy_rows:
        y = enemy_rows * CELL
        cv2.line(img, (0, y), (w, y), (196, 160, 82), 4, cv2.LINE_AA)
    return img


def board_layer(name, seed, enemy_rows=0):
    """Tablero en perspectiva sobre fondo transparente, con espesor y borde dorado."""
    cols, rows, q = quad(name)
    flat = flat_board(cols, rows, seed, enemy_rows)
    h, w = flat.shape[:2]
    m = cv2.getPerspectiveTransform(np.float32([[0, 0], [w, 0], [w, h], [0, h]]), q)
    warped = cv2.warpPerspective(tx.to_u8(flat), m, (W, H), flags=cv2.INTER_LINEAR)
    mask = cv2.warpPerspective(np.full((h, w), 255, np.uint8), m, (W, H), flags=cv2.INTER_LINEAR)
    # luz: el fondo del tablero un poco más oscuro (lejos), el frente más claro
    ys = np.arange(H, dtype=np.float32)[:, None]
    top, bottom = q[0][1], q[2][1]
    light = 0.82 + 0.25 * np.clip((ys - top) / (bottom - top), 0, 1)
    warped = tx.to_u8(warped.astype(np.float32) * light[..., None])
    rgba = np.dstack([warped, mask])

    surf = tx.surface_from_rgba(rgba)
    ctx = cairo.Context(surf)
    tl, tr, br, bl = [tuple(map(float, p)) for p in q]
    depth = 22
    # sombra bajo el tablero
    ctx.save()
    ctx.translate((bl[0] + br[0]) / 2, bl[1] + depth + 8)
    ctx.scale((br[0] - bl[0]) / 2 + 30, 18)
    ctx.arc(0, 0, 1, 0, 2 * math.pi)
    ctx.restore()
    shadow = cairo.RadialGradient((bl[0] + br[0]) / 2, bl[1] + depth + 8, 0, (bl[0] + br[0]) / 2, bl[1] + depth + 8, (br[0] - bl[0]) / 2 + 30)
    shadow.add_color_stop_rgba(0, 0, 0, 0, 0.55)
    shadow.add_color_stop_rgba(1, 0, 0, 0, 0)
    ctx.set_source(shadow)
    ctx.fill()
    # frente de piedra
    stone = tx.stone(depth + 4, int(br[0] - bl[0]) + 4, seed + 9)
    stone_surf = tx.surface_from_rgba(tx.opaque(stone * 0.9))
    ctx.save()
    ctx.move_to(*bl)
    ctx.line_to(*br)
    ctx.line_to(br[0] - 6, br[1] + depth)
    ctx.line_to(bl[0] + 6, bl[1] + depth)
    ctx.close_path()
    ctx.clip()
    ctx.set_source_surface(stone_surf, bl[0], bl[1])
    ctx.paint()
    ctx.restore()
    # costados (se ven apenas)
    for a, b, sign in ((tl, bl, 1), (tr, br, -1)):
        ctx.move_to(*a)
        ctx.line_to(*b)
        ctx.line_to(b[0] + sign * 6, b[1] + depth)
        ctx.close_path()
        ctx.set_source_rgb(0.16, 0.13, 0.11)
        ctx.fill()
    # borde dorado sobre el contorno superior
    ctx.move_to(*tl)
    for p in (tr, br, bl):
        ctx.line_to(*p)
    ctx.close_path()
    ctx.set_line_join(cairo.LINE_JOIN_ROUND)
    ctx.set_source_rgb(0.12, 0.08, 0.04)
    ctx.set_line_width(7)
    ctx.stroke_preserve()
    ctx.set_source(tx.gold_gradient(bl[0], tl[1], br[0], br[1]))
    ctx.set_line_width(4)
    ctx.stroke()
    for p, rot in ((tl, 0), (tr, 0), (br, 0), (bl, 0)):
        tx.corner_ornament(ctx, p[0], p[1], 20, rot)
    return tx.rgba_from_surface(surf)


def background():
    img = tx.stone(H, W, 101)
    img = img * tx.vignette(H, W, 0.65)[..., None]
    # bloques de piedra grandes, muy sutiles
    for y in range(0, H, 90):
        cv2.line(img, (0, y), (W, y), (20, 17, 15), 2, cv2.LINE_AA)
        off = 0 if (y // 90) % 2 == 0 else 80
        for x in range(off, W, 160):
            cv2.line(img, (x, y), (x, y + 90), (20, 17, 15), 2, cv2.LINE_AA)
    surf = tx.surface_from_rgba(tx.opaque(img))
    ctx = cairo.Context(surf)
    tx.gold_frame(ctx, 0, 0, W, H, t=6)
    for x, y in ((8, 8), (W - 8, 8), (W - 8, H - 8), (8, H - 8)):
        tx.corner_ornament(ctx, x, y, 22, math.pi / 4)
    return tx.rgba_from_surface(surf)


def panel(size=96, border=20, seed=3):
    """Panel nine-slice: cuero oscuro con marco dorado y esquinas ornamentadas."""
    inner = tx.leather(size, size, seed) * tx.vignette(size, size, 0.35)[..., None]
    surf = tx.surface_from_rgba(tx.opaque(inner))
    ctx = cairo.Context(surf)
    tx.gold_frame(ctx, 0, 0, size, size, t=7)
    for x, y in ((9, 9), (size - 9, 9), (size - 9, size - 9), (9, size - 9)):
        tx.corner_ornament(ctx, x, y, 14, math.pi / 4)
    return tx.rgba_from_surface(surf)


def button(hover=False, seed=21):
    w, h = 96, 48
    img = tx.wood(h, w, seed) * (1.18 if hover else 1.0)
    shade = np.linspace(1.15, 0.75, h, dtype=np.float32)[:, None, None]
    surf = tx.surface_from_rgba(tx.opaque(img * shade))
    ctx = cairo.Context(surf)
    tx.gold_frame(ctx, 0, 0, w, h, t=5)
    return tx.rgba_from_surface(surf)


def bench():
    slots, cell = 9, 76
    w, h = slots * cell + 16, cell + 16
    img = tx.wood(h, w, 31) * 0.85
    surf = tx.surface_from_rgba(tx.opaque(img))
    ctx = cairo.Context(surf)
    for i in range(slots):
        x = 8 + i * cell + 4
        g = cairo.LinearGradient(0, 12, 0, h - 12)
        g.add_color_stop_rgba(0, 0, 0, 0, 0.55)
        g.add_color_stop_rgba(1, 0, 0, 0, 0.25)
        ctx.rectangle(x, 12, cell - 8, cell - 8)
        ctx.set_source(g)
        ctx.fill()
        ctx.rectangle(x, 12, cell - 8, cell - 8)
        ctx.set_source_rgba(1, 0.85, 0.55, 0.25)
        ctx.set_line_width(1)
        ctx.stroke()
    tx.gold_frame(ctx, 0, 0, w, h, t=6)
    return tx.rgba_from_surface(surf)


def card(seed=41):
    """Fondo de carta de la tienda (nine-slice): pergamino oscuro con marco."""
    size = 96
    n = tx.fbm(size, size, seed, 5, 4)
    img = tx.colorize(n, [(0, (54, 44, 32)), (0.5, (72, 60, 42)), (1, (92, 78, 54))])
    surf = tx.surface_from_rgba(tx.opaque(img * tx.vignette(size, size, 0.4)[..., None]))
    ctx = cairo.Context(surf)
    tx.gold_frame(ctx, 0, 0, size, size, t=4)
    return tx.rgba_from_surface(surf)


def pedestal():
    """Base dorada donde se paran las figuras (vista en perspectiva)."""
    w, h = 128, 56
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, w, h)
    ctx = cairo.Context(surf)
    cx, cy, rx, ry = w / 2, 22, 52, 15
    # sombra
    ctx.save()
    ctx.translate(cx + 4, cy + 14)
    ctx.scale(rx + 6, ry + 4)
    ctx.arc(0, 0, 1, 0, 2 * math.pi)
    ctx.restore()
    sh = cairo.RadialGradient(cx + 4, cy + 14, 0, cx + 4, cy + 14, rx + 6)
    sh.add_color_stop_rgba(0, 0, 0, 0, 0.5)
    sh.add_color_stop_rgba(1, 0, 0, 0, 0)
    ctx.set_source(sh)
    ctx.fill()
    # canto
    ctx.save()
    ctx.translate(cx, cy + 9)
    ctx.scale(rx, ry)
    ctx.arc(0, 0, 1, 0, 2 * math.pi)
    ctx.restore()
    ctx.set_source_rgb(0.32, 0.2, 0.07)
    ctx.fill()
    ctx.rectangle(cx - rx, cy, 2 * rx, 9)
    ctx.set_source(tx.gold_gradient(cx - rx, 0, cx + rx, 0))
    ctx.fill()
    # tapa
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(rx, ry)
    ctx.arc(0, 0, 1, 0, 2 * math.pi)
    ctx.restore()
    g = cairo.RadialGradient(cx - 14, cy - 6, 2, cx, cy, rx)
    g.add_color_stop_rgb(0, 0.98, 0.88, 0.56)
    g.add_color_stop_rgb(0.6, 0.74, 0.54, 0.2)
    g.add_color_stop_rgb(1, 0.45, 0.3, 0.1)
    ctx.set_source(g)
    ctx.fill_preserve()
    ctx.set_source_rgb(0.2, 0.12, 0.04)
    ctx.set_line_width(1.5)
    ctx.stroke()
    return tx.rgba_from_surface(surf)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / 'portraits').mkdir(exist_ok=True)
    (OUT / 'tokens').mkdir(exist_ok=True)
    tx.save(background(), OUT / 'background.png')
    tx.save(board_layer('planning', 7), OUT / 'board-planning.png')
    tx.save(board_layer('arena', 8, enemy_rows=LAYOUT['arena']['rows'] // 2), OUT / 'board-arena.png')
    tx.save(panel(), OUT / 'panel.png')
    tx.save(button(), OUT / 'button.png')
    tx.save(button(hover=True), OUT / 'button-hover.png')
    tx.save(bench(), OUT / 'bench.png')
    tx.save(card(), OUT / 'card.png')
    tx.save(pedestal(), OUT / 'pedestal.png')
    for cid in CHARACTERS:
        portrait = render_portrait(cid)
        tx.save(portrait, OUT / 'portraits' / f'{cid}.png')
        tx.save(render_token(portrait), OUT / 'tokens' / f'{cid}.png')
    print('Arte generado en', OUT)


if __name__ == '__main__':
    main()
