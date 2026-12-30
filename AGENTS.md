# testigo

Revisa el historial de un lote y dice qué evento falla. Todo corre en el equipo de quien recibe.

Autonomía: 1

## Comandos
- Instalar: `npm ci` (Node 22.18 o superior)
- Tipos: `npm run tipos`
- Pruebas: `npm run pruebas`
- Compilar la página: `npm run compilar`
- Rehacer los ejemplos: `npm run ejemplos`

## Mapa
- `src/nucleo/` puro; se entra por `indice.ts`. `reglas.ts` es el negocio.
- `src/cli.ts` la línea de comandos. `src/pantalla/` la página.
- `scripts/ejemplos.ts` genera `ejemplos/`; no se editan a mano.
- `pruebas/` Vitest y fast-check. `docs/` decisiones y EPCIS.

## Reglas
- El núcleo no mira el reloj, ni la red, ni el azar: entran como argumento.
- Toda regla nueva lleva una prueba que la rompa.
- Un dato ajeno se muestra con `limpio()`.
- Español, sin ñ ni tildes en identificadores. Sin dependencias sin anotarlas en `docs/decisiones.md`.
- No se suben archivos `.clave`.
