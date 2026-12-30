import { mkdirSync, writeFileSync } from 'node:fs';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import { clavePublica, firmarBytes } from '../src/nucleo/firma.ts';
import { escribirRegistro, mensajeAFirmar, type Cantidad, type Evento } from '../src/nucleo/formato.ts';
import { registroDe } from '../src/nucleo/verificar.ts';

const NOTA = 'Datos inventados, firmados con claves de juguete. No usar para nada real.';
const secreta = (actor: string) => bytesToHex(sha256(utf8ToBytes(`juguete:${actor}`)));
const una = (lote: string, gramos: number): Cantidad[] => [{ lote, gramos }];
const firmar = (e: Evento): Evento => ({ ...e, firma: firmarBytes(secreta(e.actor), mensajeAFirmar(e)) });
const json = (valor: unknown) => `${JSON.stringify(valor, null, 2)}\n`;

function cadena(cereza: number, seco: number, recibido: number, origen = 'finca-a'): Evento[] {
  const eventos: Evento[] = [
    { id: 'ev-1', tipo: 'COSECHA', fecha: '2026-05-02T09:00:00-05:00', actor: origen, producto: 'cafe_cereza', entradas: [], salidas: una('L-CEREZA-01', cereza) },
    { id: 'ev-2', tipo: 'ACOPIO', fecha: '2026-05-02T15:00:00-05:00', actor: 'acopio-b', entradas: una('L-CEREZA-01', cereza), salidas: una('L-ACOPIO-01', cereza) },
    { id: 'ev-3', tipo: 'TRANSFORMACION', fecha: '2026-05-12T10:00:00-05:00', actor: 'acopio-b', producto: 'cafe_pergamino', entradas: una('L-ACOPIO-01', cereza), salidas: una('L-SECO-01', seco) },
    { id: 'ev-4', tipo: 'DESPACHO', fecha: '2026-05-13T07:00:00-05:00', actor: 'acopio-b', entradas: una('L-SECO-01', seco), salidas: una('G-001', seco) },
    { id: 'ev-5', tipo: 'RECEPCION', fecha: '2026-05-14T16:00:00-05:00', actor: 'exportadora-c', entradas: una('G-001', seco), salidas: una('L-EXP-01', recibido) },
  ];
  return eventos.map(firmar);
}

/** Todos los archivos de ejemplos/, como texto. Siempre salen iguales. */
export function generar(): Record<string, string> {
  const historial = (eventos: Evento[], extra: object = {}) => json({ formato: 'testigo/1', nota: NOTA, ...extra, eventos });
  const bueno = cadena(100_000, 19_000, 18_950);
  const correccion = firmar({
    id: 'ev-6', tipo: 'CORRECCION', fecha: '2026-05-15T09:00:00-05:00', actor: 'exportadora-c', corrige: 'ev-5',
    motivo: 'La balanza no estaba en cero', entradas: una('G-001', 19_000), salidas: una('L-EXP-01', 18_930),
  });
  const actores = {
    formato: 'testigo-actores/1',
    nota: NOTA,
    toleranciaPorMil: 5,
    conversiones: [{ de: 'cafe_cereza', a: 'cafe_pergamino', maximoPorMil: 200 }],
    actores: [['finca-a', 'Finca de ejemplo'], ['acopio-b', 'Acopio de ejemplo'], ['exportadora-c', 'Exportadora de ejemplo']].map(
      ([id, nombre]) => ({ id, nombre, claves: [{ publica: clavePublica(secreta(id!)), desde: '2026-01-01T00:00:00-05:00', hasta: '2027-12-31T23:59:59-05:00' }] }),
    ),
  };
  const caso = (archivo: string, titulo: string, esperado: string, reglas: string[], conRaiz = false) => ({ archivo, titulo, esperado, reglas, conRaiz });

  return {
    'actores.json': json(actores),
    'raiz-guardada.json': escribirRegistro(registroDe(historial(bueno.slice(0, 3)))),
    'bueno.json': historial(bueno),
    'sin-secado.json': historial(bueno.filter((e) => e.id !== 'ev-3')),
    'rendimiento.json': historial(cadena(100_000, 25_000, 24_950)),
    'fecha-cambiada.json': historial(bueno.map((e) => (e.id === 'ev-3' ? { ...e, fecha: '2026-05-05T10:00:00-05:00' } : e))),
    'clave-desconocida.json': historial(cadena(100_000, 19_000, 18_950, 'finca-z'), {
      claves: [{ actor: 'finca-z', publica: clavePublica(secreta('finca-z')) }],
    }),
    'historia-reescrita.json': historial(cadena(110_000, 20_900, 20_850)),
    'correccion-valida.json': historial([...bueno, correccion]),
    'indice.json': json([
      caso('bueno.json', 'Lote en regla', 'ACEPTAR', [], true),
      caso('sin-secado.json', 'Le quitaron el secado', 'RECHAZAR', ['sale_sin_entrar']),
      caso('rendimiento.json', '25 kg secos de 100 kg de cereza', 'RECHAZAR', ['rendimiento']),
      caso('fecha-cambiada.json', 'Cambiaron una fecha', 'RECHAZAR', ['firma']),
      caso('clave-desconocida.json', 'Firma alguien que no conoces', 'RECHAZAR', ['actor_desconocido', 'clave_en_historial']),
      caso('historia-reescrita.json', 'Historia reescrita y vuelta a firmar', 'RECHAZAR', ['historia_cambiada'], true),
      caso('correccion-valida.json', 'Un peso corregido a la vista', 'ACEPTAR', ['correccion']),
    ]),
  };
}

if (import.meta.filename === process.argv[1]) {
  const carpeta = new URL('../ejemplos/', import.meta.url);
  mkdirSync(carpeta, { recursive: true });
  for (const [nombre, contenido] of Object.entries(generar())) writeFileSync(new URL(nombre, carpeta), contenido);
  console.log('Ejemplos escritos en ejemplos/');
}
