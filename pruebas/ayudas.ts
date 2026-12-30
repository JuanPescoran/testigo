import { readFileSync } from 'node:fs';
import { clavePublica, firmarBytes } from '../src/nucleo/firma.ts';
import { mensajeAFirmar, type Evento } from '../src/nucleo/formato.ts';
import { verificar, type Informe } from '../src/nucleo/verificar.ts';

export const AHORA = '2026-12-01T00:00:00-05:00';
export const ejemplo = (nombre: string) => readFileSync(new URL(`../ejemplos/${nombre}`, import.meta.url), 'utf8');

const secreta = (actor: string) => Buffer.from(actor.padEnd(32, '.')).toString('hex').slice(0, 64);
export const ACTORES = ['ana', 'beto'];

export function receptor(cambios: object = {}): string {
  return JSON.stringify({
    formato: 'testigo-actores/1',
    toleranciaPorMil: 5,
    productos: ['verde'],
    conversiones: [{ de: 'cereza', a: 'pergamino', maximoPorMil: 200 }],
    actores: ACTORES.map((id) => ({ id, claves: [{ publica: clavePublica(secreta(id)), desde: '2026-01-01T00:00:00Z' }] })),
    ...cambios,
  });
}

export function firmar(e: Partial<Evento>, i = 0): Evento {
  const evento = { id: `e${i + 1}`, fecha: `2026-03-${String(i + 1).padStart(2, '0')}T12:00:00Z`, actor: 'ana', entradas: [], salidas: [], ...e } as Evento;
  return { ...evento, firma: firmarBytes(secreta(evento.actor), mensajeAFirmar(evento)) };
}

export const c = (lote: string, gramos: number) => [{ lote, gramos }];
export const cosecha = (lote = 'A', gramos = 100_000): Partial<Evento> => ({ tipo: 'COSECHA', producto: 'cereza', salidas: c(lote, gramos) });
export const paso = (tipo: Evento['tipo'], de: string, g: number, a: string, h: number, extra: Partial<Evento> = {}): Partial<Evento> => ({
  tipo, entradas: c(de, g), salidas: c(a, h), ...extra,
});

export const historialDe = (eventos: Evento[]) => JSON.stringify({ formato: 'testigo/1', eventos });

export function revisar(pasos: Partial<Evento>[], opciones: { actores?: string; raizGuardada?: string; ahora?: string } = {}): Informe {
  return verificar({ historial: historialDe(pasos.map(firmar)), actores: receptor(), ahora: AHORA, ...opciones });
}

export const reglas = (informe: Informe) => informe.hallazgos.filter((h) => h.regla !== 'sin_raiz').map((h) => h.regla);
