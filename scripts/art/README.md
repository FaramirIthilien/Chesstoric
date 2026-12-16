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
| `generate.py` | Fondo, textura del tablero 3D, madera, piedra, paneles, botones y cartas |
| `portraits.py` | Retratos de los 15 personajes, los 3 bandidos y el jinete (para la tienda y la paleta del simulador) |
| `textures.py` | Ruido, piedra, madera, pasto, cuero y marcos dorados |

- Los modelos 3D de los personajes no salen de acá: se arman con código en `src/ui3d/models.ts`.
- Para usar arte hecho a mano, reemplazá el PNG con el mismo nombre y tamaño
  (retratos 128 × 128 en `portraits/`; `board.png` es el tablero de 7 × 8 casillas de 96 px).
