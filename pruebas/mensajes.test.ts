import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { numero, peso, porcentaje } from '../src/nucleo/escribir.ts';
import { verificar } from '../src/nucleo/indice.ts';

const leer = (nombre: string) => readFileSync(new URL(`../ejemplos/${nombre}`, import.meta.url), 'utf8');
const actores = leer('actores.json');
const revisar = (historial: string, extra: object = {}) => verificar({ historial, actores, ahora: '2026-12-01T00:00:00Z', ...extra });

test('los números se escriben con coma de miles y punto decimal, y los pesos grandes en kg', () => {
  expect([numero(1024.7), peso(62_500), peso(999), peso(19_001), peso(10_000_000), porcentaje(5)]).toEqual(['1,024.7', '62.5 kg', '999 g', '19.001 kg', '10,000 kg', '0.5 %']);
});

test('el rendimiento se dice en kg', () => {
  expect(revisar(leer('rendimiento.json')).hallazgos[0]!.dato).toBe('salen 25 kg de 100 kg; tu máximo es 20 kg');
});

test('un dato mal puesto se nombra en palabras de la persona', () => {
  const malo = JSON.stringify({ formato: 'testigo/1', eventos: [{ id: 'e1', tipo: 'COSECHA', fecha: '2026-05-02T09:00:00-05:00', actor: 'finca-a', producto: 'cafe', entradas: [], salidas: [{ lote: 'L1', gramos: 0 }] }] });
  expect(revisar(malo).hallazgos[0]!.dato).toBe('evento 1, salidas 1: el peso tiene 0; va un entero entre 1 y 1,000,000,000');
  expect(() => revisar(leer('bueno.json'), { actores: actores.replace('"toleranciaPorMil": 5', '"toleranciaPorMil": 500') })).toThrow('la tolerancia tiene 500');
});
