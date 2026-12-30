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

/** La casilla elegida manda, salvo que el archivo diga claramente que es otra cosa. */
export function papelFinal(datos: Uint8Array, casilla: Papel | undefined): Papel {
  const dice = papelDe(datos);
  return dice === 'historial' ? (casilla ?? dice) : dice;
}

/** Qué archivo obligatorio falta, dicho para la persona; null si ya están los dos. */
export function queFalta(tiene: Partial<Record<Papel, Archivo>>): string | null {
  if (!tiene.historial && !tiene.actores) return 'Son dos archivos: el historial del lote y tu archivo de actores.';
  if (!tiene.actores) return 'Falta tu archivo de actores: sin ella no se sabe quién firmó. La armas tú con las claves que te dio cada actor.';
  if (!tiene.historial) return 'Falta el historial del lote: es el archivo que te manda quien vende.';
  return null;
}
