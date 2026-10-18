# Chesstoric — Documento de diseño (v0.10)

> Fase 1. Una página con las reglas del MVP. Los números son un punto de partida: se ajustan jugando.

## Loop principal

Compro personajes, los ubico, pelean solos, gano oro, repito hasta que un jugador llegue a 0 de vida.

## Reglas base

| Regla | Valor |
|---|---|
| Modo | 1 jugador contra 1 rival de IA |
| Vida del jugador | 100 |
| Oro inicial | 2 |
| Tablero | 4 filas × 7 columnas por lado |
| Banca | 9 lugares |
| Tienda | 5 cartas, refrescar cuesta 2 de oro |
| Unidades en tablero | = nivel del jugador |
| Nivel inicial / máximo | 1 / 8 |
| XP | +2 gratis por ronda; comprar 4 XP cuesta 4 de oro |
| XP para subir (nivel 1→2 … 7→8) | 2, 6, 10, 20, 36, 48, 72 |
| Estrellas | 3 copias iguales → 1 de una estrella más (encadenable) |
| Escalado de estrellas | ★★ = vida y ataque × 1.8 · ★★★ = × 3.2 |
| Vender | devuelve costo × estrellas |

## Ronda

1. **Planificación:** comprar, vender, refrescar, subir de nivel, mover unidades.
2. **Combate:** automático, máximo 30 s. Daño = ataque × 100 / (100 + armadura). Maná: +10 al atacar, +5 al recibir; maná llena → habilidad.
3. **Resultado:** el perdedor recibe daño = 2 + suma de estrellas de las unidades rivales vivas. Cada 5 rondas sube el daño base.
4. **Ingreso:** 5 base + interés (+1 cada 10 de oro, máx +5) + racha (2-3 = +1, 4 = +2, 5+ = +3) + 1 si ganó.

Rondas 1 a 3 contra **bandidos** fijos; desde la ronda 4, contra el rival de IA.

## Rasgos

Cada personaje tiene tres rasgos:

- **Era:** Antigüedad, Medieval, Edad Moderna (1492–1789)
- **Rol:** Héroe, Guerrero, Sabio, Genio militar
- **Origen:** Oriental, Occidental (América cuenta como Occidente)

Balance del elenco: 5 personajes por era (cada una con 3 de un origen y 2 del otro); Héroe, Sabio y Genio militar tienen 4 y Guerrero 3; hay 7 orientales y 8 occidentales.

## Elenco (15)

| Personaje | Costo | Era | Rol | Origen | Habilidad |
|---|---|---|---|---|---|
| Leónidas | 1 | Antigüedad | Héroe | Occidental | Muro de escudos: recibe 50% menos daño por 3 s |
| Guan Yu | 1 | Antigüedad | Guerrero | Oriental | Guadaña del Dragón: golpe en arco a enemigos adyacentes |
| Isabel la Católica | 1 | Medieval | Sabio | Occidental | Reina de Castilla: cura al aliado con menos vida y le da +20 de armadura por 3 s |
| William Wallace | 1 | Medieval | Héroe | Occidental | Corazón valiente: atrae a los enemigos cercanos y gana +30 de armadura por 3 s |
| Juana de Arco | 2 | Medieval | Héroe | Occidental | Estandarte: escudo a aliados cercanos |
| Confucio | 2 | Antigüedad | Sabio | Oriental | Armonía: enemigos cercanos hacen 30% menos daño por 3 s |
| Miyamoto Musashi | 2 | Edad Moderna | Héroe | Oriental | Dos espadas: ataca dos veces por 4 s |
| Saladino | 3 | Medieval | Guerrero | Oriental | Carga: daño extra al primer objetivo |
| Yi Sun-sin | 3 | Edad Moderna | Genio militar | Oriental | Barcos tortuga: escudo a la línea trasera aliada |
| William Shakespeare | 3 | Edad Moderna | Sabio | Occidental | Ser o no ser: aturde por 2 s al enemigo con más vida |
| Boudica | 4 | Antigüedad | Guerrero | Occidental | Carro de guerra: atraviesa la línea enemiga dañando a todos a su paso |
| Julio César | 4 | Antigüedad | Genio militar | Occidental | Veni, vidi, vici: aliados +30% de daño por 4 s |
| Solimán el Magnífico | 4 | Edad Moderna | Genio militar | Oriental | El Legislador: aliados ganan +20 de armadura y +20% de velocidad de ataque por 4 s |
| Gengis Kan | 5 | Medieval | Genio militar | Oriental | Horda: invoca 2 jinetes temporales |
| René Descartes | 5 | Edad Moderna | Sabio | Occidental | Pienso, luego existo: destierra a 2 enemigos del combate por 3 s |

Distribución por costo: 4 / 3 / 3 / 3 / 2 (un costo 5 de cada origen).

## Sinergias

Se cuentan personajes **distintos** en el tablero.

| Rasgo | Umbrales | Bonus |
|---|---|---|
| Antigüedad | 2 / 4 | +100 / +250 de vida a todo el equipo |
| Medieval | 2 / 4 | +10% / +30% de velocidad de ataque |
| Edad Moderna | 2 / 4 | +15% / +35% de poder de habilidad a todo el equipo |
| Héroe | 2 / 4 | +10 / +25 de armadura a Héroes |
| Guerrero | 2 / 3 | +5 / +15 de daño de ataque a Guerreros |
| Sabio | 2 / 4 | +3 / +8 de maná por segundo a Sabios |
| Genio militar | 2 / 4 | Por definir |
| Oriental | 3 / 6 | 15% / 35% de probabilidad de esquivar ataques |
| Occidental | 3 / 6 | 15% / 35% de golpe crítico (× 1.5 de daño) |

Guerrero tiene 3 personajes, por eso su umbral alto es 3; los roles con 4 personajes llegan al bonus alto con 4.

## Estados especiales

**Desterrado** (habilidad de René Descartes):

- La unidad sale del tablero durante la duración: no ataca, no se mueve, no gana maná, no recibe daño y no puede ser objetivo.
- Mientras está desterrada **no cuenta para las sinergias de su equipo**. Las sinergias de ese equipo se recalculan al momento: si con ella llegaban a un umbral y sin ella no, el bonus se pierde hasta que vuelva.
- Al terminar vuelve a su casilla, o a la casilla libre más cercana si está ocupada, y las sinergias se recalculan de nuevo.
- Si todas las unidades vivas de un equipo están desterradas, el combate sigue corriendo hasta que vuelvan o se acabe el tiempo.

## Tienda

**Pool compartido** (copias de *cada* personaje según su costo):

| Costo | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Copias | 29 | 22 | 18 | 12 | 10 |

**Probabilidades por nivel** (% de cada costo):

| Nivel | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| 1 | 100 | 0 | 0 | 0 | 0 |
| 2 | 100 | 0 | 0 | 0 | 0 |
| 3 | 75 | 25 | 0 | 0 | 0 |
| 4 | 55 | 30 | 15 | 0 | 0 |
| 5 | 45 | 33 | 20 | 2 | 0 |
| 6 | 40 | 35 | 20 | 5 | 0 |
| 7 | 30 | 35 | 25 | 9 | 1 |
| 8 | 20 | 30 | 30 | 15 | 5 |

Los niveles 3, 6 y 8 vienen de la guía; el resto es interpolado y se ajusta jugando.

## Fin de partida

Gana el jugador que deja al otro en 0 de vida. Botón "Jugar de nuevo" crea una partida nueva.

## Decisiones abiertas

- [ ] Stats base por costo (vida, ataque, velocidad, rango, armadura, maná): se definen en la Fase 2.
- [ ] Tooltips (Fase 6): Gengis Kan e Isabel la Católica llevan un dato histórico breve y honesto (conquistas y masacres; Inquisición y expulsión de los judíos en 1492).
- [ ] Bonus de Genio militar: por definir.
- [ ] Guerrero tiene 3 personajes y los otros roles 4; si hace falta, sumar uno en el roadmap.
