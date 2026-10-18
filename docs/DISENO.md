# Chesstoric — Documento de diseño (v0.1)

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

- **Era:** Antigüedad, Medieval, Renacimiento
- **Rol:** Guardián, Guerrero, Sabio, Estratega

Cada era tiene exactamente un personaje de cada rol.

## Elenco (12)

| Personaje | Costo | Era | Rol | Habilidad |
|---|---|---|---|---|
| Leónidas | 1 | Antigüedad | Guardián | Muro de escudos: recibe 50% menos daño por 3 s |
| Espartaco | 1 | Antigüedad | Guerrero | Rebelión: golpe en área a enemigos adyacentes |
| Hildegarda de Bingen | 1 | Medieval | Sabio | Remedio: cura al aliado con menos vida |
| Lautaro | 1 | Renacimiento | Guardián | Emboscada: salta a la línea trasera enemiga |
| Juana de Arco | 2 | Medieval | Guardián | Estandarte: escudo a aliados cercanos |
| Arquímedes | 2 | Antigüedad | Sabio | Espejos ardientes: daño en línea recta |
| Miyamoto Musashi | 2 | Renacimiento | Guerrero | Dos espadas: ataca dos veces por 4 s |
| Saladino | 3 | Medieval | Guerrero | Carga: daño extra al primer objetivo |
| Isabel I | 3 | Renacimiento | Estratega | Armada: aliados ganan velocidad de ataque |
| Julio César | 4 | Antigüedad | Estratega | Veni, vidi, vici: aliados +30% de daño por 4 s |
| Leonardo da Vinci | 4 | Renacimiento | Sabio | Máquina voladora: bombardea la zona con más enemigos |
| Gengis Kan | 5 | Medieval | Estratega | Horda: invoca 2 jinetes temporales |

## Sinergias

Se cuentan personajes **distintos** en el tablero.

| Rasgo | Umbrales | Bonus |
|---|---|---|
| Antigüedad | 2 / 4 | +15 / +40 de armadura a todo el equipo |
| Medieval | 2 / 4 | +10% / +30% de velocidad de ataque |
| Renacimiento | 2 / 4 | +5 / +15 de maná por segundo |
| Guardián | 2 / 3 | +200 / +450 de vida a Guardianes |
| Guerrero | 2 / 3 | +20% / +50% de daño de ataque a Guerreros |
| Sabio | 2 / 3 | Habilidades +25% / +60% de poder |
| Estratega | 2 / 3 | Empiezan el combate con 30 / 60 de maná |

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

- [ ] **Gengis Kan:** la guía pide evitar figuras asociadas a matanzas masivas. ¿Se queda con un dato histórico honesto en su carta, o se reemplaza?
- [ ] **Lautaro:** su habilidad (saltar a la línea trasera) es de asesino, no de Guardián. ¿Cambiar la habilidad o el rol?
- [ ] Stats base por costo (vida, ataque, velocidad, rango, armadura, maná): se definen en la Fase 2.
