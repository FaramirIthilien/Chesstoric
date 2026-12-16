"""Genera el arte del juego en public/assets/art/.

Uso: python3 scripts/art/generate.py
Requisitos: pip install cairocffi opencv-python-headless numpy

Estilo: fantasía clásica pintada (marcos dorados, piedra, madera, pasto). El tablero, la banca y
los personajes son 3D (src/ui3d); acá van las texturas, los paneles y los retratos de la tienda.
Todo es original y se dibuja con código; para cambiar un retrato por arte a mano, reemplazá el PNG
con el mismo nombre y tamaño.
"""
import math
from pathlib import Path

import cairocffi as cairo
import cv2
import numpy as np

import textures as tx
from portraits import CHARACTERS, render_portrait

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public' / 'assets' / 'art'
W, H = 1280, 720
BOARD_COLS, BOARD_ROWS = 7, 8
CELL = 96  # tamaño de una casilla en la textura plana antes de la perspectiva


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


def card(seed=41):
    """Fondo de carta de la tienda (nine-slice): pergamino oscuro con marco."""
    size = 96
    n = tx.fbm(size, size, seed, 5, 4)
    img = tx.colorize(n, [(0, (54, 44, 32)), (0.5, (72, 60, 42)), (1, (92, 78, 54))])
    surf = tx.surface_from_rgba(tx.opaque(img * tx.vignette(size, size, 0.4)[..., None]))
    ctx = cairo.Context(surf)
    tx.gold_frame(ctx, 0, 0, size, size, t=4)
    return tx.rgba_from_surface(surf)


def tile(kind, size=256, seed=61):
    """Texturas que se repiten sobre el tablero 3D: madera (banca) y piedra (costados)."""
    img = tx.wood(size, size, seed) if kind == 'wood' else tx.stone(size, size, seed)
    return tx.opaque(img)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / 'portraits').mkdir(exist_ok=True)
    tx.save(background(), OUT / 'background.png')
    # Tablero 3D: textura plana de 7 × 8 casillas; la mitad rival con pasto más seco.
    tx.save(tx.opaque(flat_board(BOARD_COLS, BOARD_ROWS, 8, enemy_rows=BOARD_ROWS // 2)), OUT / 'board.png')
    tx.save(tile('wood'), OUT / 'wood.png')
    tx.save(tile('stone'), OUT / 'stone.png')
    tx.save(panel(), OUT / 'panel.png')
    tx.save(button(), OUT / 'button.png')
    tx.save(button(hover=True), OUT / 'button-hover.png')
    tx.save(card(), OUT / 'card.png')
    for cid in CHARACTERS:
        tx.save(render_portrait(cid), OUT / 'portraits' / f'{cid}.png')
    print('Arte generado en', OUT)


if __name__ == '__main__':
    main()
