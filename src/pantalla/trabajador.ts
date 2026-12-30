import { arbol, ErrorDeEntrada, verificar, type Entrada, type Informe, type Nodo } from '../nucleo/indice.ts';

export type Pedido = Omit<Entrada, 'avance'>;
export type Respuesta =
  | { tipo: 'avance'; hechos: number; total: number }
  | { tipo: 'listo'; informe: Informe; nodo: Nodo | null }
  | { tipo: 'error'; mensaje: string };

const responder = (r: Respuesta) => postMessage(r);

addEventListener('message', ({ data }: MessageEvent<Pedido>) => {
  try {
    const informe = verificar({
      ...data,
      avance: (hechos, total) => {
        if (hechos % Math.max(1, Math.floor(total / 100)) === 0 || hechos === total) responder({ tipo: 'avance', hechos, total });
      },
    });
    responder({ tipo: 'listo', informe, nodo: informe.hojas.length ? arbol(informe.hojas) : null });
  } catch (error) {
    responder({ tipo: 'error', mensaje: error instanceof ErrorDeEntrada ? error.message : 'No se pudo revisar este archivo. Pídelo de nuevo a quien te lo envió.' });
  }
});
