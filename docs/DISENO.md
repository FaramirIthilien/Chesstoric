# Chesstoric — Documento de diseño (v0.12)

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
- **Origen:** Oriental, Occidental o **Mítico** (América cuenta como Occidente). Un personaje Mítico cuenta a la vez como Oriental y como Occidental para las sinergias de origen.

Los personajes de costo 5 tienen además un **rasgo único** propio (ver más abajo).

Balance del elenco: 5 personajes por era; Genio militar tiene 5, Sabio 4, Héroe 3 y Guerrero 3; hay 6 orientales, 6 occidentales y 3 míticos (Aníbal, Julio César y Saladino), así que cada origen suma 9 para sus sinergias.

## Tecnología (TEC)

Cada personaje tiene puntos de Tecnología según su era: **Antigüedad 0, Medieval 10, Edad Moderna 20**. Cada punto potencia un 1% el daño, la curación y los escudos de su habilidad (no las duraciones). Para compensar, las eras antiguas tienen stats base más altos (vida, ataque, armadura), que se definen en la Fase 2. La sinergia de Edad Moderna suma TEC extra a todo el equipo.

## Elenco (15)

| Personaje | Costo | Era | Rol | Origen | Habilidad |
|---|---|---|---|---|---|
| Guan Yu | 1 | Antigüedad | Guerrero | Oriental | Guadaña del Dragón: golpe en arco a enemigos adyacentes |
| Aníbal | 1 | Antigüedad | Genio militar | Mítico | Media luna (Cannas): los aliados cercanos rodean a su objetivo y todos le hacen +30% de daño por 3 s |
| Isabel la Católica | 1 | Medieval | Sabio | Occidental | Reina de Castilla: cura al aliado con menos vida y le da +20 de armadura por 3 s |
| William Wallace | 1 | Medieval | Héroe | Occidental | Corazón valiente: atrae a los enemigos cercanos y gana +30 de armadura por 3 s |
| Juana de Arco | 2 | Medieval | Héroe | Occidental | Estandarte: escudo a aliados cercanos |
| Confucio | 2 | Antigüedad | Sabio | Oriental | Armonía: enemigos cercanos hacen 30% menos daño por 3 s |
| Miyamoto Musashi | 2 | Edad Moderna | Héroe | Oriental | Dos espadas: ataca dos veces por 4 s |
| Saladino | 3 | Medieval | Guerrero | Mítico | Carga: daño extra al primer objetivo |
| Yi Sun-sin | 3 | Edad Moderna | Genio militar | Oriental | Barcos tortuga: escudo a la línea trasera aliada |
| Martín Lutero | 3 | Edad Moderna | Sabio | Occidental | Las 95 tesis: quita escudos y mejoras a los enemigos cercanos y los silencia por 2 s |
| Boudica | 4 | Antigüedad | Guerrero | Occidental | Carro de guerra: atraviesa la línea enemiga dañando a todos a su paso |
| Julio César | 4 | Antigüedad | Genio militar | Mítico | Veni, vidi, vici: aliados +30% de daño por 4 s |
| Solimán el Magnífico | 4 | Edad Moderna | Genio militar | Oriental | El Legislador: aliados ganan +20 de armadura y +20% de velocidad de ataque por 4 s |
| Gengis Kan | 5 | Medieval | Genio militar | Oriental | Horda: invoca 2 jinetes temporales |
| René Descartes | 5 | Edad Moderna | Sabio | Occidental | Pienso, luego existo: destierra a 2 enemigos del combate por 3 s |

Distribución por costo: 4 / 3 / 3 / 3 / 2 (un costo 5 de cada origen).

**Rasgos únicos de costo 5** (siempre activos, no se combinan con nadie):

| Personaje | Rasgo único | Efecto |
|---|---|---|
| Gengis Kan | Gran Kan | Cada vez que muere un enemigo, todos los aliados ganan +5% de velocidad de ataque hasta el fin del combate |
| René Descartes | Duda metódica | La primera habilidad enemiga que lo afecta en cada combate se anula |

## Sinergias

Se cuentan personajes **distintos** en el tablero. Los Míticos suman 1 a Oriental y 1 a Occidental.

| Rasgo | Umbrales | Bonus |
|---|---|---|
| Antigüedad | 2 / 4 | +100 / +250 de vida a todo el equipo |
| Medieval | 2 / 4 | +10% / +30% de velocidad de ataque |
| Edad Moderna | 2 / 4 | +10 / +25 de Tecnología a todo el equipo |
| Héroe | 2 / 3 | +10 / +25 de armadura a Héroes |
| Guerrero | 2 / 3 | +5 / +15 de daño de ataque a Guerreros |
| Sabio | 2 / 4 | +3 / +8 de maná por segundo a Sabios |
| Genio militar | 2 / 4 | Después de su maniobra, los Genios militares hacen +15% / +35% de daño por 4 s |
| Oriental | 3 / 6 | 15% / 35% de probabilidad de esquivar ataques |
| Occidental | 3 / 6 | 15% / 35% de golpe crítico (× 1.5 de daño) |

Héroe y Guerrero tienen 3 personajes, por eso su umbral alto es 3; Sabio y Genio militar llegan al bonus alto con 4.

## Maniobras de Genio militar

Genio militar es el rol que ataca la retaguardia (parecido a un asesino), pero cada uno llega de una forma propia, basada en una táctica histórica. La **maniobra** es innata: ocurre al empezar cada combate aunque la sinergia no esté activa. La sinergia solo suma daño después de la maniobra.

El objetivo de la maniobra es el **carry** enemigo: la unidad con más ataque × estrellas en las dos filas de atrás del rival (si no hay nadie atrás, la de más ataque × estrellas de todo el tablero).

| Personaje | Maniobra | Efecto al inicio del combate |
|---|---|---|
| Aníbal | Cruce de los Alpes | Aparece por el borde lateral del tablero, en la casilla libre más cercana al carry, y lo ataca primero |
| Julio César | Cruce del Rubicón | Avanza hasta quedar al lado del carry; los enemigos que estaban en su camino pierden 20 de armadura por 3 s |
| Yi Sun-sin | Ala de grulla | Se coloca al costado del carry y los 2 aliados más cercanos a él ganan un escudo de 100 |
| Solimán el Magnífico | Cañones de asedio | No se mueve: dispara al carry desde su lugar y le hace daño igual a 2 ataques |
| Gengis Kan | Retirada fingida | Retrocede una casilla; el primer enemigo que lo alcanza queda aislado: recibe +50% de daño por 3 s. Después salta al carry |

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
- [ ] Tooltips (Fase 6): Gengis Kan, Isabel la Católica y Martín Lutero llevan un dato histórico breve y honesto (conquistas y masacres; Inquisición y expulsión de los judíos en 1492; escritos antijudíos).
- [ ] Aníbal quedó en costo 1 para mantener la distribución; ser Mítico lo hace fuerte para ese costo. Revisar jugando.
- [ ] Ajustar umbrales de origen si los Míticos los vuelven demasiado fáciles (hoy 3 / 6, con 9 personajes por origen).
- [ ] Genio militar tiene 5 personajes con salto a la retaguardia: revisar jugando que no sea demasiado fuerte al inicio del combate.
- [ ] Genio militar tiene 5 personajes y Héroe y Guerrero 3; si hace falta, rebalancear en el roadmap.
