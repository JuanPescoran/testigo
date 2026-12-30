import * as ed from '@noble/ed25519';
import { sha512 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js';

ed.hashes.sha512 = sha512;

export function clavePublica(secreta: string): string {
  return bytesToHex(ed.getPublicKey(hexToBytes(secreta)));
}

export function firmarBytes(secreta: string, mensaje: Uint8Array): string {
  return bytesToHex(ed.sign(mensaje, hexToBytes(secreta)));
}

/** Verificación estricta de RFC 8032. Devuelve false ante cualquier dato que no sirva. */
export function firmaValida(publica: string, mensaje: Uint8Array, firma: string): boolean {
  try {
    return ed.verify(hexToBytes(firma), mensaje, hexToBytes(publica), { zip215: false });
  } catch {
    return false;
  }
}

/** Una clave de orden pequeño aceptaría firmas que nadie hizo. */
export function claveUtilizable(publica: string): boolean {
  try {
    return !ed.Point.fromHex(publica, false).isSmallOrder();
  } catch {
    return false;
  }
}
