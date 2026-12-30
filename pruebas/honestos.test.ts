import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Cantidad, Evento } from '../src/nucleo/formato.ts';
import { c, paso, receptor, reglas, revisar } from './ayudas.ts';

const TOLERANCIA = 5;
/** Un lote honesto: lo que dicen los papeles y lo que pesa de verdad. */
type Lote = { id: string; papel: number; real: number; producto: 'cereza' | 'pergamino' | 'verde' };

const OPERACION = fc.record({
  tipo: fc.constantFrom('viaje', 'secado', 'trilla', 'particion', 'mezcla'),
  a: fc.nat(),
  b: fc.nat(),
  parte: fc.integer({ min: 300, max: 700 }),
  error: fc.integer({ min: -1000, max: 1000 }),
});

/** Cada pesada cae, como mucho, a 0,4 tolerancias del peso real; las demás operaciones solo pierden peso. */
function historiaHonesta(cosechas: number[], operaciones: (typeof OPERACION extends fc.Arbitrary<infer T> ? T : never)[]): Partial<Evento>[] {
  const eventos: Partial<Evento>[] = [];
  let siguiente = 0;
  const lotes: Lote[] = [];
  const nuevo = (papel: number, real: number, producto: Lote['producto']): Lote => ({ id: `L${siguiente++}`, papel, real, producto });
  const linea = (l: Lote): Cantidad => ({ lote: l.id, gramos: l.papel });
  const anotar = (tipo: Evento['tipo'], de: Lote[], a: Lote[], extra: Partial<Evento> = {}) => {
    eventos.push({ tipo, entradas: de.map(linea), salidas: a.map(linea), fecha: new Date(Date.UTC(2026, 2, 1, eventos.length)).toISOString(), ...extra });
  };

  for (const gramos of cosechas) {
    const lote = nuevo(gramos, gramos, 'cereza');
    lotes.push(lote);
    anotar('COSECHA', [], [lote], { producto: 'cereza' });
  }
  for (const { tipo, a, b, parte, error } of operaciones) {
    const i = a % lotes.length;
    const l = lotes[i]!;
    if (l.papel < 100_000) continue;
    if (tipo === 'viaje') {
      const enCamino = nuevo(l.papel, l.real, l.producto);
      const pesada = Math.floor(l.real) + Math.trunc((l.real * TOLERANCIA * 0.4 * error) / 1_000_000);
      const llegado = nuevo(pesada, l.real, l.producto);
      anotar('DESPACHO', [l], [enCamino]);
      anotar('RECEPCION', [enCamino], [llegado]);
      lotes[i] = llegado;
    } else if ((tipo === 'secado' && l.producto === 'cereza') || (tipo === 'trilla' && l.producto === 'pergamino')) {
      const [producto, rinde] = tipo === 'secado' ? (['pergamino', 0.19] as const) : (['verde', 0.8] as const);
      const sale = nuevo(Math.floor(l.papel * rinde), l.real * rinde, producto);
      anotar('TRANSFORMACION', [l], [sale], { producto });
      lotes[i] = sale;
    } else if (tipo === 'particion') {
      const primero = Math.floor((l.papel * parte) / 1000);
      const trozos = [primero, l.papel - primero].map((g) => nuevo(g, (l.real * g) / l.papel, l.producto));
      anotar('ACOPIO', [l], trozos);
      lotes.splice(i, 1, ...trozos);
    } else if (tipo === 'mezcla') {
      const j = lotes.findIndex((o, k) => k !== i && k >= b % lotes.length && o.producto === l.producto);
      if (j < 0) continue;
      const o = lotes[j]!;
      const junto = nuevo(l.papel + o.papel, l.real + o.real, l.producto);
      anotar('ACOPIO', [l, o], [junto]);
      lotes[i] = junto;
      lotes.splice(j, 1);
    }
  }
  return eventos;
}

const actores = receptor({
  conversiones: [{ de: 'cereza', a: 'pergamino', maximoPorMil: 200 }, { de: 'pergamino', a: 'verde', maximoPorMil: 850 }],
});

describe('historiales honestos', () => {
  it('siempre dan ACEPTAR', () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 2_000_000, max: 50_000_000 }), { minLength: 1, maxLength: 4 }),
        fc.array(OPERACION, { minLength: 1, maxLength: 25 }),
        (cosechas, operaciones) => {
          const informe = revisar(historiaHonesta(cosechas, operaciones), { actores });
          expect([informe.resultado, reglas(informe)]).toEqual(['ACEPTAR', []]);
        },
      ),
      { numRuns: 150 },
    );
  }, 60_000);

  const viaje = (de: string, sale: number, a: string, llega: number) => [
    paso('DESPACHO', de, sale, `${a}-g`, sale),
    paso('RECEPCION', `${a}-g`, sale, a, llega),
  ];
  const inicio = { tipo: 'COSECHA' as const, producto: 'cereza', salidas: c('A', 100_000) };

  it('el excedente se encoge con la merma del secado', () => {
    const informe = revisar([
      inicio, ...viaje('A', 100_000, 'R', 100_100),
      paso('TRANSFORMACION', 'R', 100_100, 'P', 19_000, { producto: 'pergamino' }),
      ...viaje('P', 19_000, 'S', 19_000),
    ]);
    expect([informe.resultado, reglas(informe)]).toEqual(['ACEPTAR', []]);
  });

  it('el excedente se reparte al usar el lote en partes', () => {
    const informe = revisar([
      inicio, ...viaje('A', 100_000, 'R', 100_400),
      paso('ACOPIO', 'R', 50_200, 'B', 50_200),
      paso('ACOPIO', 'R', 50_200, 'C', 50_200),
      ...viaje('C', 50_200, 'S', 50_200),
    ]);
    expect([informe.resultado, reglas(informe)]).toEqual(['ACEPTAR', []]);
  });

  it('una pesada a la baja compensa la anterior al alza', () => {
    const informe = revisar([inicio, ...viaje('A', 100_000, 'R', 100_400), ...viaje('R', 100_400, 'S', 99_998), ...viaje('S', 99_998, 'T', 100_400)]);
    expect([informe.resultado, reglas(informe)]).toEqual(['ACEPTAR', []]);
  });

  it('dos pesadas al alza que pasan la tolerancia se revisan aunque haya merma en medio', () => {
    const informe = revisar([
      inicio, ...viaje('A', 100_000, 'R', 100_400),
      paso('ACOPIO', 'R', 100_400, 'B', 98_000),
      ...viaje('B', 98_000, 'S', 98_300),
    ]);
    expect([informe.resultado, reglas(informe)]).toEqual(['REVISAR', ['excedente_acumulado']]);
  });
});
