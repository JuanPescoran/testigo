import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { generar } from '../scripts/ejemplos.ts';
import { claveUtilizable, clavePublica, firmarBytes, firmaValida } from '../src/nucleo/firma.ts';
import { canonico, ErrorDeEntrada, leerJson, type Valor } from '../src/nucleo/json.ts';
import { raizMerkle } from '../src/nucleo/merkle.ts';
import { registroDe, verificar } from '../src/nucleo/verificar.ts';
import { ACTORES, AHORA, cosecha, ejemplo, firmar, historialDe, paso, receptor, reglas, revisar } from './ayudas.ts';

const indice = JSON.parse(ejemplo('indice.json')) as { archivo: string; esperado: string; reglas: string[]; conRaiz: boolean }[];
const correr = (archivo: string, conRaiz: boolean) =>
  verificar({ historial: ejemplo(archivo), actores: ejemplo('actores.json'), ahora: AHORA, ...(conRaiz && { raizGuardada: ejemplo('raiz-guardada.json') }) });

describe('ejemplos', () => {
  it('los archivos son los que genera el script', () => {
    for (const [nombre, contenido] of Object.entries(generar())) expect(ejemplo(nombre), nombre).toBe(contenido);
  });
  it.each(indice)('$archivo da $esperado', ({ archivo, esperado, reglas: esperadas, conRaiz }) => {
    const informe = correr(archivo, conRaiz);
    expect(informe.resultado).toBe(esperado);
    expect(reglas(informe)).toEqual(expect.arrayContaining(esperadas));
    if (esperadas.length === 0) expect(reglas(informe)).toEqual([]);
  });
  it('sin la raíz guardada, la historia reescrita pasa: por eso hay que guardarla', () => {
    expect(correr('historia-reescrita.json', false).resultado).toBe('ACEPTAR');
  });
});

describe('Ed25519, RFC 8032 sección 7.1', () => {
  it.each([
    ['9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60', 'd75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a', '',
      'e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e065224901555fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b'],
    ['4ccd089b28ff96da9db6c346ec114e0f5b8a319f35aba624da8cf6ed4fb8a6fb', '3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c', '72',
      '92a009a9f0d4cab8720e820b5f642540a2b27b5416503f8fb3762223ebdb69da085ac1e43e15996e458f3613d0f11d8c387b2eaeb4302aeeb00d291612bb0c00'],
    ['c5aa8df43f9f837bedb7442f31dcb7b166d38535076f094b85ce3a2e0b4458f7', 'fc51cd8e6218a1a38da47ed00230f0580816ed13ba3303ac5deb911548908025', 'af82',
      '6291d657deec24024827e69c3abe01a30ce548a284743a445e3680d7db5ac3ac18ff9b538d16f290ae67f760984dc6594a7c15e9716ed28dc027beceea1ec40a'],
  ])('vector %#', (secreta, publica, mensaje, firma) => {
    const bytes = Buffer.from(mensaje, 'hex');
    expect(clavePublica(secreta)).toBe(publica);
    expect(firmarBytes(secreta, bytes)).toBe(firma);
    expect(firmaValida(publica, bytes, firma)).toBe(true);
    expect(firmaValida(publica, new Uint8Array([1, ...bytes]), firma)).toBe(false);
  });
  it('no admite claves de orden pequeño', () => {
    expect(claveUtilizable('01'.padEnd(64, '0'))).toBe(false);
    expect(claveUtilizable('00'.repeat(32))).toBe(false);
  });
});

describe('manipulación', () => {
  const historial = ejemplo('bueno.json');
  const actores = ejemplo('actores.json');
  const raizGuardada = JSON.stringify({ formato: 'testigo-raiz/1', ...registroDe(historial) });
  const eventos = (JSON.parse(historial) as { eventos: Valor[] }).eventos;
  const con = (lista: Valor[]) => verificar({ historial: JSON.stringify({ formato: 'testigo/1', eventos: lista }), actores, ahora: AHORA, raizGuardada });

  it('las claves en otro orden dan la misma raíz', () => {
    const volteados = eventos.map((e) => Object.fromEntries(Object.entries(e as object).reverse()) as Valor);
    expect(con(volteados)).toMatchObject({ resultado: 'ACEPTAR', raiz: registroDe(historial).raiz });
  });

  it('cambiar un byte de cualquier evento se detecta', () => {
    fc.assert(
      fc.property(fc.nat(eventos.length - 1), fc.nat(), fc.integer({ min: 0, max: 255 }), (i, donde, byte) => {
        const original = Buffer.from(canonico(eventos[i]!));
        const cambiado = Buffer.from(original);
        cambiado[donde % cambiado.length] = byte;
        fc.pre(!cambiado.equals(original));
        const partes = eventos.map((e) => Buffer.from(canonico(e)));
        partes[i] = cambiado;
        const archivo = Buffer.concat([
          Buffer.from('{"formato":"testigo/1","eventos":['),
          ...partes.flatMap((p, j) => (j ? [Buffer.from(','), p] : [p])),
          Buffer.from(']}'),
        ]);
        let mismoContenido = false;
        try {
          mismoContenido = canonico(leerJson(cambiado, 'x')) === original.toString();
        } catch {
          mismoContenido = false;
        }
        fc.pre(!mismoContenido);
        expect(verificar({ historial: archivo, actores, ahora: AHORA, raizGuardada }).resultado).toBe('RECHAZAR');
      }),
      { numRuns: 300 },
    );
  });

  it('quitar cualquier evento se detecta contra la raíz guardada', () => {
    eventos.forEach((_, i) => {
      const informe = con(eventos.filter((__, j) => j !== i));
      expect(informe.resultado, `${i}`).toBe('RECHAZAR');
      expect(reglas(informe)).toContain('historia_recortada');
    });
  });

  it('con las hojas guardadas dice cuál evento cambió', () => {
    const otra = ejemplo('historia-reescrita.json');
    const informe = verificar({ historial: otra, actores, ahora: AHORA, raizGuardada });
    expect(informe.hallazgos.find((h) => h.regla === 'historia_cambiada')).toMatchObject({ evento: 'ev-1', posicion: 0 });
    const sinHojas = JSON.stringify({ formato: 'testigo-raiz/1', eventos: 5, raiz: registroDe(historial).raiz });
    expect(reglas(verificar({ historial: otra, actores, ahora: AHORA, raizGuardada: sinHojas }))).toContain('historia_cambiada');
  });

  it('una extensión honesta se acepta contra la raíz de antes', () => {
    const pasos = [cosecha(), ...Array.from({ length: 9 }, (_, i) => paso('ACOPIO', i ? `L${i}` : 'A', 100_000, `L${i + 1}`, 100_000))].map(firmar);
    for (let n = 1; n <= pasos.length; n++) {
      const antes = JSON.stringify({ formato: 'testigo-raiz/1', ...registroDe(historialDe(pasos.slice(0, n))) });
      const informe = verificar({ historial: historialDe(pasos), actores: receptor(), ahora: AHORA, raizGuardada: antes });
      expect(informe.hallazgos, `${n}`).toEqual([]);
    }
  });
});

describe('raíz guardada de cero eventos', () => {
  const vacia = JSON.stringify({ formato: 'testigo-raiz/1', eventos: 0, raiz: raizMerkle([]) });
  it('no sirve como referencia y se avisa', () => {
    const informe = verificar({ historial: ejemplo('historia-reescrita.json'), actores: ejemplo('actores.json'), ahora: AHORA, raizGuardada: vacia });
    expect(informe.hallazgos.find((h) => h.regla === 'raiz_vacia')).toMatchObject({ severidad: 'AVISO', dato: expect.stringMatching(/cero eventos/) });
  });
  it('con una raíz que no es la del árbol vacío, el archivo está mal', () => {
    const falsa = JSON.stringify({ formato: 'testigo-raiz/1', eventos: 0, raiz: 'ab'.repeat(32) });
    expect(() => verificar({ historial: historialDe([]), actores: receptor(), ahora: AHORA, raizGuardada: falsa })).toThrow(/la raíz tiene/);
  });
});

describe('entradas malas', () => {
  const malos: [string, string, RegExp][] = [
    ['no es JSON', 'hola', /solo se admiten/],
    ['otro formato', '{"formato":"x","eventos":[]}', /testigo\/1/],
    ['un campo de más', '{"formato":"testigo/1","eventos":[],"extra":1}', /no existe/],
    ['demasiados eventos', `{"formato":"testigo/1","eventos":[${'1,'.repeat(10_000)}1]}`, /10,000/],
    ['un evento que no es objeto', '{"formato":"testigo/1","eventos":[1]}', /objeto/],
  ];
  it.each(malos)('%s sale como RECHAZAR con el motivo', (_, historial, motivo) => {
    const informe = verificar({ historial, actores: receptor(), ahora: AHORA });
    expect(informe.resultado).toBe('RECHAZAR');
    expect(informe.hallazgos[0]).toMatchObject({ regla: 'formato', dato: expect.stringMatching(motivo) });
  });

  const bueno = () => firmar(cosecha());
  it.each([
    ['gramos negativos', { salidas: [{ lote: 'A', gramos: -1 }] }, /el peso tiene/],
    ['cero gramos', { salidas: [{ lote: 'A', gramos: 0 }] }, /el peso tiene/],
    ['gramos como texto', { salidas: [{ lote: 'A', gramos: '5' }] }, /el peso tiene/],
    ['un lote con letras que se confunden', { salidas: [{ lote: 'А', gramos: 1 }] }, /lote/],
    ['un lote repetido en la lista', { salidas: [{ lote: 'A', gramos: 1 }, { lote: 'A', gramos: 1 }] }, /ya está/],
    ['una fecha que no existe', { fecha: '2026-02-30T00:00:00Z' }, /exista/],
    ['una fecha sin zona', { fecha: '2026-02-03T00:00:00' }, /zona/],
    ['un tipo inventado', { tipo: 'REGALO' }, /tipo/],
    ['una firma en mayúsculas', { firma: 'A'.repeat(128) }, /firma/],
    ['sin firma', { firma: undefined }, /no tiene firma/],
    ['un producto en blanco con letras invisibles', { producto: '\u3164\u3164' }, /producto/],
  ])('rechaza %s', (_, cambio, motivo) => {
    const informe = verificar({ historial: historialDe([{ ...bueno(), ...cambio } as never]), actores: receptor(), ahora: AHORA });
    expect(informe.hallazgos[0]).toMatchObject({ regla: 'formato', posicion: 0, dato: expect.stringMatching(motivo) });
  });

  it.each(['\u3164\u3164', '\u2800\u2800', '...', 'ok\u115f'])('rechaza un motivo que no se lee: %j', (motivo) => {
    const correccion = firmar({ tipo: 'CORRECCION', corrige: 'e1', motivo, salidas: [{ lote: 'A', gramos: 1 }] }, 1);
    const informe = verificar({ historial: historialDe([bueno(), correccion]), actores: receptor(), ahora: AHORA });
    expect(informe.hallazgos[0]).toMatchObject({ regla: 'formato', dato: expect.stringMatching(/motivo/) });
  });

  it('un historial vacío no se acepta', () => {
    expect(reglas(revisar([]))).toEqual(['vacio']);
  });

  it('un archivo de actores, una fecha o una raíz malos se dicen', () => {
    const base = { historial: historialDe([bueno()]), actores: receptor(), ahora: AHORA };
    for (const cambios of [
      { actores: '{}' },
      { actores: receptor({ toleranciaPorMil: 1000 }) },
      { actores: receptor({ actores: ACTORES.map((id) => ({ id, claves: [{ publica: clavePublica('11'.repeat(32)), desde: AHORA }] })) }) },
      { ahora: 'ayer' },
      { raizGuardada: '{"formato":"testigo-raiz/1","eventos":1,"raiz":"ab"}' },
      { raizGuardada: JSON.stringify({ formato: 'testigo-raiz/1', eventos: 1, raiz: '0'.repeat(64), hojas: ['1'.repeat(64)] }) },
    ]) {
      expect(() => verificar({ ...base, ...cambios }), JSON.stringify(cambios).slice(0, 60)).toThrow(ErrorDeEntrada);
    }
  });

  it('ningún texto ni evento al azar rompe el verificador', () => {
    const actores = receptor();
    const probar = (historial: string | Uint8Array) => verificar({ historial, actores, ahora: AHORA }).resultado;
    fc.assert(fc.property(fc.oneof(fc.string(), fc.json(), fc.uint8Array()), (x) => probar(x) === 'RECHAZAR'), { numRuns: 500 });
    const e = firmar(cosecha());
    fc.assert(
      fc.property(fc.constantFrom(...Object.keys(e)), fc.jsonValue(), (campo, valor) => {
        probar(historialDe([{ ...e, [campo]: valor }]));
      }),
      { numRuns: 500 },
    );
  });

  it('muestra como máximo 200 hallazgos y cuenta el resto', () => {
    const informe = verificar({ historial: `{"formato":"testigo/1","eventos":[${'1,'.repeat(299)}1]}`, actores: receptor(), ahora: AHORA });
    expect([informe.hallazgos.length, informe.omitidos]).toEqual([200, 100]);
  });
});
