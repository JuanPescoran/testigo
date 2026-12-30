import type { Tipo } from './formato.ts';

/** Enteros y decimales como se escriben en el Perú: coma de miles y punto decimal. */
export function numero(n: number): string {
  const [entero, decimal] = String(n).split('.') as [string, string?];
  const miles = entero.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return decimal === undefined ? miles : `${miles}.${decimal}`;
}

/** Un peso dado en gramos enteros. Desde 1 kg se escribe en kg, sin perder gramos. */
export const peso = (gramos: number): string => (Math.abs(gramos) < 1000 ? `${gramos} g` : `${numero(gramos / 1000)} kg`);

/** Una tolerancia en por mil, escrita como porcentaje. */
export const porcentaje = (porMil: number): string => `${numero(porMil / 10)} %`;

/** Una fecha con zona como día/mes/año y hora, tal como se anotó. */
export const fechaCorta = (f: string): string => `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)} ${f.slice(11, 16)}`;

export const NOMBRE_TIPO: Record<Tipo, string> = {
  COSECHA: 'Cosecha', ACOPIO: 'Acopio', TRANSFORMACION: 'Transformación', DESPACHO: 'Despacho', RECEPCION: 'Recepción', CORRECCION: 'Corrección',
};
