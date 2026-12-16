"""Retratos estilizados de los personajes: busto con ropa, peinado, tocado y objeto característico.

Cada personaje es una ficha de datos (CHARACTERS) y un único dibujante los arma por capas.
Se dibuja a 256 px y se reduce a 128 px. Las representaciones son originales e interpretativas.
"""
import math

import cairocffi as cairo
import cv2
import numpy as np

import textures as tx

S = 256  # tamaño de dibujo
OUT_SIZE = 128
HX, HY = 128, 112  # centro de la cabeza
HRX, HRY = 36, 46  # radios de la cabeza

ERA_BG = {
    'antiguedad': ((150, 104, 40), (52, 32, 14)),
    'medieval': ((140, 52, 40), (44, 16, 12)),
    'moderna': ((58, 96, 140), (16, 26, 44)),
    'bandido': ((92, 84, 70), (30, 26, 22)),
}

SKIN = {
    'light': (232, 190, 160),
    'fair': (240, 204, 178),
    'olive': (198, 150, 108),
    'tan': (206, 160, 112),
    'east': (226, 184, 140),
    'red': (176, 64, 48),
}

# Ficha de cada personaje. body: (estilo, color, adorno). hair: (estilo, color). beard: (estilo, color).
CHARACTERS = {
    'guan-yu': dict(era='antiguedad', skin='red', body=('robe', (40, 110, 60), (210, 170, 70)),
                    hair=('short', (20, 18, 18)), beard=('very-long', (20, 18, 18)), head='guan-cap',
                    prop='glaive', brows='fierce'),
    'anibal': dict(era='antiguedad', skin='olive', body=('cuirass', (180, 120, 50), (160, 30, 30)),
                   hair=('curly', (30, 22, 18)), beard=('full', (30, 22, 18)), head='bronze-helmet', prop='spear'),
    'isabel': dict(era='medieval', skin='fair', body=('dress', (150, 24, 30), (220, 180, 80)),
                   hair=('parted', (140, 70, 40)), head='crown', extras=['veil', 'pearls'], female=True),
    'wallace': dict(era='medieval', skin='light', body=('tartan', (40, 80, 70), (30, 50, 90)),
                    hair=('long', (110, 70, 40)), beard=('short', (110, 70, 40)), prop='claymore'),
    'juana': dict(era='medieval', skin='fair', body=('plate', (170, 176, 186), (90, 96, 110)),
                  hair=('bob', (90, 56, 34)), prop='banner', female=True),
    'confucio': dict(era='antiguedad', skin='east', body=('robe', (176, 150, 110), (90, 60, 40)),
                     hair=('short', (210, 210, 205)), beard=('long', (225, 225, 220)), head='scholar-cap',
                     prop='scroll', old=True),
    'musashi': dict(era='moderna', skin='east', body=('kimono', (36, 40, 52), (120, 30, 30)),
                    hair=('topknot', (24, 20, 20)), beard=('stubble', (40, 34, 30)), prop='two-swords',
                    brows='fierce'),
    'saladino': dict(era='medieval', skin='olive', body=('robe', (30, 100, 70), (220, 180, 80)),
                     hair=('short', (30, 24, 20)), beard=('full', (34, 26, 22)), head='turban', prop='scimitar'),
    'yi': dict(era='moderna', skin='east', body=('lamellar', (130, 30, 34), (200, 160, 70)),
               hair=('short', (24, 20, 20)), beard=('thin', (30, 26, 24)), head='joseon-helmet', prop='spear'),
    'lutero': dict(era='moderna', skin='light', body=('gown', (26, 24, 26), (80, 60, 40)),
                   hair=('short', (60, 40, 30)), head='luther-cap', prop='book', round_face=True),
    'boudica': dict(era='antiguedad', skin='fair', body=('cloak', (60, 110, 60), (190, 130, 40)),
                    hair=('wild', (190, 70, 30)), extras=['torc'], prop='spear', female=True, brows='fierce'),
    'cesar': dict(era='antiguedad', skin='light', body=('toga', (236, 230, 214), (170, 30, 36)),
                  hair=('cropped', (70, 50, 36)), head='laurel', old=True),
    'soliman': dict(era='moderna', skin='light', body=('kaftan', (170, 40, 40), (230, 190, 90)),
                    hair=('short', (50, 36, 28)), beard=('full', (60, 44, 34)), head='big-turban'),
    'gengis': dict(era='medieval', skin='tan', body=('deel', (40, 70, 120), (140, 100, 60)),
                   hair=('short', (30, 24, 20)), beard=('mongol', (40, 32, 26)), head='fur-hat', prop='bow'),
    'descartes': dict(era='moderna', skin='light', body=('doublet', (28, 26, 30), (230, 230, 225)),
                      hair=('curly-long', (46, 32, 26)), beard=('goatee', (46, 32, 26)), prop='quill'),
    'bandido': dict(era='bandido', skin='light', body=('leather', (90, 64, 40), (60, 44, 30)),
                    hair=('short', (60, 44, 30)), head='hood', extras=['mask'], prop='dagger', hood=(96, 72, 48)),
    'arquero-bandido': dict(era='bandido', skin='tan', body=('leather', (60, 76, 44), (50, 40, 30)),
                            hair=('short', (60, 44, 30)), head='hood', prop='bow', hood=(56, 80, 44)),
    'jefe-bandido': dict(era='bandido', skin='light', body=('leather', (70, 50, 34), (140, 110, 70)),
                         hair=('bald', (0, 0, 0)), beard=('big', (30, 24, 20)), extras=['eyepatch', 'scar'],
                         prop='axe', brows='fierce'),
    'jinete': dict(era='medieval', skin='tan', body=('lamellar', (110, 80, 50), (170, 130, 70)),
                   hair=('short', (30, 24, 20)), beard=('mongol', (40, 32, 26)), head='fur-hat', prop='bow'),
}


def rgb(c, k=1.0):
    return tuple(max(0.0, min(1.0, v * k / 255)) for v in c)


def ellipse(ctx, cx, cy, rx, ry):
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(rx, ry)
    ctx.arc(0, 0, 1, 0, 2 * math.pi)
    ctx.restore()


def outline(ctx, width=2.0, alpha=0.85):
    ctx.set_source_rgba(0.08, 0.05, 0.03, alpha)
    ctx.set_line_width(width)
    ctx.stroke()


def fill_shaded(ctx, color, x0, y0, x1, y1, light=1.25, dark=0.6):
    g = cairo.LinearGradient(x0, y0, x1, y1)
    g.add_color_stop_rgb(0, *rgb(color, light))
    g.add_color_stop_rgb(1, *rgb(color, dark))
    ctx.set_source(g)
    ctx.fill_preserve()


# ── Capas ──────────────────────────────────────────────────────────

def background(ctx, era):
    top, bottom = ERA_BG[era]
    g = cairo.LinearGradient(0, 0, 0, S)
    g.add_color_stop_rgb(0, *rgb(top))
    g.add_color_stop_rgb(1, *rgb(bottom))
    ctx.rectangle(0, 0, S, S)
    ctx.set_source(g)
    ctx.fill()
    glow = cairo.RadialGradient(HX - 30, HY - 40, 10, HX, HY, 170)
    glow.add_color_stop_rgba(0, 1, 0.92, 0.7, 0.45)
    glow.add_color_stop_rgba(1, 1, 0.9, 0.7, 0)
    ctx.rectangle(0, 0, S, S)
    ctx.set_source(glow)
    ctx.fill()


def prop_behind(ctx, prop):
    ctx.save()
    if prop == 'glaive':
        ctx.move_to(200, 256)
        ctx.line_to(222, 30)
        ctx.set_source_rgb(0.35, 0.2, 0.1)
        ctx.set_line_width(7)
        ctx.stroke()
        # hoja curva con dragón insinuado
        ctx.move_to(222, 30)
        ctx.curve_to(250, 40, 252, 90, 232, 120)
        ctx.curve_to(236, 90, 228, 60, 214, 48)
        ctx.close_path()
        fill_shaded(ctx, (200, 205, 215), 214, 30, 250, 120)
        outline(ctx)
        ellipse(ctx, 220, 52, 6, 6)
        ctx.set_source_rgb(0.75, 0.55, 0.15)
        ctx.fill()
    elif prop in ('spear',):
        ctx.move_to(212, 256)
        ctx.line_to(226, 20)
        ctx.set_source_rgb(0.4, 0.26, 0.12)
        ctx.set_line_width(6)
        ctx.stroke()
        ctx.move_to(226, 0)
        ctx.line_to(236, 34)
        ctx.line_to(226, 44)
        ctx.line_to(216, 34)
        ctx.close_path()
        fill_shaded(ctx, (210, 210, 220), 216, 0, 236, 44)
        outline(ctx)
    elif prop == 'claymore':
        ctx.move_to(48, 40)
        ctx.line_to(60, 200)
        ctx.set_source_rgb(0.8, 0.82, 0.86)
        ctx.set_line_width(10)
        ctx.stroke()
        ctx.move_to(28, 66)
        ctx.line_to(74, 60)
        ctx.set_source_rgb(0.55, 0.45, 0.3)
        ctx.set_line_width(7)
        ctx.stroke()
        ctx.move_to(47, 64)
        ctx.line_to(44, 20)
        ctx.set_source_rgb(0.3, 0.18, 0.1)
        ctx.set_line_width(7)
        ctx.stroke()
        ellipse(ctx, 44, 16, 6, 6)
        ctx.set_source_rgb(0.75, 0.6, 0.25)
        ctx.fill()
    elif prop == 'banner':
        ctx.move_to(40, 256)
        ctx.line_to(36, 10)
        ctx.set_source_rgb(0.4, 0.26, 0.12)
        ctx.set_line_width(6)
        ctx.stroke()
        ctx.move_to(38, 18)
        ctx.curve_to(70, 10, 90, 30, 100, 22)
        ctx.line_to(96, 96)
        ctx.curve_to(80, 104, 60, 88, 38, 98)
        ctx.close_path()
        fill_shaded(ctx, (240, 236, 222), 38, 18, 100, 100, 1.05, 0.8)
        outline(ctx)
        lily(ctx, 68, 56, 14)
    elif prop == 'two-swords':
        for x0, x1 in ((30, 226), (226, 30)):
            ctx.move_to(x0, 240)
            ctx.line_to(x1, 30)
            ctx.set_source_rgb(0.12, 0.1, 0.1)
            ctx.set_line_width(9)
            ctx.stroke()
            ctx.move_to(x0 + (x1 - x0) * 0.25, 240 - 210 * 0.25)
            ctx.line_to(x1, 30)
            ctx.set_source_rgb(0.82, 0.84, 0.88)
            ctx.set_line_width(5)
            ctx.stroke()
    elif prop == 'scimitar':
        ctx.move_to(30, 220)
        ctx.curve_to(20, 140, 40, 70, 70, 30)
        ctx.curve_to(56, 80, 42, 150, 44, 216)
        ctx.close_path()
        fill_shaded(ctx, (210, 214, 222), 20, 30, 70, 220)
        outline(ctx)
    elif prop == 'bow':
        ctx.move_to(210, 30)
        ctx.curve_to(250, 90, 250, 170, 210, 230)
        ctx.set_source_rgb(0.42, 0.25, 0.1)
        ctx.set_line_width(7)
        ctx.stroke()
        ctx.move_to(210, 30)
        ctx.line_to(210, 230)
        ctx.set_source_rgb(0.85, 0.8, 0.7)
        ctx.set_line_width(1.5)
        ctx.stroke()
    elif prop == 'axe':
        ctx.move_to(40, 256)
        ctx.line_to(46, 40)
        ctx.set_source_rgb(0.36, 0.22, 0.1)
        ctx.set_line_width(8)
        ctx.stroke()
        ctx.move_to(46, 44)
        ctx.curve_to(10, 40, 6, 90, 16, 110)
        ctx.curve_to(26, 96, 40, 92, 48, 92)
        ctx.close_path()
        fill_shaded(ctx, (190, 194, 200), 6, 40, 48, 110)
        outline(ctx)
    ctx.restore()


def lily(ctx, cx, cy, s):
    ctx.save()
    ctx.translate(cx, cy)
    ctx.set_source_rgb(0.85, 0.66, 0.18)
    ctx.move_to(0, -s)
    ctx.curve_to(s * 0.5, -s * 0.4, s * 0.3, s * 0.2, 0, s * 0.4)
    ctx.curve_to(-s * 0.3, s * 0.2, -s * 0.5, -s * 0.4, 0, -s)
    ctx.fill()
    for sign in (1, -1):
        ctx.move_to(sign * s * 0.15, s * 0.1)
        ctx.curve_to(sign * s * 0.9, -s * 0.5, sign * s * 1.1, s * 0.3, sign * s * 0.5, s * 0.6)
        ctx.line_to(sign * s * 0.15, s * 0.35)
        ctx.close_path()
        ctx.fill()
    ctx.rectangle(-s * 0.55, s * 0.35, s * 1.1, s * 0.18)
    ctx.fill()
    ctx.restore()


def hair_back(ctx, style, color):
    if style in ('long', 'wild', 'curly-long', 'parted'):
        width = 62 if style == 'wild' else 52
        bottom = 210 if style != 'parted' else 190
        ctx.move_to(HX - width, HY - 20)
        ctx.curve_to(HX - width - 10, HY + 50, HX - width, bottom - 20, HX - width + 6, bottom)
        ctx.line_to(HX + width - 6, bottom)
        ctx.curve_to(HX + width, bottom - 20, HX + width + 10, HY + 50, HX + width, HY - 20)
        ctx.curve_to(HX + 40, HY - 70, HX - 40, HY - 70, HX - width, HY - 20)
        ctx.close_path()
        fill_shaded(ctx, color, HX - width, HY - 60, HX + width, bottom)
        outline(ctx)
        if style in ('wild', 'curly-long'):
            for i in range(10):
                a = i / 9
                x = HX - width + 4 + a * (2 * width - 8)
                ellipse(ctx, x, bottom - 6 + (i % 2) * 6, 10, 12)
                ctx.set_source_rgb(*rgb(color, 0.85))
                ctx.fill()


def body(ctx, style, color, trim):
    top = 176
    # hombros
    ctx.move_to(14, S)
    ctx.curve_to(18, 210, 50, top + 4, HX - 26, top - 6)
    ctx.line_to(HX + 26, top - 6)
    ctx.curve_to(S - 50, top + 4, S - 18, 210, S - 14, S)
    ctx.close_path()
    fill_shaded(ctx, color, 0, top - 10, 0, S)
    outline(ctx, 2.5)
    ctx.new_path()
    if style in ('robe', 'kimono', 'kaftan', 'deel', 'gown'):
        # cruce de la túnica
        ctx.move_to(HX - 30, top - 4)
        ctx.line_to(HX + 18, S)
        ctx.move_to(HX + 30, top - 4)
        ctx.line_to(HX - 6, 222)
        ctx.set_source_rgb(*rgb(trim))
        ctx.set_line_width(9 if style != 'gown' else 5)
        ctx.stroke()
        if style in ('deel', 'gown', 'kaftan'):
            # cuello de piel
            for i in range(9):
                ellipse(ctx, 60 + i * 17, top + 6 + abs(i - 4) * 2, 13, 10)
                ctx.set_source_rgb(*rgb(trim, 1.05 if i % 2 else 0.9))
                ctx.fill()
    elif style in ('plate', 'cuirass'):
        ctx.move_to(HX - 56, top + 14)
        ctx.curve_to(HX - 40, top + 70, HX + 40, top + 70, HX + 56, top + 14)
        ctx.set_source_rgba(1, 1, 1, 0.35)
        ctx.set_line_width(3)
        ctx.stroke()
        for x in (HX - 70, HX + 70):
            ellipse(ctx, x, top + 18, 30, 20)  # hombreras
            fill_shaded(ctx, color, x - 30, top, x + 30, top + 38, 1.4, 0.6)
            outline(ctx)
        for i in range(5):
            ellipse(ctx, HX - 40 + i * 20, top + 40, 2.5, 2.5)
            ctx.set_source_rgb(*rgb(trim))
            ctx.fill()
        if style == 'cuirass':
            # capa roja sobre un hombro
            ctx.move_to(140, top - 2)
            ctx.curve_to(220, top + 10, 250, 220, 246, S)
            ctx.line_to(200, S)
            ctx.curve_to(200, 220, 180, 200, 140, top - 2)
            fill_shaded(ctx, trim, 140, top, 246, S)
            outline(ctx)
    elif style == 'lamellar':
        for row in range(5):
            for col in range(12):
                x = 26 + col * 18 + (row % 2) * 9
                y = top + 18 + row * 14
                ctx.rectangle(x, y, 15, 11)
                ctx.set_source_rgb(*rgb(color, 1.15 if (row + col) % 2 else 0.95))
                ctx.fill_preserve()
                ctx.set_source_rgba(0.1, 0.05, 0.02, 0.7)
                ctx.set_line_width(1)
                ctx.stroke()
                ellipse(ctx, x + 7.5, y + 3, 1.6, 1.6)
                ctx.set_source_rgb(*rgb(trim))
                ctx.fill()
    elif style == 'tartan':
        ctx.save()
        ctx.move_to(14, S)
        ctx.curve_to(18, 210, 50, top + 4, HX - 26, top - 6)
        ctx.line_to(HX + 26, top - 6)
        ctx.curve_to(S - 50, top + 4, S - 18, 210, S - 14, S)
        ctx.close_path()
        ctx.clip()
        for i in range(-2, 14):
            ctx.rectangle(i * 22, top - 10, 7, 100)
            ctx.set_source_rgba(*rgb(trim), 0.75)
            ctx.fill()
            ctx.rectangle(0, top + i * 22, S, 5)
            ctx.set_source_rgba(0.75, 0.2, 0.15, 0.55)
            ctx.fill()
        ctx.restore()
        # broche
        ellipse(ctx, HX + 52, top + 16, 9, 9)
        ctx.set_source_rgb(0.8, 0.65, 0.25)
        ctx.fill_preserve()
        outline(ctx, 1.5)
    elif style == 'dress':
        ctx.move_to(HX - 44, top + 4)
        ctx.curve_to(HX - 30, top + 30, HX + 30, top + 30, HX + 44, top + 4)
        ctx.set_source_rgb(*rgb(trim))
        ctx.set_line_width(6)
        ctx.stroke()
    elif style == 'cloak':
        ctx.move_to(HX - 70, top + 6)
        ctx.line_to(HX - 30, S)
        ctx.move_to(HX + 70, top + 6)
        ctx.line_to(HX + 30, S)
        ctx.set_source_rgba(*rgb(trim), 0.8)
        ctx.set_line_width(5)
        ctx.stroke()
    elif style == 'toga':
        ctx.move_to(HX + 40, top - 2)
        ctx.curve_to(HX + 10, top + 40, HX - 40, top + 60, HX - 90, S)
        ctx.line_to(HX - 40, S)
        ctx.curve_to(HX, top + 70, HX + 50, top + 30, HX + 70, top + 6)
        ctx.close_path()
        fill_shaded(ctx, trim, HX - 90, top, HX + 70, S)
        outline(ctx)
        ellipse(ctx, HX + 52, top + 6, 7, 7)
        ctx.set_source_rgb(0.85, 0.7, 0.3)
        ctx.fill()
    elif style == 'doublet':
        # cuello blanco ancho (golilla)
        ctx.move_to(HX - 50, top + 2)
        ctx.curve_to(HX - 40, top + 36, HX + 40, top + 36, HX + 50, top + 2)
        ctx.curve_to(HX + 20, top + 12, HX - 20, top + 12, HX - 50, top + 2)
        fill_shaded(ctx, trim, 0, top, 0, top + 36, 1.05, 0.85)
        outline(ctx, 1.5)
    elif style == 'leather':
        ctx.move_to(HX - 80, top + 30)
        ctx.line_to(HX + 80, top + 60)
        ctx.set_source_rgb(*rgb(trim))
        ctx.set_line_width(10)
        ctx.stroke()


def neck(ctx, skin):
    ctx.rectangle(HX - 17, HY + 30, 34, 44)
    fill_shaded(ctx, skin, HX - 17, 0, HX + 17, 0, 0.95, 0.7)
    ctx.new_path()


def head(ctx, skin, round_face=False):
    rx = HRX + (4 if round_face else 0)
    # orejas
    for sign in (1, -1):
        ellipse(ctx, HX + sign * (rx - 2), HY + 4, 8, 12)
        fill_shaded(ctx, skin, 0, HY - 8, 0, HY + 16, 1.0, 0.75)
        outline(ctx, 1.5)
    ellipse(ctx, HX, HY, rx, HRY)
    g = cairo.RadialGradient(HX - 12, HY - 16, 4, HX, HY, HRY + 8)
    g.add_color_stop_rgb(0, *rgb(skin, 1.12))
    g.add_color_stop_rgb(0.65, *rgb(skin, 0.95))
    g.add_color_stop_rgb(1, *rgb(skin, 0.68))
    ctx.set_source(g)
    ctx.fill_preserve()
    outline(ctx, 2.2)


def face(ctx, spec):
    skin = SKIN[spec['skin']]
    fierce = spec.get('brows') == 'fierce'
    female = spec.get('female', False)
    hair_color = spec['hair'][1]
    brow_color = (40, 30, 24) if spec['hair'][0] == 'bald' else hair_color
    if spec.get('old'):
        brow_color = (200, 200, 196) if spec['hair'][1][0] > 150 else brow_color
    eye_y = HY - 2
    for sign in (1, -1):
        ex = HX + sign * 15
        if 'eyepatch' in spec.get('extras', []) and sign == 1:
            continue
        # ojo
        ctx.move_to(ex - 9, eye_y)
        ctx.curve_to(ex - 4, eye_y - 5, ex + 4, eye_y - 5, ex + 9, eye_y)
        ctx.curve_to(ex + 4, eye_y + 4, ex - 4, eye_y + 4, ex - 9, eye_y)
        ctx.set_source_rgb(0.95, 0.93, 0.88)
        ctx.fill_preserve()
        ctx.set_source_rgba(0.1, 0.06, 0.04, 0.9)
        ctx.set_line_width(1.4)
        ctx.stroke()
        ellipse(ctx, ex + sign * -1, eye_y, 3.6, 3.6)
        ctx.set_source_rgb(0.2, 0.13, 0.08)
        ctx.fill()
        ellipse(ctx, ex + sign * -1 - 1, eye_y - 1.2, 1, 1)
        ctx.set_source_rgb(1, 1, 1)
        ctx.fill()
        if female:
            ctx.move_to(ex - 9, eye_y - 1)
            ctx.line_to(ex - 12, eye_y - 4)
            ctx.set_source_rgb(0.1, 0.06, 0.04)
            ctx.set_line_width(1.2)
            ctx.stroke()
        # ceja
        inner = HX + sign * 6
        outer = HX + sign * 25
        drop = 3 if fierce else -1
        ctx.move_to(inner, eye_y - 9 + drop)
        ctx.curve_to(HX + sign * 13, eye_y - 14, HX + sign * 20, eye_y - 14, outer, eye_y - 10)
        ctx.set_source_rgb(*rgb(brow_color, 0.8))
        ctx.set_line_width(2.2 if female else 4)
        ctx.stroke()
    # nariz
    ctx.move_to(HX - 2, eye_y + 4)
    ctx.curve_to(HX - 5, eye_y + 16, HX - 8, eye_y + 20, HX - 3, eye_y + 22)
    ctx.line_to(HX + 5, eye_y + 21)
    ctx.set_source_rgba(*rgb(skin, 0.55), 1)
    ctx.set_line_width(2)
    ctx.stroke()
    # mejillas
    for sign in (1, -1):
        ellipse(ctx, HX + sign * 20, eye_y + 18, 8, 5)
        ctx.set_source_rgba(0.85, 0.35, 0.3, 0.18 if female else 0.1)
        ctx.fill()
    # boca
    my = eye_y + 32
    ctx.move_to(HX - 9, my)
    ctx.curve_to(HX - 3, my + (1 if fierce else 3), HX + 3, my + (1 if fierce else 3), HX + 9, my)
    ctx.set_source_rgb(0.45, 0.16, 0.14) if not female else ctx.set_source_rgb(0.7, 0.22, 0.24)
    ctx.set_line_width(2.6 if female else 2)
    ctx.stroke()
    if spec.get('old'):
        for sign in (1, -1):
            ctx.move_to(HX + sign * 22, eye_y + 2)
            ctx.line_to(HX + sign * 27, eye_y + 6)
            ctx.move_to(HX + sign * 12, eye_y + 24)
            ctx.curve_to(HX + sign * 15, eye_y + 30, HX + sign * 15, eye_y + 33, HX + sign * 13, eye_y + 36)
        ctx.set_source_rgba(*rgb(skin, 0.5), 0.8)
        ctx.set_line_width(1.3)
        ctx.stroke()


def beard(ctx, style, color):
    my = HY + 30
    ctx.save()
    if style == 'stubble':
        ellipse(ctx, HX, HY + 26, 30, 20)
        ctx.set_source_rgba(*rgb(color), 0.16)
        ctx.fill()
        ctx.restore()
        return
    if style in ('mongol', 'thin', 'goatee', 'full', 'short', 'big', 'long', 'very-long'):
        # bigote
        ctx.move_to(HX - 3, my - 7)
        if style == 'mongol':
            ctx.curve_to(HX - 14, my - 10, HX - 20, my, HX - 22, my + 16)
            ctx.move_to(HX + 3, my - 7)
            ctx.curve_to(HX + 14, my - 10, HX + 20, my, HX + 22, my + 16)
            ctx.set_source_rgb(*rgb(color))
            ctx.set_line_width(4)
            ctx.stroke()
        else:
            ctx.curve_to(HX - 12, my - 10, HX - 18, my - 4, HX - 20, my - 1)
            ctx.curve_to(HX - 12, my - 4, HX - 6, my - 4, HX, my - 4)
            ctx.curve_to(HX + 6, my - 4, HX + 12, my - 4, HX + 20, my - 1)
            ctx.curve_to(HX + 18, my - 4, HX + 12, my - 10, HX + 3, my - 7)
            ctx.close_path()
            ctx.set_source_rgb(*rgb(color))
            ctx.fill()
    length = {'thin': 14, 'goatee': 16, 'short': 22, 'full': 30, 'big': 40, 'long': 66, 'very-long': 86, 'mongol': 12}[style]
    width = {'thin': 8, 'goatee': 9, 'short': 34, 'full': 36, 'big': 42, 'long': 30, 'very-long': 32, 'mongol': 6}[style]
    if style in ('short', 'full', 'big', 'long', 'very-long'):
        ctx.move_to(HX - HRX + 2, HY + 2)
        ctx.curve_to(HX - HRX + 2, HY + 30, HX - width, my + 4, HX - width * 0.5, my + length - 10)
        ctx.curve_to(HX - 8, my + length, HX + 8, my + length, HX + width * 0.5, my + length - 10)
        ctx.curve_to(HX + width, my + 4, HX + HRX - 2, HY + 30, HX + HRX - 2, HY + 2)
        ctx.curve_to(HX + 24, my + 2, HX + 14, my + 8, HX, my + 8)
        ctx.curve_to(HX - 14, my + 8, HX - 24, my + 2, HX - HRX + 2, HY + 2)
        ctx.close_path()
        fill_shaded(ctx, color, 0, HY, 0, my + length, 1.2, 0.75)
        outline(ctx, 1.5, 0.6)
        ctx.new_path()
        for i in range(7):
            x = HX - width * 0.4 + i * width * 0.13
            ctx.move_to(x, my + 12)
            ctx.line_to(x + 2, my + length - 14)
        ctx.set_source_rgba(*rgb(color, 0.6), 0.6)
        ctx.set_line_width(1)
        ctx.stroke()
    else:
        ctx.move_to(HX - width, my + 4)
        ctx.curve_to(HX - width, my + length, HX + width, my + length, HX + width, my + 4)
        ctx.close_path()
        ctx.set_source_rgb(*rgb(color))
        ctx.fill()
    ctx.restore()


def hair_front(ctx, style, color):
    if style == 'bald':
        ellipse(ctx, HX - 12, HY - 30, 10, 6)
        ctx.set_source_rgba(1, 1, 1, 0.25)
        ctx.fill()
        return
    top = HY - HRY
    if style == 'bob':
        ctx.move_to(HX - HRX - 6, HY + 20)
        ctx.curve_to(HX - HRX - 10, top - 10, HX + HRX + 10, top - 10, HX + HRX + 6, HY + 20)
        ctx.line_to(HX + HRX - 6, HY + 20)
        ctx.curve_to(HX + HRX - 4, HY - 20, HX + 10, top + 14, HX - 30, HY - 18)
        ctx.line_to(HX - HRX + 6, HY + 20)
        ctx.close_path()
    elif style == 'parted':
        ctx.move_to(HX, top + 4)
        ctx.curve_to(HX - 30, top + 4, HX - HRX - 4, HY - 20, HX - HRX - 2, HY + 18)
        ctx.line_to(HX - HRX + 8, HY - 4)
        ctx.curve_to(HX - 24, HY - 30, HX - 8, top + 16, HX, top + 12)
        ctx.curve_to(HX + 8, top + 16, HX + 24, HY - 30, HX + HRX - 8, HY - 4)
        ctx.line_to(HX + HRX + 2, HY + 18)
        ctx.curve_to(HX + HRX + 4, HY - 20, HX + 30, top + 4, HX, top + 4)
        ctx.close_path()
    elif style == 'topknot':
        ellipse(ctx, HX + 4, top - 6, 13, 11)
        fill_shaded(ctx, color, 0, top - 18, 0, top + 6)
        outline(ctx, 1.5)
        ctx.new_path()
        ctx.move_to(HX - HRX - 2, HY - 4)
        ctx.curve_to(HX - HRX, top - 6, HX + HRX, top - 6, HX + HRX + 2, HY - 4)
        ctx.curve_to(HX + 20, top + 12, HX - 20, top + 12, HX - HRX - 2, HY - 4)
        ctx.close_path()
    else:
        thick = {'short': 14, 'cropped': 12, 'long': 18, 'wild': 22, 'curly': 16, 'curly-long': 18}.get(style, 14)
        ctx.move_to(HX - HRX - 3, HY - 2)
        ctx.curve_to(HX - HRX - 6, top - thick, HX + HRX + 6, top - thick, HX + HRX + 3, HY - 2)
        if style == 'cropped':
            for i in range(6, -1, -1):
                x = HX - HRX + 6 + i * 10
                ctx.line_to(x + 5, top + 18)
                ctx.line_to(x, top + 22)
        else:
            ctx.curve_to(HX + 26, top + 10, HX - 10, top + 2, HX - 30, top + 18)
            ctx.curve_to(HX - 34, HY - 20, HX - HRX, HY - 16, HX - HRX - 3, HY - 2)
        ctx.close_path()
    fill_shaded(ctx, color, 0, top - 20, 0, HY + 10)
    outline(ctx, 1.8)
    if style in ('curly', 'curly-long', 'wild'):
        for i in range(8):
            a = math.pi + i * math.pi / 7
            ellipse(ctx, HX + math.cos(a) * (HRX + 2), HY - 10 + math.sin(a) * (HRY - 2), 8, 7)
            ctx.set_source_rgb(*rgb(color, 0.9 + (i % 2) * 0.2))
            ctx.fill()


def headgear(ctx, kind, spec):
    top = HY - HRY
    if kind == 'guan-cap':
        ctx.move_to(HX - HRX - 2, HY - 16)
        ctx.curve_to(HX - HRX, top - 28, HX + HRX, top - 28, HX + HRX + 2, HY - 16)
        ctx.curve_to(HX + 20, HY - 24, HX - 20, HY - 24, HX - HRX - 2, HY - 16)
        fill_shaded(ctx, (40, 110, 60), 0, top - 28, 0, HY - 16)
        outline(ctx)
        ellipse(ctx, HX, top - 16, 10, 8)
        fill_shaded(ctx, (40, 110, 60), 0, top - 24, 0, top - 8)
        outline(ctx, 1.5)
        for sign in (1, -1):
            ctx.move_to(HX + sign * 30, top - 2)
            ctx.curve_to(HX + sign * 54, top + 4, HX + sign * 60, top + 30, HX + sign * 56, top + 60)
            ctx.set_source_rgb(0.15, 0.4, 0.22)
            ctx.set_line_width(5)
            ctx.stroke()
    elif kind == 'bronze-helmet':
        ctx.move_to(HX - HRX - 6, HY + 4)
        ctx.curve_to(HX - HRX - 8, top - 30, HX + HRX + 8, top - 30, HX + HRX + 6, HY + 4)
        ctx.line_to(HX + HRX - 6, HY + 4)
        ctx.line_to(HX + HRX - 10, HY - 14)
        ctx.curve_to(HX + 10, HY - 22, HX - 10, HY - 22, HX - HRX + 10, HY - 14)
        ctx.line_to(HX - HRX + 6, HY + 4)
        ctx.close_path()
        fill_shaded(ctx, (196, 140, 60), HX - 40, top - 20, HX + 40, HY, 1.35, 0.6)
        outline(ctx)
        # cresta
        ctx.move_to(HX - 34, top - 4)
        ctx.curve_to(HX - 30, top - 50, HX + 30, top - 50, HX + 34, top - 4)
        ctx.curve_to(HX + 20, top - 22, HX - 20, top - 22, HX - 34, top - 4)
        fill_shaded(ctx, (170, 30, 30), 0, top - 50, 0, top)
        outline(ctx, 1.5)
    elif kind == 'crown':
        if 'veil' in spec.get('extras', []):
            ctx.move_to(HX - HRX - 10, HY + 30)
            ctx.curve_to(HX - HRX - 14, top - 16, HX + HRX + 14, top - 16, HX + HRX + 10, HY + 30)
            ctx.line_to(HX + HRX + 18, 196)
            ctx.line_to(HX + HRX - 2, 190)
            ctx.curve_to(HX + HRX + 2, HY - 10, HX + 20, top + 2, HX, top + 2)
            ctx.curve_to(HX - 20, top + 2, HX - HRX - 2, HY - 10, HX - HRX + 2, 190)
            ctx.line_to(HX - HRX - 18, 196)
            ctx.close_path()
            ctx.set_source_rgba(0.97, 0.95, 0.9, 0.9)
            ctx.fill_preserve()
            outline(ctx, 1.5, 0.6)
        ctx.new_path()
        base = top + 2
        ctx.move_to(HX - 30, base)
        for i in range(7):
            x = HX - 30 + i * 10
            ctx.line_to(x + 5, base - (16 if i % 2 == 0 else 10))
            ctx.line_to(x + 10, base)
        ctx.line_to(HX + 32, base + 8)
        ctx.line_to(HX - 32, base + 8)
        ctx.close_path()
        ctx.set_source(tx.gold_gradient(HX - 30, base - 16, HX + 30, base + 8))
        ctx.fill_preserve()
        outline(ctx, 1.5)
        for i in range(3):
            ellipse(ctx, HX - 16 + i * 16, base + 3, 3, 3)
            ctx.set_source_rgb(0.7, 0.05, 0.1)
            ctx.fill()
    elif kind == 'scholar-cap':
        ctx.rectangle(HX - 24, top - 22, 48, 26)
        fill_shaded(ctx, (24, 22, 24), 0, top - 22, 0, top + 4)
        outline(ctx)
        ctx.rectangle(HX - 36, top + 2, 72, 8)
        fill_shaded(ctx, (30, 28, 30), 0, top, 0, top + 10)
        outline(ctx, 1.5)
        ctx.rectangle(HX - 4, top - 36, 8, 16)
        ctx.set_source_rgb(0.18, 0.16, 0.18)
        ctx.fill()
    elif kind == 'turban':
        ellipse(ctx, HX, top + 4, HRX + 10, 28)
        fill_shaded(ctx, (238, 234, 224), 0, top - 24, 0, top + 32, 1.05, 0.75)
        outline(ctx)
        for i in range(4):
            ctx.new_path()
            ctx.move_to(HX - HRX - 6 + i * 4, top + 14 - i * 9)
            ctx.curve_to(HX - 10, top + 20 - i * 10, HX + 10, top - i * 10, HX + HRX + 6 - i * 4, top - 4 - i * 6)
            ctx.set_source_rgba(0.5, 0.45, 0.4, 0.6)
            ctx.set_line_width(1.4)
            ctx.stroke()
        ellipse(ctx, HX, top - 22, 12, 8)
        ctx.set_source_rgb(0.15, 0.45, 0.3)
        ctx.fill()
    elif kind == 'big-turban':
        ellipse(ctx, HX, top - 10, HRX + 22, 50)
        fill_shaded(ctx, (244, 242, 236), 0, top - 60, 0, top + 40, 1.05, 0.72)
        outline(ctx)
        for i in range(6):
            ctx.new_path()
            ctx.arc(HX, top + 60, 60 + i * 9, math.pi * 1.15, math.pi * 1.85)
            ctx.set_source_rgba(0.55, 0.5, 0.45, 0.5)
            ctx.set_line_width(1.4)
            ctx.stroke()
        ellipse(ctx, HX, top - 8, 9, 11)
        ctx.set_source_rgb(0.75, 0.1, 0.12)
        ctx.fill_preserve()
        outline(ctx, 1.5)
        ellipse(ctx, HX - 2, top - 11, 2.5, 3)
        ctx.set_source_rgba(1, 0.8, 0.8, 0.9)
        ctx.fill()
        # pluma
        ctx.move_to(HX, top - 16)
        ctx.curve_to(HX - 4, top - 50, HX + 14, top - 70, HX + 6, top - 92)
        ctx.curve_to(HX + 22, top - 70, HX + 12, top - 40, HX + 3, top - 16)
        fill_shaded(ctx, (250, 250, 250), 0, top - 92, 0, top - 16, 1.0, 0.75)
        outline(ctx, 1.2, 0.6)
    elif kind == 'joseon-helmet':
        ctx.move_to(HX - HRX - 8, HY - 8)
        ctx.curve_to(HX - HRX - 8, top - 26, HX + HRX + 8, top - 26, HX + HRX + 8, HY - 8)
        ctx.close_path()
        fill_shaded(ctx, (44, 40, 40), HX - 40, top - 26, HX + 40, HY, 1.5, 0.6)
        outline(ctx)
        ctx.rectangle(HX - HRX - 16, HY - 14, 2 * HRX + 32, 8)
        fill_shaded(ctx, (190, 150, 60), 0, HY - 14, 0, HY - 6, 1.3, 0.7)
        outline(ctx, 1.5)
        for sign in (1, -1):
            ctx.rectangle(HX + sign * (HRX + 2) - (14 if sign > 0 else 0), HY - 8, 14, 46)
            fill_shaded(ctx, (120, 28, 30), 0, HY - 8, 0, HY + 38)
            outline(ctx, 1.5)
        ctx.move_to(HX, top - 22)
        ctx.line_to(HX, top - 46)
        ctx.set_source_rgb(0.75, 0.6, 0.25)
        ctx.set_line_width(3)
        ctx.stroke()
        for i in range(7):
            ctx.move_to(HX, top - 44)
            ctx.line_to(HX - 12 + i * 4, top - 22)
        ctx.set_source_rgb(0.8, 0.12, 0.12)
        ctx.set_line_width(2.5)
        ctx.stroke()
    elif kind == 'luther-cap':
        ctx.move_to(HX - HRX - 8, HY + 16)
        ctx.curve_to(HX - HRX - 12, top - 20, HX + HRX + 12, top - 20, HX + HRX + 8, HY + 16)
        ctx.line_to(HX + HRX - 4, HY + 16)
        ctx.curve_to(HX + HRX - 2, HY - 20, HX + 20, top + 10, HX, top + 10)
        ctx.curve_to(HX - 20, top + 10, HX - HRX + 2, HY - 20, HX - HRX + 4, HY + 16)
        ctx.close_path()
        fill_shaded(ctx, (30, 28, 30), 0, top - 20, 0, HY + 16, 1.6, 0.8)
        outline(ctx)
    elif kind == 'laurel':
        for side in (1, -1):
            for i in range(7):
                a = math.pi * (1.05 + i * 0.065) if side < 0 else math.pi * (1.95 - i * 0.065)
                x = HX + math.cos(a) * (HRX + 2)
                y = HY - 14 + math.sin(a) * (HRY - 6)
                ctx.save()
                ctx.translate(x, y)
                ctx.rotate(a + (math.pi / 2.6) * side)
                ellipse(ctx, 0, 0, 9, 4)
                ctx.restore()
                ctx.set_source_rgb(0.3 + (i % 2) * 0.08, 0.55, 0.22)
                ctx.fill_preserve()
                outline(ctx, 1, 0.6)
    elif kind == 'fur-hat':
        ctx.move_to(HX - HRX + 2, HY - 20)
        ctx.curve_to(HX - 26, top - 44, HX + 26, top - 44, HX + HRX - 2, HY - 20)
        ctx.close_path()
        fill_shaded(ctx, (150, 40, 34), 0, top - 44, 0, HY - 20)
        outline(ctx)
        for i in range(11):
            ellipse(ctx, HX - HRX - 2 + i * 8, HY - 20 + abs(i - 5) * 0.6, 8, 9)
            ctx.set_source_rgb(*rgb((120, 90, 60), 0.9 + (i % 2) * 0.25))
            ctx.fill()
        ellipse(ctx, HX, top - 36, 5, 5)
        ctx.set_source_rgb(0.8, 0.65, 0.25)
        ctx.fill()
    elif kind == 'hood':
        color = spec.get('hood', (96, 72, 48))
        ctx.move_to(HX - HRX - 16, 196)
        ctx.curve_to(HX - HRX - 26, top - 40, HX + HRX + 26, top - 40, HX + HRX + 16, 196)
        ctx.line_to(HX + HRX - 2, 190)
        ctx.curve_to(HX + HRX + 4, HY - 20, HX + 24, top + 4, HX, top + 4)
        ctx.curve_to(HX - 24, top + 4, HX - HRX - 4, HY - 20, HX - HRX + 2, 190)
        ctx.close_path()
        fill_shaded(ctx, color, 0, top - 40, 0, 196)
        outline(ctx)
        # sombra dentro de la capucha
        ellipse(ctx, HX, top + 14, HRX - 2, 14)
        ctx.set_source_rgba(0, 0, 0, 0.35)
        ctx.fill()


def extras(ctx, spec):
    ex = spec.get('extras', [])
    if 'mask' in ex:
        ctx.move_to(HX - HRX + 2, HY + 8)
        ctx.curve_to(HX - 20, HY + 6, HX + 20, HY + 6, HX + HRX - 2, HY + 8)
        ctx.curve_to(HX + HRX - 6, HY + 40, HX + 10, HY + 50, HX, HY + 52)
        ctx.curve_to(HX - 10, HY + 50, HX - HRX + 6, HY + 40, HX - HRX + 2, HY + 8)
        fill_shaded(ctx, (110, 30, 26), 0, HY, 0, HY + 52)
        outline(ctx, 1.5)
    if 'eyepatch' in ex:
        ctx.move_to(HX - HRX + 2, HY - 16)
        ctx.line_to(HX + HRX, HY + 4)
        ctx.set_source_rgb(0.1, 0.08, 0.06)
        ctx.set_line_width(2.5)
        ctx.stroke()
        ellipse(ctx, HX + 15, HY - 2, 10, 8)
        ctx.set_source_rgb(0.1, 0.08, 0.06)
        ctx.fill()
    if 'scar' in ex:
        ctx.move_to(HX - 26, HY - 14)
        ctx.line_to(HX - 12, HY + 14)
        ctx.set_source_rgba(0.6, 0.2, 0.18, 0.9)
        ctx.set_line_width(2)
        ctx.stroke()
    if 'torc' in ex:
        ctx.arc(HX, HY + 52, 26, math.pi * 0.05, math.pi * 0.95)
        ctx.set_source(tx.gold_gradient(HX - 26, HY + 40, HX + 26, HY + 80))
        ctx.set_line_width(7)
        ctx.stroke()
        for sign in (1, -1):
            ellipse(ctx, HX + sign * 25, HY + 58, 6, 6)
            ctx.set_source(tx.gold_gradient(HX - 30, HY + 50, HX + 30, HY + 64))
            ctx.fill()
    if 'pearls' in ex:
        for i in range(9):
            a = math.pi * (0.15 + i * 0.0875)
            ellipse(ctx, HX + math.cos(a) * 34, HY + 58 + math.sin(a) * 16, 3.2, 3.2)
            ctx.set_source_rgb(0.96, 0.94, 0.9)
            ctx.fill_preserve()
            outline(ctx, 0.8, 0.5)


def prop_front(ctx, prop):
    if prop == 'scroll':
        ctx.save()
        ctx.translate(178, 212)
        ctx.rotate(-0.35)
        ctx.rectangle(-34, -14, 68, 28)
        fill_shaded(ctx, (232, 214, 170), 0, -14, 0, 14, 1.05, 0.8)
        outline(ctx, 1.5)
        for x in (-34, 34):
            ellipse(ctx, x, 0, 6, 16)
            fill_shaded(ctx, (150, 100, 50), 0, -16, 0, 16)
            outline(ctx, 1.2)
        ctx.restore()
    elif prop == 'book':
        ctx.save()
        ctx.translate(176, 214)
        ctx.rotate(-0.2)
        ctx.rectangle(-30, -24, 60, 46)
        fill_shaded(ctx, (90, 40, 30), 0, -24, 0, 22, 1.2, 0.7)
        outline(ctx, 1.8)
        ctx.rectangle(-26, 16, 52, 6)
        ctx.set_source_rgb(0.92, 0.88, 0.78)
        ctx.fill()
        ctx.move_to(0, -16)
        ctx.line_to(0, 8)
        ctx.move_to(-8, -8)
        ctx.line_to(8, -8)
        ctx.set_source(tx.gold_gradient(-8, -16, 8, 8))
        ctx.set_line_width(3)
        ctx.stroke()
        ctx.restore()
    elif prop == 'quill':
        ctx.save()
        ctx.translate(186, 210)
        ctx.rotate(0.5)
        ctx.move_to(0, 40)
        ctx.curve_to(-14, 10, -10, -30, 0, -46)
        ctx.curve_to(10, -30, 14, 10, 0, 40)
        fill_shaded(ctx, (246, 244, 236), -14, -46, 14, 40, 1.0, 0.75)
        outline(ctx, 1.2)
        ctx.move_to(0, 40)
        ctx.line_to(0, -40)
        ctx.set_source_rgba(0.5, 0.45, 0.4, 0.8)
        ctx.set_line_width(1)
        ctx.stroke()
        ctx.restore()
    elif prop == 'dagger':
        ctx.save()
        ctx.translate(186, 214)
        ctx.rotate(-0.6)
        ctx.move_to(0, -40)
        ctx.line_to(7, 6)
        ctx.line_to(-7, 6)
        ctx.close_path()
        fill_shaded(ctx, (214, 218, 224), -7, -40, 7, 6)
        outline(ctx, 1.2)
        ctx.rectangle(-14, 6, 28, 6)
        ctx.set_source_rgb(0.5, 0.4, 0.25)
        ctx.fill()
        ctx.rectangle(-4, 12, 8, 22)
        ctx.set_source_rgb(0.3, 0.18, 0.1)
        ctx.fill()
        ctx.restore()


def finish(rgba):
    """Toque pintado: ruido suave, un poco de desenfoque y viñeta."""
    img = rgba[..., :3].astype(np.float32)
    noise = tx.fbm(S, S, 77, 4, 16)[..., None]
    img = img * (0.92 + 0.16 * noise)
    img = cv2.GaussianBlur(img, (0, 0), 0.6) * 0.5 + img * 0.5
    img *= tx.vignette(S, S, 0.45)[..., None]
    return np.dstack([tx.to_u8(img), rgba[..., 3]])


def render_portrait(cid):
    spec = CHARACTERS[cid]
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, S, S)
    ctx = cairo.Context(surf)
    ctx.set_line_cap(cairo.LINE_CAP_ROUND)
    ctx.set_line_join(cairo.LINE_JOIN_ROUND)
    skin = SKIN[spec['skin']]
    hair_style, hair_color = spec['hair']
    background(ctx, spec['era'])
    prop_behind(ctx, spec.get('prop'))
    hair_back(ctx, hair_style, hair_color)
    style, color, trim = spec['body']
    neck(ctx, skin)
    body(ctx, style, color, trim)
    head(ctx, skin, spec.get('round_face', False))
    face(ctx, spec)
    if spec.get('beard'):
        beard(ctx, *spec['beard'])
    if spec.get('head') not in ('luther-cap', 'hood', 'big-turban', 'turban', 'joseon-helmet', 'bronze-helmet', 'fur-hat'):
        hair_front(ctx, hair_style, hair_color)
    if spec.get('head'):
        headgear(ctx, spec['head'], spec)
    extras(ctx, spec)
    prop_front(ctx, spec.get('prop'))
    rgba = finish(tx.rgba_from_surface(surf))
    return cv2.resize(rgba, (OUT_SIZE, OUT_SIZE), interpolation=cv2.INTER_AREA)


def render_token(portrait):
    """Recorte redondo del retrato para las figuras del tablero."""
    size = portrait.shape[0]
    mask = np.zeros((size * 4, size * 4), np.uint8)
    cv2.circle(mask, (size * 2, size * 2), size * 2 - 4, 255, -1, cv2.LINE_AA)
    mask = cv2.resize(mask, (size, size), interpolation=cv2.INTER_AREA)
    # encuadre: un poco más cerca de la cara
    zoom = cv2.resize(portrait, None, fx=1.18, fy=1.18, interpolation=cv2.INTER_CUBIC)
    off_x = (zoom.shape[1] - size) // 2
    off_y = int((HY / S) * zoom.shape[0] - size * 0.48)
    off_y = max(0, min(off_y, zoom.shape[0] - size))
    crop = zoom[off_y:off_y + size, off_x:off_x + size].copy()
    crop[..., 3] = mask
    return crop
