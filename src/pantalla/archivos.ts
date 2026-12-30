import { limpio, MAX_BYTES } from '../nucleo/json.ts';

export type Papel = 'historial' | 'actores' | 'raiz';
export type Archivo = { nombre: string; datos: Uint8Array };

/** Mira el tamaño antes de leer. Devuelve el mensaje de error, o null si se puede leer. */
export function motivoDeRechazo(nombre: string, bytes: number): string | null {
  if (bytes > MAX_BYTES) return `${limpio(nombre)} pesa ${(bytes / 1e6).toFixed(1)} MB y el máximo es 5 MB; divídelo en lotes más pequeños.`;
  if (bytes === 0) return `${limpio(nombre)} está vacío; pide el archivo de nuevo.`;
  return null;
}

/** Qué es un archivo según su campo "formato". Ante la duda es un historial, y el verificador dice qué le falta. */
export function papelDe(datos: Uint8Array): Papel {
  const formato = /"formato"\s*:\s*"testigo-(actores|raiz)\/1"/.exec(new TextDecoder().decode(datos));
  return (formato?.[1] as 'actores' | 'raiz' | undefined) ?? 'historial';
}

/** Copia del historial con un gramo más o menos en una línea de un evento. El original no se toca. */
export function cambiarGramos(historial: Uint8Array, evento: number, campo: 'entradas' | 'salidas', linea: number, delta: number): Uint8Array {
  const copia = JSON.parse(new TextDecoder().decode(historial)) as { eventos: { entradas: { gramos: number }[]; salidas: { gramos: number }[] }[] };
  copia.eventos[evento]![campo][linea]!.gramos += delta;
  return new TextEncoder().encode(JSON.stringify(copia));
}
