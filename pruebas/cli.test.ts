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

  it.each([
    ['bueno.json', 0], ['rendimiento.json', 2], ['historia-reescrita.json', 0],
  ])('%s sale con %i', (archivo, codigo) => {
    expect(verificar(ejemplo(archivo)).status).toBe(codigo);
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

  it('los errores dicen qué falta, sin volcar la pila', () => {
    writeFileSync(en('enorme.json'), ' '.repeat(5_000_001));
    for (const [args, motivo] of [
      [['verificar', en('nada.json')], /no encuentro/],
      [['verificar', carpeta], /no encuentro/],
      [['verificar', en('enorme.json')], /5 MB/],
      [['verificar', ejemplo('bueno.json')], /falta --actores/],
      [['volar'], /no conozco/],
      [['verificar', ejemplo('bueno.json'), '--nada'], /--nada/],
    ] as const) {
      const r = testigo(...args);
      expect([r.status, r.stdout]).toEqual([2, '']);
      expect(r.stderr).toMatch(motivo);
      expect(r.stderr).not.toContain('    at ');
    }
  });
});
