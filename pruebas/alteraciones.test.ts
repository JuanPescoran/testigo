import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { verificar } from '../src/nucleo/indice.ts';

const leer = (archivo: string) => readFileSync(new URL(`../ejemplos/${archivo}`, import.meta.url), 'utf8');

it('cambiar un solo carácter de cualquier evento nunca sale ACEPTAR', () => {
  const texto = leer('bueno.json');
  const base = { actores: leer('actores.json'), raizGuardada: leer('raiz-guardada.json'), ahora: '2026-12-30T12:00:00-05:00' };
  expect(verificar({ ...base, historial: texto }).resultado).toBe('ACEPTAR');

  let semilla = 11;
  const azar = (n: number) => (semilla = (semilla * 48271) % 2147483647) % n;
  const inicio = texto.indexOf('"eventos"');
  const pasaron: string[] = [];
  for (let i = 0; i < 300; i++) {
    let p = inicio + azar(texto.length - inicio);
    while (!/[0-9a-zA-Z]/.test(texto.charAt(p))) p = inicio + azar(texto.length - inicio);
    const otro = texto[p] === '7' ? '3' : '7';
    const alterado = texto.slice(0, p) + otro + texto.slice(p + 1);
    if (verificar({ ...base, historial: alterado }).resultado === 'ACEPTAR') pasaron.push(texto.slice(p - 20, p + 5));
  }
  expect(pasaron).toEqual([]);
});
