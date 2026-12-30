import type { Nodo, Severidad } from '../nucleo/indice.ts';

export type Estado = 'bien' | Severidad;
export type Vista = { nodo: Nodo; estado: Estado; nivel: number; x: number; hijos: Vista[] };

const PESO: Record<Estado, number> = { bien: 0, AVISO: 1, REVISAR: 2, RECHAZAR: 3 };

/** El peor de dos estados. */
export const peor = (a: Estado, b: Estado): Estado => (PESO[a] >= PESO[b] ? a : b);

/** El peor estado entre las hojas [desde, hasta). */
function estadoDe(n: Nodo, estados: ReadonlyMap<number, Estado>): Estado {
  let e: Estado = 'bien';
  for (const [i, v] of estados) if (i >= n.desde && i < n.hasta) e = peor(e, v);
  return e;
}

/**
 * Parte del árbol que cabe en la pantalla: como máximo `cupo` puntas.
 * Abre primero las ramas con la falla más grave; lo que no cabe queda como racimo.
 */
export function recortar(raiz: Nodo, estados: ReadonlyMap<number, Estado>, cupo: number): { arbol: Vista; puntas: Vista[] } {
  const vista = (nodo: Nodo): Vista => ({ nodo, estado: estadoDe(nodo, estados), nivel: 0, x: 0, hijos: [] });
  const arbol = vista(raiz);
  const abiertas = [arbol];
  let cuantas = 1;
  while (cuantas < cupo) {
    let mejor = -1;
    for (let i = 0; i < abiertas.length; i++) {
      const v = abiertas[i]!;
      if (!v.nodo.izq) continue;
      const m = mejor < 0 ? undefined : abiertas[mejor]!;
      const gana = !m || PESO[v.estado] > PESO[m.estado] ||
        (PESO[v.estado] === PESO[m.estado] && v.nodo.hasta - v.nodo.desde > m.nodo.hasta - m.nodo.desde);
      if (gana) mejor = i;
    }
    if (mejor < 0) break;
    const v = abiertas[mejor]!;
    v.hijos = [vista(v.nodo.izq!), vista(v.nodo.der!)];
    abiertas.splice(mejor, 1, ...v.hijos);
    cuantas++;
  }
  const puntas: Vista[] = [];
  const medir = (v: Vista): void => {
    if (v.hijos.length === 0) {
      v.x = puntas.push(v) - 1;
      return;
    }
    v.hijos.forEach(medir);
    v.nivel = 1 + Math.max(...v.hijos.map((h) => h.nivel));
    v.x = (v.hijos[0]!.x + v.hijos[1]!.x) / 2;
  };
  medir(arbol);
  return { arbol, puntas };
}
