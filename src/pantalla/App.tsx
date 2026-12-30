import { useEffect, useRef, useState } from 'react';
import { escribirRegistro, type Informe, type Nodo } from '../nucleo/indice.ts';
import { limpio } from '../nucleo/json.ts';
import indice from '../../ejemplos/indice.json' with { type: 'json' };
import { Arbol, estadosDe, Ojo } from './Arbol.tsx';
import { cambiarGramos, motivoDeRechazo, papelFinal, queFalta, type Archivo, type Papel } from './archivos.ts';
import { fecha, frase, huella, MARCA, NOMBRE, numero, peso, titulo } from './textos.ts';
import type { Pedido, Respuesta } from './trabajador.ts';

const crudos = import.meta.glob('../../ejemplos/*.json', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const ejemplo = (nombre: string): Archivo => ({ nombre, datos: new TextEncoder().encode(crudos[`../../ejemplos/${nombre}`]!) });

type Mios = Partial<Record<Papel, Archivo>>;
type Resultado = { informe: Informe; nodo: Nodo | null; pedido: Mios; ejemplo: string | null };
type Prueba = { antes: Resultado; posicion: number };

const PAPELES: [Papel, string, string][] = [
  ['historial', 'Historial del lote', 'El archivo que te manda quien vende'],
  ['actores', 'Tu archivo de actores', 'Tu lista: en quién confías. La armas tú'],
  ['raiz', 'Raíz que guardaste', 'Opcional: de la vez anterior'],
];
const VEREDICTO = {
  ACEPTAR: 'Nada contradice esta historia',
  REVISAR: 'Pregunta antes de aceptar',
  RECHAZAR: 'No aceptes este lote así',
};

export function App() {
  const [actual, mostrar] = useState<Resultado | null>(null);
  const [mios, guardarMios] = useState<Mios>({});
  const [vacio, vaciar] = useState(false);
  const [error, fallar] = useState<string | null>(null);
  const [avance, avanzar] = useState<{ hechos: number; total: number } | null>(null);
  const [elegida, elegir] = useState<number | null>(null);
  const [prueba, probar] = useState<Prueba | null>(null);
  const [encima, arrastrar] = useState(false);
  const obrero = useRef<Worker | null>(null);
  const escena = useRef<HTMLElement>(null);

  const cancelar = () => {
    obrero.current?.terminate();
    obrero.current = null;
    avanzar(null);
  };

  const revisar = (pedido: Mios, nombreEjemplo: string | null, ensayo: Prueba | null = null) => {
    cancelar();
    fallar(null);
    avanzar({ hechos: 0, total: 0 });
    const w = new Worker(new URL('./trabajador.ts', import.meta.url), { type: 'module' });
    obrero.current = w;
    w.onmessage = ({ data }: MessageEvent<Respuesta>) => {
      if (data.tipo === 'avance') return avanzar(data);
      cancelar();
      if (data.tipo === 'error') {
        if (nombreEjemplo === null) vaciar(true);
        return fallar(data.mensaje);
      }
      mostrar({ informe: data.informe, nodo: data.nodo, pedido, ejemplo: nombreEjemplo });
      probar(ensayo);
      elegir(ensayo?.posicion ?? null);
      vaciar(false);
    };
    w.onerror = () => {
      cancelar();
      fallar('La revisión se detuvo, quizá por falta de memoria. Cierra otras pestañas y vuelve a intentarlo.');
    };
    const datos: Pedido = {
      historial: pedido.historial!.datos,
      actores: pedido.actores!.datos,
      ahora: new Date().toISOString(),
      ...(pedido.raiz && { raizGuardada: pedido.raiz.datos }),
    };
    w.postMessage(datos);
  };

  const verEjemplo = (archivo: string) => {
    const caso = indice.find((c) => c.archivo === archivo)!;
    revisar({ historial: ejemplo(archivo), actores: ejemplo('actores.json'), ...(caso.conRaiz && { raiz: ejemplo('raiz-guardada.json') }) }, archivo);
  };

  const recibir = async (archivos: File[], papel?: Papel) => {
    cancelar();
    fallar(null);
    const nuevos: Mios = { ...mios };
    for (const f of archivos) {
      const motivo = motivoDeRechazo(f.name, f.size);
      if (motivo) return fallar(motivo);
      let datos: Uint8Array;
      try {
        datos = new Uint8Array(await f.arrayBuffer());
      } catch {
        return fallar(`No se pudo leer ${limpio(f.name)}. Comprueba que sea un archivo y vuelve a elegirlo.`);
      }
      nuevos[papelFinal(datos, papel)] = { nombre: f.name, datos };
    }
    guardarMios(nuevos);
    if (nuevos.historial && nuevos.actores) revisar(nuevos, null);
    else vaciar(true);
    escena.current?.scrollIntoView({ block: 'nearest' });
  };

  useEffect(() => {
    verEjemplo('rendimiento.json');
    return cancelar;
  }, []);

  const soltar = useRef(recibir);
  soltar.current = recibir;
  useEffect(() => {
    const sobre = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      arrastrar(true);
    };
    const fuera = (e: DragEvent) => e.relatedTarget === null && arrastrar(false);
    const suelta = (e: DragEvent) => {
      e.preventDefault();
      arrastrar(false);
      if (e.dataTransfer?.files.length) void soltar.current([...e.dataTransfer.files]);
    };
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && elegir(null);
    addEventListener('dragover', sobre);
    addEventListener('dragleave', fuera);
    addEventListener('drop', suelta);
    addEventListener('keydown', tecla);
    return () => {
      removeEventListener('dragover', sobre);
      removeEventListener('dragleave', fuera);
      removeEventListener('drop', suelta);
      removeEventListener('keydown', tecla);
    };
  }, []);

  const informe = vacio ? null : (actual?.informe ?? null);
  const grave = informe?.hallazgos.find((h) => h.severidad !== 'AVISO');
  const origen = actual?.ejemplo ? 'Ejemplo inventado' : Object.values(actual?.pedido ?? {}).map((a) => limpio(a.nombre)).join(' · ');
  const avisos = informe?.hallazgos.filter((h) => h.severidad === 'AVISO') ?? [];

  return (
    <>
      <header className="cabeza">
        <a className="marca" href="./">
          <img src="./favicon.svg" alt="" width="28" height="28" /> Testigo
        </a>
        <p className="privado">Tu archivo no sale de tu equipo</p>
      </header>

      <main>
        <section className={`portada ${informe?.resultado ?? 'sin'}${encima ? ' encima' : ''}`} ref={escena}>
          <Cielo />
          <h1>¿Alguien tocó la historia de tu lote?</h1>

          <div className="escena">
            {informe && actual ? (
              <Arbol informe={informe} nodo={actual.nodo} elegida={elegida} alElegir={elegir} />
            ) : (
              <Vacio mios={mios} recibir={recibir} repetir={mios.historial && mios.actores && !avance ? () => revisar(mios, null) : null} />
            )}
            {avance && <Cargando {...avance} cancelar={cancelar} />}
            {encima && <div className="soltar">Suelta aquí tus archivos</div>}
          </div>

          <div className="dictamen">
            {error && <p className="error" role="alert">{error}</p>}
            <div role="status">
              {informe && (
                <>
                  <p className="origen">{prueba ? 'Prueba: cambiaste 1 g. Tu archivo no se tocó' : origen}</p>
                  <p className="veredicto">
                    <strong>{informe.resultado}</strong> {VEREDICTO[informe.resultado]}
                  </p>
                  {grave && (
                    <p className="motivo">
                      <b>{grave.posicion !== null ? `Evento ${grave.posicion + 1}: ` : ''}{titulo(grave.regla)}.</b> {frase(grave.dato)}. {grave.queHacer}
                    </p>
                  )}
                  {!grave && <p className="motivo">Las firmas, los pesos y el orden cuadran. Eso no prueba que lo anotado pasó.</p>}
                  {avisos.length > 0 && <p className="avisos"><span aria-hidden="true">{MARCA.AVISO.signo}</span> Aviso: {avisos.map((h) => titulo(h.regla)).join(' · ')}.</p>}
                </>
              )}
              {!informe && <p className="motivo falta">{queFalta(mios) ?? 'Los dos archivos están listos.'}</p>}
            </div>
            <div className="acciones">
              {vacio ? (
                <label className="boton fuerte elegir">
                  Elegir archivos
                  <input type="file" multiple accept=".json,application/json" onChange={(e) => { if (e.target.files?.length) void recibir([...e.target.files]); e.target.value = ''; }} />
                </label>
              ) : prueba ? (
                <button type="button" className="boton fuerte" onClick={() => { mostrar(prueba.antes); probar(null); }}>Volver al original</button>
              ) : (
                <button type="button" className="boton fuerte" onClick={() => { cancelar(); fallar(null); guardarMios({}); elegir(null); vaciar(true); }}>Revisar mi archivo</button>
              )}
              <label className="ejemplos">
                <span>Ejemplos</span>
                <select value={vacio ? '' : (actual?.ejemplo ?? '')} onChange={(e) => { probar(null); verEjemplo(e.target.value); }}>
                  <option value="" disabled>Elige un caso</option>
                  {indice.map((c) => <option key={c.archivo} value={c.archivo}>{c.titulo}</option>)}
                </select>
              </label>
            </div>
            {informe && informe.eventos.length > 0 && <p className="pista">Toca una hoja y cámbiale un gramo.</p>}
          </div>
        </section>

        {informe && actual && (
          <>
            {elegida !== null && informe.eventos[elegida] && (
              <Ficha
                actual={actual}
                posicion={elegida}
                prueba={prueba}
                ocupado={avance !== null}
                cerrar={() => elegir(null)}
                volver={() => { if (prueba) mostrar(prueba.antes); probar(null); }}
                cambiar={(campo, linea, delta) => {
                  const datos = cambiarGramos(actual.pedido.historial!.datos, elegida, campo, linea, delta);
                  revisar({ ...actual.pedido, historial: { ...actual.pedido.historial!, datos } }, actual.ejemplo, { antes: prueba?.antes ?? actual, posicion: elegida });
                  if (innerWidth < 900) escena.current?.querySelector('.escena')?.scrollIntoView({ block: 'start' });
                }}
              />
            )}
            <Detalle key={informe.raiz} informe={informe} ensayo={prueba !== null} elegir={(i) => { elegir(i); escena.current?.scrollIntoView(); }} />
          </>
        )}

        <section className="bloque par">
          <article>
            <h2>Sin blockchain: tú guardas la prueba</h2>
            <p>Tú decides en quién confías con tu archivo de actores y guardas tu propia raíz. Con eso se nota si un evento cambió después de que lo viste. Una cadena de bloques tampoco sabría si el peso anotado fue el real.</p>
          </article>
          <article>
            <h2>Lo que Testigo no puede saber</h2>
            <ul>
              <li>Si lo anotado pasó de verdad: un firmante puede mentir dentro de los márgenes.</li>
              <li>La primera vez que recibes a alguien no hay raíz con qué comparar.</li>
              <li>Alguien puede mostrar historias distintas a dos personas; solo se nota si comparan raíces.</li>
              <li>No es certificación legal ni de origen.</li>
            </ul>
          </article>
        </section>
      </main>
    </>
  );
}

function Cielo() {
  return (
    <svg className="cielo" viewBox="0 0 800 600" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      {Array.from({ length: 70 }, (_, i) => (
        <circle key={i} className="estrella" cx={(i * 137.5) % 800} cy={(i * 83.7) % 330} r={i % 9 === 0 ? 1.6 : 0.8} opacity={0.2 + ((i * 7) % 10) / 16} />
      ))}
      <path className="cerro lejos" d="M0 410C40 390 62 334 94 332S130 372 156 370S226 272 264 270S312 352 344 354S404 310 434 312S490 380 522 378S606 264 644 262S700 348 732 348S780 322 800 318V600H0Z" />
      <path className="cerro medio" d="M0 470C50 450 80 398 122 396S180 452 214 452S292 388 332 388S412 470 452 470S522 410 562 410S650 462 692 462S770 420 800 398V600H0Z" />
      <path className="cerro cerca" d="M0 540C120 488 230 560 380 524S640 500 800 536V600H0Z" />
    </svg>
  );
}

function Vacio({ mios, recibir, repetir }: { mios: Mios; recibir: (f: File[], p?: Papel) => void; repetir: (() => void) | null }) {
  return (
    <div className="vacio">
      <svg viewBox="-70 -40 140 80" width="140" height="80"><Ojo x={0} y={0} resultado={null} /></svg>
      {PAPELES.map(([papel, nombre, ayuda]) => (
        <label key={papel} className={`ranura${mios[papel] ? ' lleno' : ''}`}>
          <b>{nombre}</b>
          <small>{mios[papel] ? limpio(mios[papel].nombre) : ayuda}</small>
          <input type="file" accept=".json,application/json" aria-label={nombre} onChange={(e) => { if (e.target.files?.length) recibir([...e.target.files], papel); e.target.value = ''; }} />
        </label>
      ))}
      {repetir && <button type="button" className="boton chico" onClick={repetir}>Revisar estos archivos</button>}
      <a className="molde" download="actores-de-ejemplo.json" href={`data:application/json,${encodeURIComponent(crudos['../../ejemplos/actores.json']!)}`}>
        ¿No tienes ese archivo? Baja un modelo
      </a>
    </div>
  );
}

function Cargando({ hechos, total, cancelar }: { hechos: number; total: number; cancelar: () => void }) {
  const texto = total === 0 ? 'Leyendo el archivo' : hechos < total ? `Revisando firmas: ${numero(hechos)} de ${numero(total)}` : 'Aplicando las reglas y armando el árbol';
  return (
    <div className="cargando">
      <p>{texto}</p>
      <progress aria-label={texto} {...(total > 0 && hechos < total && { value: hechos, max: total })} />
      <button type="button" className="boton" onClick={cancelar}>Cancelar</button>
    </div>
  );
}

type PropsFicha = {
  actual: Resultado;
  posicion: number;
  prueba: Prueba | null;
  ocupado: boolean;
  cerrar: () => void;
  volver: () => void;
  cambiar: (campo: 'entradas' | 'salidas', linea: number, delta: number) => void;
};

function Ficha({ actual, posicion, prueba, ocupado, cerrar, volver, cambiar }: PropsFicha) {
  const { informe } = actual;
  const e = informe.eventos[posicion]!;
  const caja = useRef<HTMLElement>(null);
  useEffect(() => caja.current?.focus({ preventScroll: true }), [posicion]);
  const hallazgos = informe.hallazgos.filter((h) => h.posicion === posicion);
  const antes = prueba?.antes.informe;
  return (
    <aside className="ficha" aria-label={`Evento ${posicion + 1}`} tabIndex={-1} ref={caja}>
      <div className="ficha-cabeza">
        <h2>{posicion + 1}. {NOMBRE[e.tipo]}</h2>
        <button type="button" className="boton chico" onClick={cerrar}>Cerrar</button>
      </div>
      {prueba && (
        <div className={`ensayo ${informe.resultado}`}>
          <p className="veredicto"><strong>{informe.resultado}</strong> Cambiaste 1 g. Tu archivo no se tocó</p>
          <button type="button" className="boton chico" onClick={volver}>Volver al original</button>
        </div>
      )}
      <p className="quien">{e.actor} · {fecha(e)}{e.producto ? ` · ${e.producto}` : ''}{e.corrige ? ` · corrige ${e.corrige}: ${e.motivo}` : ''}</p>
      {(['entradas', 'salidas'] as const).flatMap((campo) =>
        e[campo].slice(0, 6).map((c, linea) => (
          <div className="peso" key={`${campo}-${c.lote}`}>
            <span>{campo === 'entradas' ? 'Entra' : 'Sale'} <b>{peso(c.gramos)}</b> <small>{c.lote}</small></span>
            <button type="button" className="boton gramo" disabled={ocupado || c.gramos <= 1} onClick={() => cambiar(campo, linea, -1)} aria-label={`Quitar 1 gramo a ${c.lote}`}>−1 g</button>
            <button type="button" className="boton gramo" disabled={ocupado} onClick={() => cambiar(campo, linea, 1)} aria-label={`Sumar 1 gramo a ${c.lote}`}>+1 g</button>
          </div>
        )),
      )}
      <dl>
        <dt>Huella de la hoja</dt>
        <dd>{antes && antes.hojas[posicion] !== informe.hojas[posicion] && <s>{huella(antes.hojas[posicion])}</s>} <code>{huella(informe.hojas[posicion])}</code></dd>
        <dt>Raíz del árbol</dt>
        <dd>{antes && antes.raiz !== informe.raiz && <s>{huella(antes.raiz)}</s>} <code>{huella(informe.raiz)}</code></dd>
      </dl>
      {hallazgos.map((h, i) => <p key={i} className={`nota ${h.severidad}`}><b>{titulo(h.regla)}.</b> {frase(h.dato)}. {h.queHacer}</p>)}
    </aside>
  );
}

function Sello({ raiz }: { raiz: string }) {
  return (
    <div className="sello" aria-hidden="true">
      {raiz.match(/../g)!.map((byte, i) => {
        const v = parseInt(byte, 16);
        return <i key={i} style={{ background: `hsl(${70 + (v % 90)} 70% ${22 + (v >> 3)}%)`, rotate: `${(v % 8) * 45}deg` }} />;
      })}
    </div>
  );
}

function Detalle({ informe, ensayo, elegir }: { informe: Informe; ensayo: boolean; elegir: (i: number) => void }) {
  const [tope, ampliar] = useState(20);
  const estados = estadosDe(informe);
  const guardable = !ensayo && informe.resultado !== 'RECHAZAR' && informe.raiz !== null;
  return (
    <>
      <section className="bloque">
        <h2>Qué encontró y qué hacer</h2>
        <ul className="hallazgos">
          {informe.hallazgos.slice(0, tope).map((h, i) => (
            <li key={i} className={h.severidad}>
              <h3>{h.posicion !== null ? `Evento ${h.posicion + 1} · ` : ''}{titulo(h.regla)} <span><b aria-hidden="true">{MARCA[h.severidad].signo}</b> {MARCA[h.severidad].palabra}</span></h3>
              <p>{frase(h.dato)}.</p>
              <p>{h.queHacer}</p>
              {h.posicion !== null && informe.eventos[h.posicion] && <button type="button" className="boton chico" onClick={() => elegir(h.posicion!)}>Ver la hoja {h.posicion + 1}</button>}
            </li>
          ))}
        </ul>
        {informe.hallazgos.length > tope && <button type="button" className="boton" onClick={() => ampliar(tope + 50)}>Ver más hallazgos</button>}
        {informe.omitidos > 0 && <p>Hay {numero(informe.omitidos)} hallazgos más que no se listan.</p>}
      </section>
      {informe.eventos.length > 0 && (
        <section className="bloque">
          <h2>La historia, evento por evento</h2>
          <ol className="lista">
            {informe.eventos.slice(0, tope).map((e, i) => (
              <li key={i} className={estados.get(i) ?? 'bien'}>
                <button type="button" onClick={() => elegir(i)}>
                  <b>{i + 1}. {NOMBRE[e.tipo]}</b>
                  <em><span aria-hidden="true">{MARCA[estados.get(i) ?? 'bien'].signo}</span> {MARCA[estados.get(i) ?? 'bien'].palabra}</em>
                  <span>{e.actor} · {fecha(e)}</span>
                </button>
              </li>
            ))}
          </ol>
          {informe.eventos.length > tope && <button type="button" className="boton" onClick={() => ampliar(tope + 50)}>Ver más eventos ({numero(informe.eventos.length - tope)} faltan)</button>}
        </section>
      )}
      {informe.raiz && (
        <section className="bloque">
          <h2>Guarda la raíz: delata cambios futuros</h2>
          <Sello raiz={informe.raiz} />
          <p><code>{informe.raiz}</code></p>
          {guardable ? (
            <a className="boton fuerte" download="raiz.json" href={`data:application/json,${encodeURIComponent(escribirRegistro({ eventos: informe.hojas.length, raiz: informe.raiz, hojas: informe.hojas }))}`}>Guardar la raíz</a>
          ) : (
            <p>{ensayo ? 'Esta es una prueba: no se guarda.' : 'Una historia rechazada no se guarda como referencia.'}</p>
          )}
        </section>
      )}
    </>
  );
}
