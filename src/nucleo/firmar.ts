import { clavePublica, firmarBytes } from './firma.ts';
import { leerEvento, leerHistorial, mensajeAFirmar } from './formato.ts';
import { ErrorDeEntrada, leerJson, MAX_BYTES, type Objeto } from './json.ts';

export type ClavePrivada = { actor: string; secreta: string; publica: string };

/** Lee un archivo .clave y comprueba que la pública salga de la secreta. */
export function leerClave(entrada: string | Uint8Array): ClavePrivada {
  const c = leerJson(entrada, 'archivo de clave') as Partial<ClavePrivada>;
  const { actor, secreta, publica } = c;
  if (typeof actor !== 'string' || typeof secreta !== 'string' || !/^[0-9a-f]{64}$/.test(secreta) || publica !== clavePublica(secreta)) {
    throw new ErrorDeEntrada('archivo de clave: no es una clave de testigo; genera una con "testigo clave"');
  }
  return { actor, secreta, publica };
}

/** Firma los eventos del actor de la clave que todavía no tienen firma. */
export function firmarHistorial(historial: string | Uint8Array, clave: ClavePrivada): { texto: string; firmados: number; faltan: number } {
  const sobre = leerHistorial(historial);
  const crudo = leerJson(historial, 'historial') as Objeto;
  let firmados = 0;
  let faltan = 0;
  const eventos = sobre.eventos.map((v, i) => {
    const evento = leerEvento(v, `evento ${i + 1}`);
    if (evento.firma !== undefined) return evento;
    if (evento.actor !== clave.actor) {
      faltan++;
      return evento;
    }
    firmados++;
    return { ...evento, firma: firmarBytes(clave.secreta, mensajeAFirmar(evento)) };
  });
  const completo = { ...crudo, eventos };
  const cabe = (t: string) => new TextEncoder().encode(t).length <= MAX_BYTES;
  const sangrado = `${JSON.stringify(completo, null, 2)}\n`;
  const texto = cabe(sangrado) ? sangrado : JSON.stringify(completo);
  if (!cabe(texto)) throw new ErrorDeEntrada('el historial firmado pasaría de 5 MB y no se podría leer; divídelo antes de firmar');
  return { texto, firmados, faltan };
}
