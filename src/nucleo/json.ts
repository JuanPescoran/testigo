export type Valor = string | number | Valor[] | { [clave: string]: Valor };
export type Objeto = { [clave: string]: Valor };

/** Entrada que no se puede usar: el mensaje dice qué dato es y cómo corregirlo. */
export class ErrorDeEntrada extends Error {}

export const MAX_BYTES = 5_000_000;
const MAX_PROFUNDIDAD = 8;

/** Muestra un dato ajeno sin caracteres de control ni invisibles, y recortado. */
export function limpio(texto: string): string {
  const corto = texto.length > 80 ? `${texto.slice(0, 80)}…` : texto;
  return corto.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}]/gu, (c) => `\\u{${c.codePointAt(0)!.toString(16)}}`);
}

/**
 * Lee JSON de forma estricta: sin claves repetidas, sin decimales, sin true, false ni null.
 * Lanza ErrorDeEntrada con la línea del problema.
 */
export function leerJson(entrada: string | Uint8Array, nombre: string): Valor {
  const texto = decodificar(entrada, nombre);
  let i = 0;

  const fallar = (que: string): never => {
    const linea = texto.slice(0, i).split('\n').length;
    throw new ErrorDeEntrada(`${nombre}, línea ${linea}: ${que}`);
  };
  const probar = (patron: RegExp): string | null => {
    patron.lastIndex = i;
    const hallado = patron.exec(texto);
    if (!hallado) return null;
    i = patron.lastIndex;
    return hallado[0];
  };
  const espacios = () => probar(/[ \t\r\n]*/y);
  const come = (signo: string): boolean => {
    espacios();
    if (texto[i] !== signo) return false;
    i++;
    return true;
  };
  const cadena = (): string => {
    const crudo = probar(/"[^"\\\u0000-\u001f]*(?:\\.[^"\\\u0000-\u001f]*)*"/y);
    if (crudo === null) return fallar('hay un texto sin cerrar o con un salto de línea dentro');
    let valor: string;
    try {
      valor = JSON.parse(crudo) as string;
    } catch {
      return fallar('hay un texto con un escape que no es válido');
    }
    if (!valor.isWellFormed()) return fallar('hay un texto con medio carácter Unicode (surrogate suelto)');
    return valor;
  };
  const valor = (nivel: number): Valor => {
    if (nivel > MAX_PROFUNDIDAD) return fallar('hay demasiadas listas u objetos uno dentro de otro');
    espacios();
    if (texto[i] === '"') return cadena();
    if (come('[')) {
      const lista: Valor[] = [];
      if (come(']')) return lista;
      do lista.push(valor(nivel + 1));
      while (come(','));
      return come(']') ? lista : fallar('falta ] o una coma');
    }
    if (come('{')) {
      const objeto = Object.create(null) as Objeto;
      if (come('}')) return objeto;
      do {
        espacios();
        if (texto[i] !== '"') return fallar('se esperaba el nombre de un campo entre comillas');
        const clave = cadena();
        if (clave in objeto) return fallar(`el campo "${limpio(clave)}" está repetido; deja uno solo`);
        if (!come(':')) return fallar('falta : después del nombre del campo');
        objeto[clave] = valor(nivel + 1);
      } while (come(','));
      return come('}') ? objeto : fallar('falta } o una coma');
    }
    const numero = probar(/-?(?:0|[1-9][0-9]*)/y);
    if (numero === null) return fallar('solo se admiten textos, números enteros, listas y objetos');
    if (/[.eE0-9]/.test(texto[i] ?? '')) return fallar('los números van enteros, sin decimales ni exponente (usa gramos)');
    const n = Number(numero);
    if (!Number.isSafeInteger(n) || numero === '-0') return fallar(`el número ${limpio(numero)} no es un entero utilizable`);
    return n;
  };

  const resultado = valor(0);
  espacios();
  if (i < texto.length) return fallar('sobra texto después del final');
  return resultado;
}

function decodificar(entrada: string | Uint8Array, nombre: string): string {
  const grande = () => new ErrorDeEntrada(`${nombre}: pasa de 5 MB; divídelo en lotes más pequeños`);
  if (entrada.length > MAX_BYTES) throw grande();
  if (typeof entrada === 'string') {
    if (new TextEncoder().encode(entrada).length > MAX_BYTES) throw grande();
    return entrada.replace(/^\uFEFF/, '');
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(entrada);
  } catch {
    throw new ErrorDeEntrada(`${nombre}: no es UTF-8; guárdalo de nuevo como UTF-8`);
  }
}

/** Texto canónico: claves ordenadas y sin espacios. Rechaza decimales. */
export function canonico(valor: Valor): string {
  if (typeof valor === 'string') return JSON.stringify(valor);
  if (typeof valor === 'number') {
    if (!Number.isSafeInteger(valor)) throw new ErrorDeEntrada(`${valor} no es un entero; usa gramos enteros`);
    return String(valor);
  }
  if (Array.isArray(valor)) return `[${valor.map(canonico).join(',')}]`;
  const campos = Object.keys(valor)
    .sort()
    .map((clave) => `${JSON.stringify(clave)}:${canonico(valor[clave]!)}`);
  return `{${campos.join(',')}}`;
}
