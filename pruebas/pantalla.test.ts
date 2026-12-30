import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { arbol, MAX_BYTES, verificar } from '../src/nucleo/indice.ts';
import { cambiarGramos, motivoDeRechazo, papelDe } from '../src/pantalla/archivos.ts';
import { recortar } from '../src/pantalla/arbol.ts';

const leer = (nombre: string) => new Uint8Array(readFileSync(new URL(`../ejemplos/${nombre}`, import.meta.url)));
const hojas = Array.from({ length: 1000 }, (_, i) => i.toString(16).padStart(64, '0'));

test('un árbol grande se recorta al cupo y abre el camino hasta la hoja que falla', () => {
  const { puntas } = recortar(arbol(hojas), new Map([[700, 'RECHAZAR']]), 16);
  expect(puntas.length).toBeLessThanOrEqual(16);
  expect(puntas.reduce((n, p) => n + p.nodo.hasta - p.nodo.desde, 0)).toBe(1000);
  const mala = puntas.find((p) => p.estado === 'RECHAZAR')!;
  expect([mala.nodo.desde, mala.nodo.hasta]).toEqual([700, 701]);
});

test('un árbol chico muestra todas sus hojas en orden', () => {
  const { puntas, arbol: raiz } = recortar(arbol(hojas.slice(0, 5)), new Map(), 16);
  expect(puntas.map((p) => p.nodo.desde)).toEqual([0, 1, 2, 3, 4]);
  expect(raiz.estado).toBe('bien');
});

test('el tamaño se mira antes de leer', () => {
  expect(motivoDeRechazo('a.json', MAX_BYTES)).toBeNull();
  expect(motivoDeRechazo('a.json', MAX_BYTES + 1)).toContain('5 MB');
  expect(motivoDeRechazo('a.json', 0)).toContain('vacío');
});

test('cada archivo se reconoce por su formato', () => {
  expect([leer('bueno.json'), leer('actores.json'), leer('raiz-guardada.json')].map(papelDe)).toEqual(['historial', 'actores', 'raiz']);
});

test('cambiar un gramo rompe la firma de ese evento y deja el original igual', () => {
  const original = leer('bueno.json');
  const antes = new Uint8Array(original);
  const informe = verificar({ historial: cambiarGramos(original, 2, 'salidas', 0, 1), actores: leer('actores.json'), ahora: '2026-12-01T00:00:00Z' });
  expect(informe.hallazgos.find((h) => h.regla === 'firma')?.posicion).toBe(2);
  expect(original).toEqual(antes);
});
