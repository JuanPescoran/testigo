import { describe, expect, it } from 'vitest';
import { clavePublica, firmaValida } from '../src/nucleo/firma.ts';
import { instante } from '../src/nucleo/formato.ts';
import { leerClave } from '../src/nucleo/firmar.ts';
import { hashHoja, pruebaConsistencia, raizMerkle, verificaConsistencia } from '../src/nucleo/merkle.ts';
import { c, cosecha, paso, receptor, reglas, revisar } from './ayudas.ts';

const vigencia = (desde: string, hasta?: string) =>
  receptor({ actores: [{ id: 'ana', claves: [{ publica: clavePublicaDeAna(), desde, ...(hasta && { hasta }) }] }] });
const clavePublicaDeAna = () => (JSON.parse(receptor()) as { actores: { claves: { publica: string }[] }[] }).actores[0]!.claves[0]!.publica;

describe('vigencia de la clave', () => {
  it('una clave vencida no vale', () => {
    const informe = revisar([cosecha()], { actores: vigencia('2026-01-01T00:00:00Z', '2026-02-28T23:59:59Z') });
    expect([informe.resultado, reglas(informe)]).toEqual(['RECHAZAR', ['clave_vigencia']]);
  });
  it('una clave que todavía no vale no sirve', () => {
    const informe = revisar([cosecha()], { actores: vigencia('2026-03-01T12:00:01Z') });
    expect([informe.resultado, reglas(informe)]).toEqual(['RECHAZAR', ['clave_vigencia']]);
  });
  it('los dos extremos cuentan', () => {
    const informe = revisar([cosecha()], { actores: vigencia('2026-03-01T12:00:00Z', '2026-03-01T12:00:00Z') });
    expect(informe.resultado).toBe('ACEPTAR');
  });
});

describe('correcciones', () => {
  const corregir = (extra: object) => ({ tipo: 'CORRECCION' as const, motivo: 'mal anotado', ...extra });

  it('la de otro actor se rechaza y dice de quién era', () => {
    const informe = revisar([cosecha(), corregir({ actor: 'beto', corrige: 'e1', salidas: c('A', 90_000) })]);
    expect(informe.resultado).toBe('RECHAZAR');
    expect(informe.hallazgos[0]).toMatchObject({ regla: 'correccion', evento: 'e2', dato: '"beto" corrige un evento de "ana"' });
  });
  it('cambiar el lote de entrada no pasa sola', () => {
    const informe = revisar([cosecha(), cosecha('Z'), paso('ACOPIO', 'A', 100_000, 'B', 100_000), corregir({ corrige: 'e3', entradas: c('Z', 100_000), salidas: c('B', 100_000) })]);
    expect(reglas(informe)).toEqual(['correccion_sube']);
  });
  it('quitar un lote de salida no pasa sola', () => {
    const dos = { tipo: 'ACOPIO' as const, entradas: c('A', 100_000), salidas: [...c('B', 60_000), ...c('C', 40_000)] };
    expect(reglas(revisar([cosecha(), dos, corregir({ corrige: 'e2', entradas: c('A', 100_000), salidas: c('B', 60_000) })]))).toEqual(['correccion_sube']);
  });
  it('la segunda se compara con la primera, no con el original', () => {
    const pasos = [cosecha(), paso('ACOPIO', 'A', 100_000, 'B', 100_000)];
    const a = (g: number) => corregir({ corrige: 'e2', entradas: c('A', 100_000), salidas: c('B', g) });
    expect(reglas(revisar([...pasos, a(50_000), a(80_000)]))).toEqual(['correccion_sube', 'correccion']);
  });
});

describe('saldos', () => {
  it('después de gastar de más, el saldo queda en cero y no en negativo', () => {
    const informe = revisar([cosecha(), paso('ACOPIO', 'A', 150_000, 'B', 150_000), paso('ACOPIO', 'A', 1, 'C', 1)]);
    expect(informe.hallazgos.find((h) => h.evento === 'e3')!.dato).toBe('saca 1 g de "A" y solo quedan 0 g');
  });
});

describe('archivo de actores', () => {
  const ana = () => ({ id: 'ana', claves: [{ publica: clavePublicaDeAna(), desde: '2026-01-01T00:00:00Z' }] });
  const conversion = { de: 'cereza', a: 'pergamino', maximoPorMil: 200 };
  it.each([
    ['una conversión repetida', { conversiones: [conversion, { ...conversion, a: 'Pergamino', maximoPorMil: 900 }] }, /ya está declarada/],
    ['un actor repetido', { actores: [ana(), ana()] }, /ya está en la lista/],
    ['un "hasta" anterior a "desde"', { actores: [{ id: 'ana', claves: [{ ...ana().claves[0], hasta: '2025-01-01T00:00:00Z' }] }] }, /anterior a la fecha de inicio/],
  ])('rechaza %s', (_, cambios, motivo) => {
    expect(() => revisar([cosecha()], { actores: receptor(cambios) })).toThrow(motivo);
  });
});

describe('fronteras de fecha, árbol y claves', () => {
  it('2100 no es bisiesto y 2000 sí', () => {
    expect(instante('2100-02-29T00:00:00Z')).toBeNull();
    expect(instante('2000-02-29T00:00:00Z')).not.toBeNull();
  });
  it('una prueba de consistencia no vale para un árbol más grande del que describe', () => {
    const hojas = Array.from({ length: 16 }, (_, i) => hashHoja(new Uint8Array([i])));
    for (let n = 2; n <= 16; n++) {
      for (let m = 1; m < n; m++) {
        const d = hojas.slice(0, n);
        const prueba = pruebaConsistencia(m, d);
        for (let falso = n * 2; falso <= 64; falso++) {
          expect(verificaConsistencia(m, raizMerkle(d.slice(0, m)), falso, raizMerkle(d), prueba), `${m}, ${n} como ${falso}`).toBe(false);
        }
      }
    }
  });
  it('no lee un archivo de clave cuya pública no es de la secreta', () => {
    const clave = { actor: 'ana', secreta: '11'.repeat(32), publica: clavePublica('22'.repeat(32)) };
    expect(() => leerClave(JSON.stringify(clave))).toThrow(/no es una clave/);
  });
  it('la verificación es estricta: no admite puntos escritos fuera de rango', () => {
    const identidad = new Uint8Array([1, ...new Array<number>(31).fill(0)]);
    const fueraDeRango = new Uint8Array([0xee, ...new Array<number>(30).fill(0xff), 0x7f]);
    const firma = Buffer.from([...fueraDeRango, ...new Array<number>(32).fill(0)]).toString('hex');
    expect(firmaValida(Buffer.from(identidad).toString('hex'), new Uint8Array(), firma)).toBe(false);
  });
});
