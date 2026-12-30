import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { verificar } from '../src/nucleo/indice.ts';
import { papelFinal, queFalta } from '../src/pantalla/archivos.ts';
import { MARCA, titulo } from '../src/pantalla/textos.ts';

const leer = (nombre: string) => new Uint8Array(readFileSync(new URL(`../ejemplos/${nombre}`, import.meta.url)));
const archivo = { nombre: 'a.json', datos: new Uint8Array() };

test('con un solo archivo se dice cuál falta y para qué', () => {
  expect(queFalta({ historial: archivo })).toMatch(/Falta tu archivo de actores/);
  expect(queFalta({ actores: archivo })).toMatch(/Falta el historial/);
  expect(queFalta({ historial: archivo, actores: archivo })).toBeNull();
});

test('una lista de actores puesta en la casilla del historial va igual a su sitio', () => {
  expect(papelFinal(leer('actores.json'), 'historial')).toBe('actores');
  expect(papelFinal(leer('raiz-guardada.json'), undefined)).toBe('raiz');
  expect(papelFinal(leer('bueno.json'), undefined)).toBe('historial');
});

test('cada severidad tiene un signo y una palabra, no solo color', () => {
  const marcas = Object.values(MARCA);
  expect(new Set(marcas.map((m) => m.signo)).size).toBe(marcas.length);
  expect(new Set(marcas.map((m) => m.palabra)).size).toBe(marcas.length);
});

test('las reglas nuevas tienen título en la pantalla', () => {
  const historial = new TextDecoder().decode(leer('bueno.json'));
  const vacia = `{"formato":"testigo-raiz/1","eventos":0,"raiz":"e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"}`;
  const actores = new TextDecoder().decode(leer('actores.json')).replaceAll('cafe_pergamino', 'cacao');
  const informe = verificar({ historial, actores, ahora: '2026-12-01T00:00:00Z', raizGuardada: vacia });
  const reglas = informe.hallazgos.map((h) => h.regla);
  expect(reglas).toEqual(expect.arrayContaining(['producto_desconocido', 'raiz_vacia']));
  expect([titulo('producto_desconocido'), titulo('raiz_vacia')]).toEqual(['Ese producto no está en tu lista', 'La raíz que guardaste está vacía']);
});
