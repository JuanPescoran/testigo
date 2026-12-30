import { hexToBytes } from '@noble/hashes/utils.js';
import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  arbol, hashHoja, pruebaConsistencia, pruebaInclusion, raizMerkle, verificaConsistencia, verificaInclusion,
} from '../src/nucleo/merkle.ts';

const DATOS = ['', '00', '10', '2021', '3031', '40414243', '5051525354555657', '606162636465666768696a6b6c6d6e6f'];
const HOJAS = DATOS.map((h) => hashHoja(hexToBytes(h)));
const RAICES = [
  'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  '6e340b9cffb37a989ca544e6bb780a2c78901d3fb33738768511a30617afa01d',
  'fac54203e7cc696cf0dfcb42c92a1d9dbaf70ad9e621f4bd8d98662f00e3c125',
  'aeb6bcfe274b70a14fb067a5e5578264db0fa9b51af5e0ba159158f329e06e77',
  'd37ee418976dd95753c1c73862b9398fa2a2cf9b4ff0fdfe8b30cd95209614b7',
  '4e3bbb1f7b478dcfe71fb631631519a3bca12c9aefca1612bfce4c13a86264d4',
  '76e67dadbcdf1e10e1b74ddc608abd2f98dfb16fbce75277b5232a127f2087ef',
  'ddb89be403809e325750d3d263cd78929c2942b7942a34b77e122c9594a74c8c',
  '5dc9da79a70659a9ad559cb701ded9a2ab9d823aad2f4960cfe370eff4604328',
];

const hojas = (n: number) => Array.from({ length: n }, (_, i) => hashHoja(new TextEncoder().encode(`evento ${i}`)));
const otra = hashHoja(new TextEncoder().encode('otra'));

describe('árbol de RFC 9162', () => {
  it.each(RAICES.map((raiz, n) => [n, raiz] as const))('vector de transparency-dev/merkle, n=%i', (n, raiz) => {
    expect(raizMerkle(HOJAS.slice(0, n))).toBe(raiz);
  });

  it('toda hoja prueba su inclusión y ninguna otra pasa, de 1 a 64', () => {
    for (let n = 1; n <= 64; n++) {
      const d = hojas(n);
      const raiz = raizMerkle(d);
      expect(arbol(d).hash).toBe(raiz);
      for (let i = 0; i < n; i++) {
        const p = pruebaInclusion(i, d);
        expect(verificaInclusion(d[i]!, i, n, p, raiz)).toBe(true);
        expect(verificaInclusion(otra, i, n, p, raiz)).toBe(false);
      }
    }
  });

  it('toda extensión honesta pasa la consistencia, para todo tamaño de 1 a 64', () => {
    for (let n = 1; n <= 64; n++) {
      const d = hojas(n);
      for (let m = 0; m <= n; m++) {
        const p = pruebaConsistencia(m, d);
        expect(verificaConsistencia(m, raizMerkle(d.slice(0, m)), n, raizMerkle(d), p), `${m} de ${n}`).toBe(true);
      }
    }
  });

  it('una historia reescrita no pasa la consistencia', () => {
    fc.assert(
      fc.property(fc.integer({ min: 2, max: 64 }), fc.nat(), fc.nat(), (n, a, b) => {
        const m = 1 + (a % (n - 1));
        const viejas = hojas(n).slice(0, m);
        const nuevas = hojas(n);
        nuevas[b % m] = otra;
        return !verificaConsistencia(m, raizMerkle(viejas), n, raizMerkle(nuevas), pruebaConsistencia(m, nuevas));
      }),
    );
  });
});
