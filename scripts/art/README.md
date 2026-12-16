# Arte de Chesstoric

Todo el arte se dibuja con código (no se usan imágenes de otros juegos) y se guarda en
`public/assets/art/`. Los PNG generados se suben al repo, así el juego no necesita Python para
compilarse.

```bash
pip install cairocffi opencv-python-headless numpy
python3 scripts/art/generate.py
```

| Archivo | Qué es |
|---|---|
| `generate.py` | Fondo, tableros en perspectiva, banca, paneles, botones, cartas, base de las figuras |
| `portraits.py` | Retratos de los 15 personajes, los 3 bandidos y el jinete (ficha de datos por personaje) |
| `textures.py` | Ruido, piedra, madera, pasto, cuero y marcos dorados |

- Las esquinas de los tableros en perspectiva están en `src/ui/layout.json`. La UI y este
  generador leen el mismo archivo: si las cambiás, volvé a generar el arte.
- Para usar arte hecho a mano, reemplazá el PNG con el mismo nombre y tamaño
  (retratos 128 × 128 en `portraits/`, fichas redondas 128 × 128 con fondo transparente en `tokens/`).
