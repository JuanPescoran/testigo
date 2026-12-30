import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { verificar } from '../src/nucleo/indice.ts';

const leer = (nombre: string) => readFileSync(new URL(`../ejemplos/${nombre}`, import.meta.url), 'utf8');

test('avisa cuántas firmas van, del primero al último', () => {
  const pasos: string[] = [];
  verificar({ historial: leer('bueno.json'), actores: leer('actores.json'), ahora: '2026-12-01T00:00:00Z', avance: (i, n) => pasos.push(`${i}/${n}`) });
  expect(pasos).toEqual(['0/5', '1/5', '2/5', '3/5', '4/5', '5/5']);
});
