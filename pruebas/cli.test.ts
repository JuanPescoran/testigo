import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const carpeta = mkdtempSync(join(tmpdir(), 'testigo-'));
afterAll(() => rmSync(carpeta, { recursive: true, force: true }));

const en = (nombre: string) => join(carpeta, nombre);
const ejemplo = (nombre: string) => join(raiz, 'ejemplos', nombre);
const testigo = (...args: string[]) => spawnSync(process.execPath, [join(raiz, 'src/cli.ts'), ...args], { encoding: 'utf8' });
const verificar = (archivo: string, ...extra: string[]) =>
  testigo('verificar', archivo, '--actores', ejemplo('actores.json'), '--fecha', '2026-12-01T00:00:00Z', ...extra);

describe('testigo por línea de comandos', () => {
  it('clave, firmar, verificar y raíz, de principio a fin', () => {
    const creada = testigo('clave', '--actor', 'finca-a', '--salida', en('finca-a.clave'));
    expect(creada.status).toBe(0);
    const { publica, secreta } = JSON.parse(readFileSync(en('finca-a.clave'), 'utf8'));
    expect(creada.stdout).toContain(publica);
    expect(creada.stdout + creada.stderr).not.toContain(secreta);
    expect(testigo('clave', '--actor', 'finca-a', '--salida', en('finca-a.clave')).status).toBe(2);

    const evento = { id: 'ev-1', tipo: 'COSECHA', fecha: '2026-05-02T09:00:00-05:00', actor: 'finca-a', producto: 'cacao', entradas: [], salidas: [{ lote: 'L1', gramos: 5000 }] };
    writeFileSync(en('h.json'), JSON.stringify({ formato: 'testigo/1', eventos: [evento] }));
    expect(testigo('firmar', en('h.json'), '--clave', en('finca-a.clave')).status).toBe(0);
    writeFileSync(
      en('actores.json'),
      JSON.stringify({ formato: 'testigo-actores/1', toleranciaPorMil: 5, productos: ['cacao'], conversiones: [], actores: [{ id: 'finca-a', claves: [{ publica, desde: '2026-01-01T00:00:00Z' }] }] }),
    );
    const primera = testigo('verificar', en('h.json'), '--actores', en('actores.json'), '--guardar-raiz', en('raiz.json'));
    expect(primera.stdout).toMatch(/^ACEPTAR · 1 eventos/);
    expect(primera.status).toBe(0);
    expect(testigo('raiz', en('h.json'), '--desde', en('raiz.json')).status).toBe(0);
    expect(testigo('verificar', en('h.json'), '--actores', en('actores.json'), '--guardar-raiz', en('raiz.json')).status).toBe(2);
  });

  const casos = JSON.parse(readFileSync(ejemplo('indice.json'), 'utf8')) as { archivo: string; esperado: string; conRaiz: boolean }[];
  it.each(casos)('$archivo sale con el código de $esperado', ({ archivo, esperado, conRaiz }) => {
    const r = verificar(ejemplo(archivo), ...(conRaiz ? ['--raiz-guardada', ejemplo('raiz-guardada.json')] : []));
    expect(r.status).toBe(esperado === 'ACEPTAR' ? 0 : 2);
  });

  it('sale con 1 cuando hay que revisar y no guarda esa raíz', () => {
    const r = testigo('verificar', ejemplo('bueno.json'), '--actores', ejemplo('actores.json'), '--fecha', '2026-05-01T00:00:00Z', '--guardar-raiz', en('no.json'));
    expect(r.status).toBe(1);
    expect(() => readFileSync(en('no.json'))).toThrow();
  });

  it('contra la raíz guardada detecta la historia reescrita', () => {
    const r = verificar(ejemplo('historia-reescrita.json'), '--raiz-guardada', ejemplo('raiz-guardada.json'));
    expect(r.status).toBe(2);
    expect(r.stdout).toContain('el evento 1 no es el que guardaste');
    expect(testigo('raiz', ejemplo('historia-reescrita.json'), '--desde', ejemplo('raiz-guardada.json')).status).toBe(2);
  });

  it('firmar no deja un historial que luego no puede leer', () => {
    testigo('clave', '--actor', 'acopio', '--salida', en('acopio.clave'));
    const lote = (n: number) => `LOTE-CAFE-COOPERATIVA-SAN-IGNACIO-${String(n).padStart(6, '0')}`;
    const eventos = (n: number) => Array.from({ length: n }, (_, i) => ({
      id: `evento-2026-${i}`, tipo: 'ACOPIO', fecha: '2026-03-01T00:00:00-05:00', actor: 'acopio',
      entradas: [{ lote: lote(i), gramos: 100000 }], salidas: [{ lote: lote(i + 1), gramos: 100000 }],
    }));
    writeFileSync(en('largo.json'), JSON.stringify({ formato: 'testigo/1', eventos: eventos(9000) }));
    expect(testigo('firmar', en('largo.json'), '--clave', en('acopio.clave')).status).toBe(0);
    expect(testigo('raiz', en('largo.json')).status).toBe(0);

    const original = JSON.stringify({ formato: 'testigo/1', eventos: eventos(10000).map((e) => ({ ...e, salidas: [...e.salidas, { lote: `${e.id}-resto`, gramos: 1 }, { lote: `${e.id}-merma`, gramos: 1 }, { lote: `${e.id}-muestra`, gramos: 1 }] })) });
    expect(original.length).toBeLessThan(5_000_000);
    writeFileSync(en('tope.json'), original);
    const r = testigo('firmar', en('tope.json'), '--clave', en('acopio.clave'));
    expect([r.status, r.stderr]).toEqual([2, expect.stringMatching(/5 MB/)]);
    expect(readFileSync(en('tope.json'), 'utf8')).toBe(original);
  }, 120_000);

  it('no compara ni guarda una raíz de cero eventos', () => {
    writeFileSync(en('vacio.json'), '{"formato":"testigo/1","eventos":[]}');
    expect(testigo('raiz', en('vacio.json'), '--salida', en('cero.json')).status).toBe(2);
    writeFileSync(en('cero.json'), JSON.stringify({ formato: 'testigo-raiz/1', eventos: 0, raiz: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855' }));
    const r = testigo('raiz', ejemplo('bueno.json'), '--desde', en('cero.json'));
    expect([r.status, r.stdout]).toEqual([2, expect.stringMatching(/cero eventos/)]);
  });

  it('los errores dicen qué falta, sin volcar la pila', () => {
    writeFileSync(en('enorme.json'), ' '.repeat(5_000_001));
    for (const [args, motivo] of [
      [['verificar', en('nada.json')], /no encuentro/],
      [['verificar', carpeta], /no encuentro/],
      [['verificar', en('enorme.json')], /5 MB/],
      [['verificar', ejemplo('bueno.json')], /falta --actores/],
      [['volar'], /no conozco/],
      [['verificar', ejemplo('bueno.json'), '--nada'], /no conozco la opción --nada/],
      [['verificar', ejemplo('bueno.json'), '--actores'], /a --actores le falta su valor/],
      [['verificar', ejemplo('bueno.json'), '--json=si'], /--json no lleva valor/],
      [['clave', '--actor', 'a', '--salida', en('no/existe/a.clave')], /no existe la carpeta/],
      [['raiz', ejemplo('bueno.json'), '--desde', ejemplo('raiz-guardada.json'), '--salida', en('otra.json')], /--desde o --salida/],
    ] as const) {
      const r = testigo(...args);
      expect([r.status, r.stdout]).toEqual([2, '']);
      expect(r.stderr).toMatch(motivo);
      expect(r.stderr).not.toContain('    at ');
    }
  });
});
