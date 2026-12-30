import type { Evento, Tipo } from '../nucleo/indice.ts';

export const NOMBRE: Record<Tipo, string> = {
  COSECHA: 'Cosecha', ACOPIO: 'Acopio', TRANSFORMACION: 'Transformación', DESPACHO: 'Despacho', RECEPCION: 'Recepción', CORRECCION: 'Corrección',
};
export const CORTO: Record<Tipo, string> = {
  COSECHA: 'Cosecha', ACOPIO: 'Acopio', TRANSFORMACION: 'Proceso', DESPACHO: 'Envío', RECEPCION: 'Llegada', CORRECCION: 'Cambio',
};
export const ESTADO = { bien: 'en regla', AVISO: 'con un aviso', REVISAR: 'por revisar', RECHAZAR: 'falla' } as const;

const REGLAS: Record<string, string> = {
  formato: 'El archivo no se puede leer', vacio: 'No hay eventos', firma: 'La firma no cuadra', clave_vigencia: 'Clave fuera de fecha',
  actor_desconocido: 'No conoces a quien firma', clave_en_historial: 'El archivo trae claves propias', rendimiento: 'Sale más de lo que rinde',
  sale_sin_entrar: 'Sale algo que nunca entró', lote_gastado: 'Ese lote ya se usó', suma: 'Pesa más al salir que al entrar',
  historia_cambiada: 'La historia cambió', historia_recortada: 'Faltan eventos', sin_raiz: 'No hay raíz anterior',
  correccion: 'Hubo una corrección', correccion_sube: 'La corrección deja más producto', orden_fechas: 'Fechas fuera de orden',
  fecha_futura: 'Fecha que todavía no llega', fecha_lote: 'Se usó antes de existir', en_transito: 'Falta recibir el despacho',
  recepcion_sin_despacho: 'Llegó sin haber salido', recepcion_parcial: 'Recepción incompleta', recepcion_tolerancia: 'El peso no llega completo',
  excedente_acumulado: 'El peso creció en el camino', mezcla: 'Productos mezclados', lote_repetido: 'Código de lote repetido',
  id_repetido: 'Evento repetido', forma: 'Entradas y salidas que no sirven', cosecha_procesada: 'Cosecha de algo ya procesado',
  sin_rendimiento: 'No declaraste ese rendimiento',
};
export const frase = (t: string) => {
  const sin = t.replace(/^evento \d+: /, '');
  return sin.charAt(0).toUpperCase() + sin.slice(1);
};
export const titulo = (regla: string) => REGLAS[regla] ?? regla.replaceAll('_', ' ');

export const numero = (n: number) => n.toLocaleString('es-PE');
export const fecha = (e: Evento) => `${e.fecha.slice(8, 10)}/${e.fecha.slice(5, 7)}/${e.fecha.slice(0, 4)} ${e.fecha.slice(11, 16)}`;
export const huella = (h: string | null | undefined) => (h ? `${h.slice(0, 8)}…${h.slice(-6)}` : '—');
