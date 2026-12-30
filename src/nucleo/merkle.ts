import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, concatBytes, hexToBytes } from '@noble/hashes/utils.js';

export type Nodo = { hash: string; desde: number; hasta: number; izq?: Nodo; der?: Nodo };

/** Hoja de RFC 9162: SHA-256(0x00 ‖ dato), en hexadecimal. */
export function hashHoja(dato: Uint8Array): string {
  return bytesToHex(sha256(concatBytes(new Uint8Array([0]), dato)));
}

function hashNodo(izq: string, der: string): string {
  return bytesToHex(sha256(concatBytes(new Uint8Array([1]), hexToBytes(izq), hexToBytes(der))));
}

function corte(n: number): number {
  let k = 1;
  while (k * 2 < n) k *= 2;
  return k;
}

/** Raíz del árbol sobre hojas ya calculadas con hashHoja. */
export function raizMerkle(hojas: readonly string[]): string {
  return hojas.length === 0 ? bytesToHex(sha256(new Uint8Array())) : arbol(hojas).hash;
}

/** El árbol completo, para dibujarlo. Cada nodo cubre las hojas [desde, hasta). */
export function arbol(hojas: readonly string[], desde = 0, hasta = hojas.length): Nodo {
  if (hasta - desde <= 1) return { hash: hojas[desde] ?? raizMerkle([]), desde, hasta };
  const medio = desde + corte(hasta - desde);
  const izq = arbol(hojas, desde, medio);
  const der = arbol(hojas, medio, hasta);
  return { hash: hashNodo(izq.hash, der.hash), desde, hasta, izq, der };
}

/** Camino de la hoja `posicion` hasta la raíz (RFC 9162, 2.1.3.1). */
export function pruebaInclusion(posicion: number, hojas: readonly string[]): string[] {
  if (!Number.isSafeInteger(posicion) || posicion < 0 || posicion >= hojas.length) {
    throw new RangeError(`la posición ${posicion} no está entre 0 y ${hojas.length - 1}`);
  }
  if (hojas.length === 1) return [];
  const k = corte(hojas.length);
  return posicion < k
    ? [...pruebaInclusion(posicion, hojas.slice(0, k)), raizMerkle(hojas.slice(k))]
    : [...pruebaInclusion(posicion - k, hojas.slice(k)), raizMerkle(hojas.slice(0, k))];
}

/** Comprueba una prueba de inclusión (RFC 9162, 2.1.3.2). */
export function verificaInclusion(hoja: string, posicion: number, n: number, prueba: readonly string[], raiz: string): boolean {
  if (posicion < 0 || posicion >= n) return false;
  let fn = posicion;
  let sn = n - 1;
  let r = hoja;
  for (const p of prueba) {
    if (sn === 0) return false;
    if (fn % 2 === 1 || fn === sn) {
      r = hashNodo(p, r);
      while (fn % 2 === 0 && fn !== 0) {
        fn = Math.floor(fn / 2);
        sn = Math.floor(sn / 2);
      }
    } else {
      r = hashNodo(r, p);
    }
    fn = Math.floor(fn / 2);
    sn = Math.floor(sn / 2);
  }
  return sn === 0 && r === raiz;
}

/** Prueba de que las primeras `m` hojas siguen iguales en el árbol actual (RFC 9162, 2.1.4.1). */
export function pruebaConsistencia(m: number, hojas: readonly string[]): string[] {
  if (!Number.isSafeInteger(m) || m < 0 || m > hojas.length) {
    throw new RangeError(`el tamaño ${m} no está entre 0 y ${hojas.length}`);
  }
  const sub = (m: number, d: readonly string[], completo: boolean): string[] => {
    if (m === d.length) return completo ? [] : [raizMerkle(d)];
    const k = corte(d.length);
    return m <= k
      ? [...sub(m, d.slice(0, k), completo), raizMerkle(d.slice(k))]
      : [...sub(m - k, d.slice(k), false), raizMerkle(d.slice(0, k))];
  };
  return m === 0 ? [] : sub(m, hojas, true);
}

/** Comprueba una prueba de consistencia (RFC 9162, 2.1.4.2). */
export function verificaConsistencia(m: number, raizM: string, n: number, raizN: string, prueba: readonly string[]): boolean {
  if (m < 0 || m > n) return false;
  if (m === 0) return prueba.length === 0 && raizM === raizMerkle([]);
  if (m === n) return prueba.length === 0 && raizM === raizN;
  if (prueba.length === 0) return false;
  const camino = Number.isInteger(Math.log2(m)) ? [raizM, ...prueba] : [...prueba];
  let fn = m - 1;
  let sn = n - 1;
  while (fn % 2 === 1) {
    fn = Math.floor(fn / 2);
    sn = Math.floor(sn / 2);
  }
  let vieja = camino[0]!;
  let nueva = camino[0]!;
  for (const c of camino.slice(1)) {
    if (sn === 0) return false;
    if (fn % 2 === 1 || fn === sn) {
      vieja = hashNodo(c, vieja);
      nueva = hashNodo(c, nueva);
      while (fn % 2 === 0 && fn !== 0) {
        fn = Math.floor(fn / 2);
        sn = Math.floor(sn / 2);
      }
    } else {
      nueva = hashNodo(nueva, c);
    }
    fn = Math.floor(fn / 2);
    sn = Math.floor(sn / 2);
  }
  return sn === 0 && vieja === raizM && nueva === raizN;
}
