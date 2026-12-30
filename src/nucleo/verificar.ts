import { fechaCorta, numero } from './escribir.ts';
import { firmaValida } from './firma.ts';
import {
  escribirRegistro, hojaDe, instante, leerEvento, leerHistorial, leerReceptor, leerRegistro, mensajeAFirmar,
  type Evento, type Receptor, type Registro,
} from './formato.ts';
import { ErrorDeEntrada, limpio } from './json.ts';
import { pruebaConsistencia, raizMerkle, verificaConsistencia } from './merkle.ts';
import { aplicarReglas, type Anotar, type Hallazgo, type Severidad } from './reglas.ts';

export type Entrada = {
  historial: string | Uint8Array;
  actores: string | Uint8Array;
  /** Momento de la verificación, con zona: el núcleo no mira el reloj. */
  ahora: string;
  raizGuardada?: string | Uint8Array;
  /** Se llama mientras se revisan las firmas, con cuántos eventos van, para mostrar cuánto falta. */
  avance?: (hechos: number, total: number) => void;
};
export type Informe = {
  resultado: 'ACEPTAR' | 'REVISAR' | 'RECHAZAR';
  hallazgos: Hallazgo[];
  /** Hallazgos que no se listan por pasar del tope. Sí cuentan para el resultado. */
  omitidos: number;
  eventos: Evento[];
  hojas: string[];
  raiz: string | null;
  nota?: string;
};

const MAX_HALLAZGOS = 200;
const PESO: Record<Severidad, number> = { RECHAZAR: 0, REVISAR: 1, AVISO: 2 };

/**
 * Revisa un historial con los datos de quien lo recibe.
 * Un historial mal formado sale como RECHAZAR; un archivo de actores o una raíz guardada que no sirven lanzan ErrorDeEntrada.
 */
export function verificar({ historial, actores, ahora, raizGuardada, avance }: Entrada): Informe {
  const momento = instante(ahora);
  if (momento === null) throw new ErrorDeEntrada(`fecha de verificación: "${limpio(ahora)}" no es una fecha con zona, como 2026-05-03T08:30:00-05:00`);
  const receptor = leerReceptor(actores);
  const guardada = raizGuardada === undefined ? undefined : leerRegistro(raizGuardada);
  const hallazgos: Hallazgo[] = [];
  let eventos: Evento[] = [];

  const anotar: Anotar = (severidad, regla, posicion, dato, queHacer) => {
    const evento = posicion === null ? null : (eventos[posicion]?.id ?? null);
    hallazgos.push({ severidad, regla, evento, posicion, dato, queHacer });
  };
  const informe = (hojas: string[], nota?: string): Informe => {
    hallazgos.sort((a, b) => PESO[a.severidad] - PESO[b.severidad] || (a.posicion ?? -1) - (b.posicion ?? -1));
    const peor = hallazgos[0]?.severidad;
    return {
      resultado: peor === 'RECHAZAR' || peor === 'REVISAR' ? peor : 'ACEPTAR',
      hallazgos: hallazgos.slice(0, MAX_HALLAZGOS),
      omitidos: Math.max(0, hallazgos.length - MAX_HALLAZGOS),
      eventos,
      hojas,
      raiz: hojas.length > 0 ? raizMerkle(hojas) : null,
      ...(nota !== undefined && { nota }),
    };
  };
  const malFormado = (error: unknown, posicion: number | null) => {
    if (!(error instanceof ErrorDeEntrada)) throw error;
    anotar('RECHAZAR', 'formato', posicion, error.message, 'Pide el archivo de nuevo a quien te lo envió.');
  };

  let sobre;
  try {
    sobre = leerHistorial(historial);
  } catch (error) {
    malFormado(error, null);
    return informe([]);
  }
  sobre.eventos.forEach((valor, i) => {
    try {
      const evento = leerEvento(valor, `evento ${i + 1}`);
      if (evento.firma === undefined) throw new ErrorDeEntrada(`evento ${i + 1}: no tiene firma`);
      eventos[i] = evento;
    } catch (error) {
      malFormado(error, i);
    }
  });
  if (hallazgos.length > 0) {
    eventos = [];
    return informe([], sobre.nota);
  }
  if (eventos.length === 0) anotar('RECHAZAR', 'vacio', null, 'el historial no tiene eventos', 'No hay nada que aceptar: pide el historial completo.');

  if (sobre.traeClaves || eventos.some((e) => e.clave !== undefined)) {
    anotar('AVISO', 'clave_en_historial', null, 'el historial trae claves dentro', 'No se usan: solo valen las claves de tu archivo de actores.');
  }
  revisarFirmas(eventos, receptor, anotar, avance);
  aplicarReglas(eventos, receptor, momento, anotar);
  const hojas = eventos.map(hojaDe);
  compararRaiz(hojas, guardada, anotar);
  return informe(hojas, sobre.nota);
}

function revisarFirmas(eventos: readonly Evento[], receptor: Receptor, anotar: Anotar, avance: Entrada['avance']): void {
  eventos.forEach((e, i) => {
    avance?.(i, eventos.length);
    const actor = receptor.actores.get(e.actor);
    if (!actor) {
      anotar('RECHAZAR', 'actor_desconocido', i, `"${e.actor}" no está en tu archivo de actores`, 'Si lo conoces, pídele su clave pública por otro medio y agrégala.');
      return;
    }
    const mensaje = mensajeAFirmar(e);
    const t = instante(e.fecha)!;
    const vigente = (k: { desde: number; hasta: number }) => t >= k.desde && t <= k.hasta;
    const corresponde = (k: { publica: string }) => firmaValida(k.publica, mensaje, e.firma!);
    if (actor.claves.filter(vigente).some(corresponde)) return;
    if (!actor.claves.filter((k) => !vigente(k)).some(corresponde)) {
      anotar('RECHAZAR', 'firma', i, `la firma no corresponde a "${e.actor}" y a lo que dice el evento`, 'El evento cambió después de firmarse o lo firmó otro: pide el original.');
    } else {
      anotar('RECHAZAR', 'clave_vigencia', i, `la clave de "${e.actor}" no estaba vigente el ${fechaCorta(e.fecha)}`, 'Pide que lo firmen con la clave vigente en esa fecha.');
    }
  });
  avance?.(eventos.length, eventos.length);
}

function compararRaiz(hojas: string[], guardada: Registro | undefined, anotar: Anotar): void {
  if (guardada?.eventos === 0) {
    anotar('AVISO', 'raiz_vacia', null, 'la raíz guardada es de cero eventos: no sirve para comparar', 'Recupera la raíz de un historial que sí hayas recibido.');
    return;
  }
  if (!guardada) {
    anotar('AVISO', 'sin_raiz', null, 'no hay raíz de una vez anterior con qué comparar', 'Guarda la raíz de este historial y úsala la próxima vez.');
    return;
  }
  const { eventos: n, raiz } = guardada;
  if (n > hojas.length) {
    anotar('RECHAZAR', 'historia_recortada', null, `antes había ${numero(n)} eventos y ahora hay ${numero(hojas.length)}`, 'Quitaron eventos: pide el historial completo.');
    return;
  }
  if (verificaConsistencia(n, raiz, hojas.length, raizMerkle(hojas), pruebaConsistencia(n, hojas))) return;
  const primera = guardada.hojas?.findIndex((h, i) => h !== hojas[i]);
  anotar(
    'RECHAZAR', 'historia_cambiada', primera === undefined || primera < 0 ? null : primera,
    primera === undefined || primera < 0 ? `alguno de los primeros ${numero(n)} eventos no es el que guardaste` : `el evento ${primera + 1} no es el que guardaste en esa posición`,
    'La historia se reescribió: no la aceptes sin el archivo anterior y una explicación.',
  );
}

/** La raíz de un historial, para guardarla. No comprueba firmas ni reglas. */
export function registroDe(historial: string | Uint8Array): Registro {
  const hojas = leerHistorial(historial).eventos.map((v, i) => hojaDe(leerEvento(v, `evento ${i + 1}`)));
  return { eventos: hojas.length, raiz: raizMerkle(hojas), hojas };
}

export { escribirRegistro };
