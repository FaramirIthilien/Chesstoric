# Chesstoric — Documento de diseño (v1.3)

> Fase 1. Una página con las reglas del MVP. Los números son un punto de partida: se ajustan jugando.

## Loop principal

Compro personajes, los ubico, pelean solos, gano Gloria, repito hasta que un jugador llegue a 0 de vida.

## Reglas base

**Gloria** es la moneda del juego: se gana cada ronda y se gasta en la tienda, en refrescar y en XP.

| Regla | Valor |
|---|---|
| Modo | 1 jugador contra 1 rival de IA |
| Vida del jugador | 100 |
| Gloria inicial | 2 |
| Tablero | 4 filas × 7 columnas por lado |
| Banca | 9 lugares |
| Tienda | 5 cartas, refrescar cuesta 2 de Gloria |
| Unidades en tablero | = nivel del jugador |
| Nivel inicial / máximo | 1 / 8 |
| XP | +2 gratis por ronda; comprar 4 XP cuesta 4 de Gloria |
| XP para subir (nivel 1→2 … 7→8) | 2, 6, 10, 20, 36, 48, 72 |
| Estrellas | 3 copias iguales → 1 de una estrella más (encadenable) |
| Escalado de estrellas | ★★ = vida y ataque × 1.8 · ★★★ = × 3.2 |
| Vender | devuelve costo × estrellas |

## Ronda

1. **Planificación:** comprar, vender, refrescar, subir de nivel, mover unidades.
2. **Combate:** automático, máximo 30 s. Daño = ataque × 100 / (100 + armadura). **Determinación** (el recurso de las habilidades): +10 al atacar, +5 al recibir daño; con la Determinación llena lanza su habilidad y vuelve a 0.
3. **Resultado:** el perdedor recibe daño = 2 + suma de estrellas de las unidades rivales vivas. Cada 5 rondas sube el daño base.
4. **Ingreso:** 5 base + interés (+1 cada 10 de Gloria, máx +5) + racha (2-3 = +1, 4 = +2, 5+ = +3) + 1 si ganó.

Rondas 1 a 3 contra **bandidos** fijos; desde la ronda 4, contra el rival de IA.

## Rasgos

Cada personaje tiene cuatro rasgos: una era, **dos roles** y un origen.

- **Era:** Antigüedad, Medieval, Edad Moderna (1492–1789)
- **Roles (dos por personaje):** Héroe, Guerrero, Sabio, Genio militar. Cada personaje suma a las sinergias de sus dos roles.
- **Origen:** Oriental, Occidental o **Mítico** (América cuenta como Occidente). Un personaje Mítico cuenta a la vez como Oriental y como Occidental para las sinergias de origen.

Cada personaje tiene además una **pasiva histórica** propia, siempre activa (ver más abajo).

Balance del elenco:

- **Eras:** 5 personajes cada una.
- **Roles:** Héroe 8, Sabio 8, Guerrero 7, Genio militar 7. Las 6 combinaciones posibles de dos roles aparecen, con 2 o 3 personajes cada una.
- **Origen:** 6 orientales, 6 occidentales y 3 míticos (Aníbal, Julio César y Saladino); cada origen suma 9 para sus sinergias.
- **Costo:** 4 / 3 / 3 / 3 / 2.

## Tecnología (TEC)

Cada personaje tiene puntos de Tecnología según su era: **Antigüedad 0, Medieval 10, Edad Moderna 20**. Cada punto potencia un 1% el daño, la curación y los escudos de su habilidad (no las duraciones). Para compensar, las eras antiguas tienen stats base más altos (vida, ataque, armadura), que se definen en la Fase 2. La sinergia de Edad Moderna suma TEC extra a todo el equipo.

## Elenco (15)

| Personaje | Costo | Era | Roles | Origen | Habilidad |
|---|---|---|---|---|---|
| Guan Yu | 1 | Antigüedad | Guerrero · Sabio | Oriental | Guadaña del Dragón: golpe en arco a enemigos adyacentes |
| Aníbal | 1 | Antigüedad | Genio militar · Héroe | Mítico | Media luna (Cannas): los aliados cercanos rodean a su objetivo y todos le hacen +30% de daño por 3 s |
| Isabel la Católica | 1 | Medieval | Sabio · Genio militar | Occidental | Vasallos de la Corona: el enemigo Oriental más cercano pasa a contar como Occidental por 3 s (su equipo recalcula sinergias). Si no hay enemigos Orientales, cura 15% de vida al aliado con menos vida |
| William Wallace | 1 | Medieval | Héroe · Guerrero | Occidental | Corazón valiente: atrae a los enemigos cercanos y gana +30 de armadura por 3 s |
| Juana de Arco | 2 | Medieval | Héroe · Sabio | Occidental | Estandarte: escudo a aliados cercanos |
| Confucio | 2 | Antigüedad | Sabio · Héroe | Oriental | Armonía: enemigos cercanos hacen 30% menos daño por 3 s |
| Miyamoto Musashi | 2 | Edad Moderna | Guerrero · Héroe | Oriental | Dos espadas: ataca dos veces por 4 s |
| Saladino | 3 | Medieval | Guerrero · Sabio | Mítico | Carga: daño extra al primer objetivo |
| Yi Sun-sin | 3 | Edad Moderna | Genio militar · Héroe | Oriental | Barcos tortuga: escudo a la línea trasera aliada |
| Martín Lutero | 3 | Edad Moderna | Sabio · Héroe | Occidental | Las 95 tesis: quita escudos y mejoras a los enemigos cercanos y los silencia por 2 s |
| Boudica | 4 | Antigüedad | Guerrero · Héroe | Occidental | Carro de guerra: atraviesa la línea enemiga dañando a todos a su paso |
| Julio César | 4 | Antigüedad | Genio militar · Guerrero | Mítico | Veni, vidi, vici: aliados +30% de daño por 4 s |
| Solimán el Magnífico | 4 | Edad Moderna | Genio militar · Sabio | Oriental | El Legislador: aliados ganan +20 de armadura y +20% de velocidad de ataque por 4 s |
| Gengis Kan | 5 | Medieval | Genio militar · Guerrero | Oriental | Horda: invoca 2 jinetes temporales |
| René Descartes | 5 | Edad Moderna | Sabio · Genio militar | Occidental | Pienso, luego existo: destierra a 2 enemigos del combate por 3 s |

Distribución por costo: 4 / 3 / 3 / 3 / 2 (un costo 5 de cada origen).

## Pasivas históricas

Cada personaje tiene una pasiva basada en un hecho real de su vida. Está siempre activa, no depende de sinergias y su peso crece con el costo: las de costo 1 y 2 son chicas o condicionales, las de 3 y 4 medianas, y las de costo 5 definen la partida.

| Personaje | Costo | Pasiva | Efecto | Tipo | Base histórica |
|---|---|---|---|---|---|
| Guan Yu | 1 | Juramento del Jardín de Melocotones | La primera vez en el combate que un aliado adyacente baja del 30% de vida, Guan Yu gana +20% de daño por 4 s | Daño | Su lealtad jurada a Liu Bei y Zhang Fei |
| Aníbal | 1 | Cruce de los Alpes | Si empieza el combate en una columna lateral, arranca con 30 de Determinación | Táctica | Atacó a Roma por donde nadie lo esperaba |
| Isabel la Católica | 1 | Patrona del Nuevo Mundo | Cada 3 rondas ganadas con ella en el tablero, +1 de Gloria | Economía | Financió el viaje de Colón |
| William Wallace | 1 | Libertad | Al bajar del 50% de vida gana +25% de velocidad de ataque hasta el fin del combate | Daño | Resistencia escocesa en Stirling contra un ejército mayor |
| Juana de Arco | 2 | Mártir | Al morir, todos los aliados ganan 20 de Determinación | Soporte | Su muerte se volvió símbolo para Francia |
| Confucio | 2 | Maestro | Los aliados adyacentes ganan +2 de Determinación por segundo | Soporte | Maestro de discípulos durante toda su vida |
| Miyamoto Musashi | 2 | Invicto en duelos | Cada vez que derrota a un enemigo, recupera 15% de su vida | Sostén | Ganó sus más de 60 duelos |
| Saladino | 3 | Caballerosidad | Cuando derrota a un enemigo, el aliado con menos vida recupera 10% de su vida | Soporte | Envió médicos y caballos a su rival, Ricardo Corazón de León |
| Yi Sun-sin | 3 | Myeongnyang | Si su equipo tiene menos unidades vivas que el rival, los aliados reciben 15% menos daño | Defensa | Venció con 13 barcos a una flota de más de 130 |
| Martín Lutero | 3 | Aquí estoy | No puede ser aturdido, silenciado ni desplazado | Defensa | Se negó a retractarse en la Dieta de Worms |
| Boudica | 4 | Venganza de los icenos | +5% de daño por cada aliado que muere en el combate (máximo +25%) | Daño | Su rebelión nació de vengar a su familia y su pueblo |
| Julio César | 4 | Disciplina romana | Los aliados en su misma fila ganan +10 de armadura | Defensa | Las legiones en formación cerrada |
| Solimán el Magnífico | 4 | Mecenas | Los Sabios aliados ganan +2 de Determinación por segundo | Soporte | Protegió a artistas, juristas y arquitectos como Sinan |
| Gengis Kan | 5 | Gran Kan | Cada vez que muere un enemigo, todos los aliados ganan +5% de velocidad de ataque hasta el fin del combate | Daño | El imperio crecía con cada victoria |
| René Descartes | 5 | Duda metódica | La primera habilidad enemiga que lo afecta en cada combate se anula | Defensa | Dudar de todo como método |

**Balance de las pasivas:** 4 de daño, 4 de defensa, 4 de soporte, 1 de sostén, 1 de táctica y 1 de economía. Cada rol tiene pasivas de al menos tres tipos distintos, así que ninguna estrategia acumula todo el daño o toda la defensa. Las dos que dan Determinación a aliados (Confucio y Solimán) no se suman sobre el mismo aliado: si un Sabio es adyacente a Confucio, recibe solo la mayor.

## Sinergias

Se cuentan personajes **distintos** en el tablero. Cada personaje suma a sus dos roles, y los Míticos suman a Oriental y a Occidental.

| Rasgo | Umbrales | Bonus |
|---|---|---|
| Antigüedad | 2 / 4 | +100 / +250 de vida a todo el equipo |
| Medieval | 2 / 4 | +10% / +30% de velocidad de ataque |
| Edad Moderna | 2 / 4 | +10 / +25 de Tecnología a todo el equipo |
| Héroe | 2 / 4 / 6 | +10 / +25 / +45 de armadura a Héroes |
| Guerrero | 2 / 4 / 6 | +5 / +15 / +30 de daño de ataque a Guerreros |
| Sabio | 2 / 4 / 6 | +3 / +8 / +15 de Determinación por segundo a Sabios |
| Genio militar | 2 / 4 / 6 | Informe de batalla / Inteligencia / Contraespionaje (ver abajo) |
| Oriental | 3 / 6 | 15% / 35% de probabilidad de esquivar ataques |
| Occidental | 3 / 6 | 15% / 35% de golpe crítico (× 1.5 de daño) |

Con dos roles por personaje cada rol tiene 7 u 8 integrantes, por eso los roles tienen tres niveles (2 / 4 / 6). Con el tablero lleno (8 unidades) se pueden activar varias sinergias de rol a la vez, pero el nivel 6 exige comprometer casi todo el equipo a un rol.

## Genio militar: informes de batalla

Genio militar no da stats: da **información** durante la planificación. Solo funciona contra un rival que **ya enfrentaste al menos una vez**; contra un rival nuevo (o contra bandidos) no muestra nada.

| Umbral | Efecto en la fase de planificación |
|---|---|
| 2 | **Informe de batalla:** ves la formación con la que ese rival peleó contra vos la última vez (unidades, estrellas y posiciones) |
| 4 | **Inteligencia:** además ves qué unidades compró, vendió o mejoró desde ese combate (sin sus posiciones nuevas) |
| 6 | **Contraespionaje:** el rival no recibe informes sobre vos, aunque tenga Genio militar activo |

- La información es siempre del pasado: el rival puede haber cambiado su formación, así que el informe ayuda a anticipar, no garantiza.
- La IA rival recibe exactamente la misma información cuando ella tiene la sinergia activa.
- En el MVP el rival es siempre la IA, así que el informe empieza a servir desde la segunda ronda contra ella (ronda 5).
- La táctica histórica de cada Genio militar está en su habilidad (por ejemplo, la Media luna de Aníbal).
- Implementación: al terminar cada combate se guarda una copia del tablero rival. Como el estado del juego es datos planos, alcanza con copiar el objeto.

## Estados especiales

**Desterrado** (habilidad de René Descartes):

- La unidad sale del tablero durante la duración: no ataca, no se mueve, no gana Determinación, no recibe daño y no puede ser objetivo.
- Mientras está desterrada **no cuenta para las sinergias de su equipo**. Las sinergias de ese equipo se recalculan al momento: si con ella llegaban a un umbral y sin ella no, el bonus se pierde hasta que vuelva.
- Al terminar vuelve a su casilla, o a la casilla libre más cercana si está ocupada, y las sinergias se recalculan de nuevo.
- Si todas las unidades vivas de un equipo están desterradas, el combate sigue corriendo hasta que vuelvan o se acabe el tiempo.

**Convertido** (habilidad de Isabel la Católica):

- La unidad cuenta como Occidental en vez de Oriental mientras dure. Su equipo recalcula las sinergias de origen al momento, igual que con el destierro: puede perder un nivel de Oriental y, en algunos casos, ganar uno de Occidental.
- Los Míticos no se pueden convertir (ya cuentan para los dos orígenes).
- La Duda metódica de Descartes la anula como cualquier otra habilidad.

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

- [ ] Lutero ignora aturdimientos y desplazamientos pero sí puede ser desterrado por Descartes: confirmar que se entienda en el tooltip.
- [ ] Isabel lanza una habilidad que cambia sinergias siendo costo 1: darle Determinación máxima alta (lanza tarde) al definir stats en la Fase 2.
- [ ] Isabel es la única fuente de Gloria extra del juego: vigilar que no la vuelva obligatoria en el early game.
- [ ] Stats base por costo (vida, ataque, velocidad, rango, armadura, Determinación): se definen en la Fase 2.
- [ ] Tooltips (Fase 6): Gengis Kan, Isabel la Católica y Martín Lutero llevan un dato histórico breve y honesto (conquistas y masacres; Inquisición y expulsión de los judíos en 1492; escritos antijudíos).
- [ ] Aníbal quedó en costo 1 para mantener la distribución; ser Mítico lo hace fuerte para ese costo. Revisar jugando.
- [ ] Ajustar umbrales de origen si los Míticos los vuelven demasiado fáciles (hoy 3 / 6, con 9 personajes por origen).
- [ ] Genio militar no da stats; como todos sus personajes tienen otro rol de combate, no deberían quedar débiles. Confirmar en la Fase 2.
- [ ] Pantalla del informe de batalla (Fase 5): panel que muestra el último tablero rival.
- [ ] Héroe no tiene personaje de costo 5 y Guerrero tiene un solo personaje de la Edad Moderna (Musashi); revisar jugando.
- [ ] Confucio y Lutero como Héroe: el rol los pone adelante; si no encaja, cambiar a Confucio por Sabio · Genio militar.
