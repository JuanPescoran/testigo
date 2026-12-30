#!/usr/bin/env -S node --disable-warning=ExperimentalWarning
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { numero } from './nucleo/escribir.ts';
import { clavePublica } from './nucleo/firma.ts';
import { escribirRegistro, leerRegistro, type Registro } from './nucleo/formato.ts';
import { firmarHistorial, leerClave } from './nucleo/firmar.ts';
import { ErrorDeEntrada, limpio, MAX_BYTES } from './nucleo/json.ts';
import { pruebaConsistencia, raizMerkle, verificaConsistencia } from './nucleo/merkle.ts';
import { registroDe, verificar, type Informe } from './nucleo/verificar.ts';

const AYUDA = `testigo: revisa el historial de un lote

  testigo clave --actor ID --salida ID.clave
  testigo firmar historial.json --clave ID.clave [--salida firmado.json]
  testigo verificar historial.json --actores actores.json [--raiz-guardada raiz.json]
                    [--guardar-raiz raiz.json] [--fecha 2026-05-20T00:00:00-05:00] [--json]
  testigo raiz historial.json [--salida raiz.json] [--desde raiz-anterior.json]

Código de salida: 0 aceptar o bien hecho, 1 revisar, 2 rechazar o error.`;

const CODIGO = { ACEPTAR: 0, REVISAR: 1, RECHAZAR: 2 } as const;

function leer(ruta: string): Uint8Array {
  const datos = statSync(ruta, { throwIfNoEntry: false });
  if (!datos?.isFile()) throw new ErrorDeEntrada(`no encuentro el archivo ${ruta}`);
  if (datos.size > MAX_BYTES) throw new ErrorDeEntrada(`${ruta} pasa de 5 MB; divídelo en lotes más pequeños`);
  return readFileSync(ruta);
}

function escribirNuevo(ruta: string, contenido: string, mode = 0o644): void {
  if (existsSync(ruta)) throw new ErrorDeEntrada(`${ruta} ya existe; usa otro nombre para no perder el anterior`);
  writeFileSync(ruta, contenido, { flag: 'wx', mode });
}

function pedir(valor: string | undefined, que: string): string {
  if (valor === undefined) throw new ErrorDeEntrada(`falta ${que}; corre "testigo --ayuda"`);
  return valor;
}

/** Node reporta estos errores en inglés; se dicen en español. */
function enEspanol(error: Error & { code?: string }): string {
  const opcion = /--[A-Za-z0-9-]+/.exec(error.message)?.[0] ?? '';
  if (error.code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION') return `no conozco la opción ${opcion}; corre "testigo --ayuda"`;
  if (error.code === 'ERR_PARSE_ARGS_INVALID_OPTION_VALUE') {
    return error.message.includes('does not take') ? `${opcion} no lleva valor` : `a ${opcion} le falta su valor`;
  }
  if (error.code === 'ENOENT') return 'no existe la carpeta donde se quiere escribir';
  if (error.code === 'EACCES' || error.code === 'EPERM') return 'no tienes permiso para leer o escribir ese archivo';
  return `algo falló (${error.code ?? error.name}); revisa los archivos que pasaste`;
}

function mostrar(informe: Informe): string {
  const n = informe.eventos.length;
  const lineas = [n > 0 ? `${informe.resultado} · ${numero(n)} eventos` : informe.resultado];
  if (informe.raiz) lineas.push(`raíz ${informe.raiz}`);
  for (const h of informe.hallazgos) {
    const donde = h.posicion === null ? 'historial' : `evento ${h.posicion + 1}${h.evento ? ` (${h.evento})` : ''}`;
    lineas.push('', `[${h.severidad}] ${donde} · ${h.regla}`, `  ${h.dato}`, `  Qué hacer: ${h.queHacer}`);
  }
  if (informe.omitidos > 0) lineas.push('', `Y ${numero(informe.omitidos)} hallazgos más que no se listan.`);
  return lineas.join('\n');
}

function ejecutar(argumentos: string[]): number {
  const texto = { type: 'string' } as const;
  const { values: o, positionals } = parseArgs({
    args: argumentos,
    allowPositionals: true,
    options: {
      actor: texto, salida: texto, clave: texto, actores: texto, fecha: texto, desde: texto,
      'raiz-guardada': texto, 'guardar-raiz': texto, json: { type: 'boolean' }, ayuda: { type: 'boolean' },
    },
  });
  const [comando, archivo] = positionals;
  if (o.ayuda || !comando) {
    console.log(AYUDA);
    return o.ayuda ? 0 : 2;
  }

  if (comando === 'clave') {
    const actor = pedir(o.actor, '--actor');
    const salida = pedir(o.salida, '--salida');
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(actor)) throw new ErrorDeEntrada('--actor: usa letras sin tilde, números, punto o guion');
    if (!salida.endsWith('.clave')) throw new ErrorDeEntrada('--salida: el archivo debe terminar en .clave, para que .gitignore lo deje fuera');
    const secreta = randomBytes(32).toString('hex');
    const publica = clavePublica(secreta);
    escribirNuevo(salida, `${JSON.stringify({ actor, secreta, publica }, null, 2)}\n`, 0o600);
    console.log(`Clave privada guardada en ${salida}. No la subas ni la envíes a nadie.`);
    console.log(`Clave pública de ${actor}, para el archivo de actores de quien recibe:\n${publica}`);
    return 0;
  }

  if (!['firmar', 'verificar', 'raiz'].includes(comando)) throw new ErrorDeEntrada(`no conozco "${limpio(comando)}"; corre "testigo --ayuda"`);
  const ruta = pedir(archivo, 'el archivo del historial');
  if (positionals.length > 2) throw new ErrorDeEntrada(`sobra "${limpio(positionals[2]!)}"; va un solo historial`);
  const historial = leer(ruta);

  if (comando === 'firmar') {
    const clave = leerClave(leer(pedir(o.clave, '--clave')));
    const { texto, firmados, faltan } = firmarHistorial(historial, clave);
    if (o.salida) escribirNuevo(o.salida, texto);
    else writeFileSync(ruta, texto);
    console.log(`Firmados ${firmados} eventos de ${clave.actor} en ${o.salida ?? ruta}. Sin firma de otros actores: ${faltan}.`);
    return 0;
  }

  if (comando === 'raiz') {
    if (o.desde && o.salida) throw new ErrorDeEntrada('usa --desde o --salida, no los dos a la vez');
    const registro = registroDe(historial);
    console.log(`${registro.eventos} eventos · raíz ${registro.raiz}`);
    if (o.desde) return compararCon(leerRegistro(leer(o.desde)), registro);
    if (o.salida) {
      if (registro.eventos === 0) throw new ErrorDeEntrada('el historial no tiene eventos: no hay raíz que guardar');
      escribirNuevo(o.salida, escribirRegistro(registro));
      console.log(`Guardada en ${o.salida}. Esto no revisa firmas ni reglas: para eso usa "verificar".`);
    }
    return 0;
  }

  const anterior = o['raiz-guardada'];
  const nueva = o['guardar-raiz'];
  if (nueva && existsSync(nueva) && (!anterior || resolve(anterior) !== resolve(nueva))) {
    throw new ErrorDeEntrada(`${nueva} ya existe; pásalo también en --raiz-guardada para compararlo antes de cambiarlo`);
  }
  const informe = verificar({
    historial,
    actores: leer(pedir(o.actores, '--actores')),
    ahora: o.fecha ?? new Date().toISOString(),
    ...(anterior && { raizGuardada: leer(anterior) }),
  });
  console.log(o.json ? JSON.stringify(informe, null, 2) : mostrar(informe));
  if (nueva && informe.resultado === 'ACEPTAR') {
    writeFileSync(nueva, escribirRegistro({ eventos: informe.hojas.length, raiz: informe.raiz!, hojas: informe.hojas }));
    console.error(`Raíz guardada en ${nueva}.`);
  } else if (nueva) {
    console.error('La raíz no se guardó: solo se guarda cuando el resultado es ACEPTAR.');
  }
  return CODIGO[informe.resultado];
}

function compararCon(antes: Registro, ahora: Registro): number {
  if (antes.eventos === 0) {
    console.log('La raíz guardada es de cero eventos: no sirve para comparar.');
    return 2;
  }
  const hojas = ahora.hojas!;
  const prueba = antes.eventos <= hojas.length ? pruebaConsistencia(antes.eventos, hojas) : null;
  const sigue = prueba !== null && verificaConsistencia(antes.eventos, antes.raiz, hojas.length, raizMerkle(hojas), prueba);
  if (!sigue) {
    console.log(`Los ${antes.eventos} eventos de antes ya no están iguales: la historia se recortó o se reescribió.`);
    return 2;
  }
  console.log(`Los ${antes.eventos} eventos de antes siguen iguales. Prueba de consistencia:\n${prueba.join('\n')}`);
  return 0;
}

try {
  process.exitCode = ejecutar(process.argv.slice(2));
} catch (error) {
  const conocido = error instanceof ErrorDeEntrada;
  console.error(`Error: ${conocido ? error.message : enEspanol(error as Error)}`);
  process.exitCode = 2;
}
