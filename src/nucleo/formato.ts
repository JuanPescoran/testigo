import { canonico, ErrorDeEntrada, leerJson, limpio, type Objeto, type Valor } from './json.ts';
import { numero } from './escribir.ts';
import { claveUtilizable } from './firma.ts';
import { hashHoja, raizMerkle } from './merkle.ts';

export const TIPOS = ['COSECHA', 'ACOPIO', 'TRANSFORMACION', 'DESPACHO', 'RECEPCION', 'CORRECCION'] as const;
export type Tipo = (typeof TIPOS)[number];
export type Cantidad = { lote: string; gramos: number };
export type Evento = {
  id: string;
  tipo: Tipo;
  fecha: string;
  actor: string;
  entradas: Cantidad[];
  salidas: Cantidad[];
  producto?: string;
  corrige?: string;
  motivo?: string;
  clave?: string;
  firma?: string;
};
export type Actor = { id: string; nombre?: string; claves: { publica: string; desde: number; hasta: number }[] };
export type Receptor = {
  toleranciaPorMil: number;
  conversiones: Map<string, number>;
  productos: Set<string>;
  actores: Map<string, Actor>;
};
export type Registro = { eventos: number; raiz: string; hojas?: string[] };

export const MAX_EVENTOS = 10_000;
export const MAX_LINEAS = 100;
export const MAX_GRAMOS = 1_000_000_000;

type Campos = Record<string, Valor | undefined>;

const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const HEX64 = /^[0-9a-f]{64}$/;
const HEX128 = /^[0-9a-f]{128}$/;
const FECHA = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)(?::(\d\d)(?:\.\d{1,3})?)?(?:Z|[+-](\d\d):(\d\d))$/;

function mostrar(valor: unknown): string {
  return limpio(JSON.stringify(valor));
}

const NOMBRES: Record<string, string> = {
  formato: 'el formato del archivo', eventos: 'la lista de eventos', id: 'el código', tipo: 'el tipo', fecha: 'la fecha', actor: 'quién firma',
  entradas: 'lo que entra', salidas: 'lo que sale', producto: 'el producto', corrige: 'el evento que corrige', motivo: 'el motivo',
  clave: 'la clave', firma: 'la firma', lote: 'el código de lote', gramos: 'el peso', toleranciaPorMil: 'la tolerancia',
  productos: 'la lista de productos', conversiones: 'la lista de rendimientos', actores: 'la lista de actores', de: 'el producto de origen',
  a: 'el producto que sale', maximoPorMil: 'el rendimiento máximo', nombre: 'el nombre', claves: 'la lista de claves',
  publica: 'la clave pública', desde: 'la fecha de inicio', hasta: 'la fecha de fin', raiz: 'la raíz', hojas: 'la lista de huellas', nota: 'la nota',
};

function falla(donde: string, campo: string, valor: unknown, como: string): never {
  const nombre = NOMBRES[campo] ?? `"${campo}"`;
  const que = valor === undefined ? `falta ${nombre}` : `${nombre} tiene ${mostrar(valor)}`;
  throw new ErrorDeEntrada(`${donde}: ${que}; ${como}`);
}

function objeto(valor: unknown, donde: string, permitidos: readonly string[]): Campos {
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) {
    throw new ErrorDeEntrada(`${donde}: se esperaba un objeto entre llaves`);
  }
  for (const campo of Object.keys(valor)) {
    if (!permitidos.includes(campo)) {
      throw new ErrorDeEntrada(`${donde}: el campo "${limpio(campo)}" no existe en el formato; quítalo`);
    }
  }
  return valor as Campos;
}

function cumple(c: Campos, campo: string, donde: string, patron: RegExp, como: string): string {
  const v = c[campo];
  return typeof v === 'string' && patron.test(v) ? v : falla(donde, campo, v, como);
}

const identificador = (c: Campos, campo: string, donde: string): string =>
  cumple(c, campo, donde, ID, 'usa de 1 a 64 letras sin tilde, números, punto, guion o guion bajo');

function libre(c: Campos, campo: string, donde: string): string {
  const v = c[campo];
  if (typeof v !== 'string' || !/[\p{L}\p{N}]/u.test(v) || v.length > 500 || /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/u.test(v)) {
    falla(donde, campo, v, 'escribe de 1 a 500 caracteres con letras o números, sin saltos de línea ni caracteres invisibles');
  }
  return v;
}

function entero(c: Campos, campo: string, donde: string, min: number, max: number): number {
  const v = c[campo];
  return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max
    ? v
    : falla(donde, campo, v, `va un entero entre ${numero(min)} y ${numero(max)}`);
}

function lista(c: Campos, campo: string, donde: string, max: number): Valor[] {
  const v = c[campo];
  return Array.isArray(v) && v.length <= max ? v : falla(donde, campo, Array.isArray(v) ? `${numero(v.length)} elementos` : v, `va una lista de ${numero(max)} como máximo`);
}

/** Así se comparan los productos: en minúsculas, sin tildes y con los espacios juntos. */
export const comparable = (nombre: string) =>
  nombre.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();

function producto(c: Campos, campo: string, donde: string): string {
  const v = libre(c, campo, donde);
  return v.length <= 64 && comparable(v) !== '' ? v : falla(donde, campo, v, 'escribe el nombre del producto en 64 caracteres como máximo');
}

/** Milisegundos desde 1970 de una fecha con zona, o null si no es una fecha que exista. */
export function instante(texto: string): number | null {
  const m = FECHA.exec(texto);
  if (!m) return null;
  const [anio, mes, dia, hora, min, seg, zh, zm] = m.slice(1).map((x) => Number(x ?? 0)) as [number, number, number, number, number, number, number, number];
  const bisiesto = anio % 4 === 0 && (anio % 100 !== 0 || anio % 400 === 0);
  const dias = [31, bisiesto ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][mes - 1];
  if (anio < 1970 || !dias || dia < 1 || dia > dias || hora > 23 || min > 59 || seg > 59 || zh > 14 || zm > 59) return null;
  return Date.parse(texto);
}

function fecha(c: Campos, campo: string, donde: string): number {
  const v = c[campo];
  const t = typeof v === 'string' ? instante(v) : null;
  return t ?? falla(donde, campo, v, 'escribe una fecha que exista, con zona, como 2026-05-03T08:30:00-05:00');
}

function cantidades(c: Campos, campo: string, donde: string): Cantidad[] {
  const vistos = new Set<string>();
  return lista(c, campo, donde, MAX_LINEAS).map((v, i) => {
    const sitio = `${donde}, ${campo} ${i + 1}`;
    const o = objeto(v, sitio, ['lote', 'gramos']);
    const lote = identificador(o, 'lote', sitio);
    if (vistos.has(lote)) falla(sitio, 'lote', lote, 'ya está en esta lista; súmalo en una sola línea');
    vistos.add(lote);
    return { lote, gramos: entero(o, 'gramos', sitio, 1, MAX_GRAMOS) };
  });
}

/** Valida un evento. La firma puede faltar: así se lee un historial que aún se va a firmar. */
export function leerEvento(valor: unknown, donde: string): Evento {
  const c = objeto(valor, donde, ['id', 'tipo', 'fecha', 'actor', 'entradas', 'salidas', 'producto', 'corrige', 'motivo', 'clave', 'firma']);
  const tipo = c.tipo as Tipo;
  if (!TIPOS.includes(tipo)) falla(donde, 'tipo', tipo, `usa uno de ${TIPOS.join(', ')}`);
  const conProducto = tipo === 'COSECHA' || tipo === 'TRANSFORMACION';
  const esCorreccion = tipo === 'CORRECCION';
  for (const [campo, permitido] of [['producto', conProducto], ['corrige', esCorreccion], ['motivo', esCorreccion]] as const) {
    if (!permitido && c[campo] !== undefined) falla(donde, campo, c[campo], `${tipo} no lleva este campo`);
  }
  fecha(c, 'fecha', donde);
  const evento: Evento = {
    id: identificador(c, 'id', donde),
    tipo,
    fecha: c.fecha as string,
    actor: identificador(c, 'actor', donde),
    entradas: cantidades(c, 'entradas', donde),
    salidas: cantidades(c, 'salidas', donde),
  };
  if (conProducto) evento.producto = producto(c, 'producto', donde);
  if (esCorreccion) {
    evento.corrige = identificador(c, 'corrige', donde);
    evento.motivo = libre(c, 'motivo', donde);
  }
  if (c.clave !== undefined) evento.clave = cumple(c, 'clave', donde, HEX64, 'van 64 caracteres hexadecimales en minúscula');
  if (c.firma !== undefined) evento.firma = cumple(c, 'firma', donde, HEX128, 'van 128 caracteres hexadecimales en minúscula');
  return evento;
}

export type Historial = { eventos: Valor[]; traeClaves: boolean; nota?: string };

/** Lee el sobre del historial. Cada evento se valida aparte con leerEvento. */
export function leerHistorial(entrada: string | Uint8Array): Historial {
  const donde = 'historial';
  const c = objeto(leerJson(entrada, donde), donde, ['formato', 'nota', 'eventos', 'claves', 'actores']);
  if (c.formato !== 'testigo/1') falla(donde, 'formato', c.formato, 'debe decir "testigo/1"');
  return {
    eventos: lista(c, 'eventos', donde, MAX_EVENTOS),
    traeClaves: c.claves !== undefined || c.actores !== undefined,
    ...(c.nota !== undefined && { nota: libre(c, 'nota', donde) }),
  };
}

/** Lee el archivo de quien recibe: actores con sus claves, conversiones y tolerancia. */
export function leerReceptor(entrada: string | Uint8Array): Receptor {
  const donde = 'archivo de actores';
  const c = objeto(leerJson(entrada, donde), donde, ['formato', 'nota', 'toleranciaPorMil', 'productos', 'conversiones', 'actores']);
  if (c.formato !== 'testigo-actores/1') falla(donde, 'formato', c.formato, 'debe decir "testigo-actores/1"');
  const conversiones = new Map<string, number>();
  lista(c, 'conversiones', donde, 1000).forEach((v, i) => {
    const sitio = `${donde}, conversión ${i + 1}`;
    const o = objeto(v, sitio, ['de', 'a', 'maximoPorMil']);
    const par = `${comparable(producto(o, 'de', sitio))}\n${comparable(producto(o, 'a', sitio))}`;
    if (conversiones.has(par)) falla(sitio, 'de', o.de, 'esa conversión ya está declarada');
    conversiones.set(par, entero(o, 'maximoPorMil', sitio, 1, 1000));
  });
  const sueltos = c.productos === undefined ? [] : lista(c, 'productos', donde, 1000);
  const productos = new Set([
    ...sueltos.map((v) => comparable(producto({ productos: v }, 'productos', donde))),
    ...[...conversiones.keys()].flatMap((par) => par.split('\n')),
  ]);
  const actores = new Map<string, Actor>();
  const duenos = new Map<string, string>();
  lista(c, 'actores', donde, 1000).forEach((v, i) => {
    const sitio = `${donde}, actor ${i + 1}`;
    const o = objeto(v, sitio, ['id', 'nombre', 'claves']);
    const id = identificador(o, 'id', sitio);
    if (actores.has(id)) falla(sitio, 'id', id, 'ese actor ya está en la lista');
    const claves = lista(o, 'claves', sitio, 10).map((k) => {
      const q = objeto(k, sitio, ['publica', 'desde', 'hasta']);
      const publica = cumple(q, 'publica', sitio, HEX64, 'van 64 caracteres hexadecimales en minúscula');
      if (!claveUtilizable(publica)) falla(sitio, 'publica', publica, 'no es una clave Ed25519 segura; genera otra');
      if ((duenos.get(publica) ?? id) !== id) falla(sitio, 'publica', publica, 'esa clave ya es de otro actor');
      duenos.set(publica, id);
      const desde = fecha(q, 'desde', sitio);
      const hasta = q.hasta === undefined ? Infinity : fecha(q, 'hasta', sitio);
      if (hasta < desde) falla(sitio, 'hasta', q.hasta, 'es anterior a la fecha de inicio; corrige una de las dos');
      return { publica, desde, hasta };
    });
    actores.set(id, { id, claves, ...(o.nombre !== undefined && { nombre: libre(o, 'nombre', sitio) }) });
  });
  return { toleranciaPorMil: entero(c, 'toleranciaPorMil', donde, 0, 100), conversiones, productos, actores };
}

/** Lee la raíz que se guardó la vez anterior. */
export function leerRegistro(entrada: string | Uint8Array): Registro {
  const donde = 'raíz guardada';
  const c = objeto(leerJson(entrada, donde), donde, ['formato', 'eventos', 'raiz', 'hojas']);
  if (c.formato !== 'testigo-raiz/1') falla(donde, 'formato', c.formato, 'debe decir "testigo-raiz/1"');
  const eventos = entero(c, 'eventos', donde, 0, MAX_EVENTOS);
  const raiz = cumple(c, 'raiz', donde, HEX64, 'van 64 caracteres hexadecimales en minúscula');
  if (eventos === 0 && raiz !== raizMerkle([])) falla(donde, 'raiz', raiz, 'no es la raíz de cero eventos; recupera el archivo original');
  if (c.hojas === undefined) return { eventos, raiz };
  const hojas = lista(c, 'hojas', donde, MAX_EVENTOS).map((h) =>
    typeof h === 'string' && HEX64.test(h) ? h : falla(donde, 'hojas', h, 'cada hoja son 64 caracteres hexadecimales'),
  );
  if (hojas.length !== eventos || raizMerkle(hojas) !== raiz) {
    falla(donde, 'hojas', `${hojas.length} hojas`, 'no coinciden con la raíz ni con la cantidad; recupera el archivo original');
  }
  return { eventos, raiz, hojas };
}

const texto = new TextEncoder();

export const mensajeAFirmar = ({ firma: _, ...resto }: Evento): Uint8Array => texto.encode(canonico(resto as unknown as Objeto));

export const hojaDe = (evento: Evento): string => hashHoja(texto.encode(canonico(evento as unknown as Objeto)));

/** Texto de una raíz para guardarla en un archivo. */
export function escribirRegistro(registro: Registro): string {
  return `${JSON.stringify({ formato: 'testigo-raiz/1', ...registro }, null, 2)}\n`;
}
