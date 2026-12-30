import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { Informe, Nodo } from '../nucleo/indice.ts';
import { peor, recortar, type Estado, type Vista } from './arbol.ts';
import { dibujoDeHoja } from './hoja.ts';
import { CORTO, ESTADO, MARCA, NOMBRE, numero } from './textos.ts';

type Props = {
  informe: Informe;
  nodo: Nodo | null;
  elegida: number | null;
  alElegir: (posicion: number) => void;
};

/** El estado de cada evento, según su hallazgo más grave. */
export function estadosDe(informe: Informe): Map<number, Estado> {
  const estados = new Map<number, Estado>();
  for (const h of informe.hallazgos) if (h.posicion !== null) estados.set(h.posicion, peor(estados.get(h.posicion) ?? 'bien', h.severidad));
  return estados;
}

export function Ojo({ x, y, resultado }: { x: number; y: number; resultado: Informe['resultado'] | null }) {
  const clase = resultado === 'ACEPTAR' ? 'abierto' : resultado === 'REVISAR' ? 'medio' : resultado === 'RECHAZAR' ? 'cerrado' : 'dormido';
  return (
    <g className={`ojo ${clase}`} transform={`translate(${x} ${y})`} aria-hidden="true">
      <circle r="46" className="halo" />
      <path className="cuenca" d="M-44 0C-26-30 26-30 44 0C26 30-26 30-44 0Z" />
      <g className="iris">
        <circle r="15" className="bola" />
        <path className="ramas" d="M-7 8L0-5L7 8" />
        <circle cy="-6" r="3.2" className="punto" />
      </g>
      <path className="parpado" d="M-44 0C-26 20 26 20 44 0" />
      <path className="pestanas" d="M-24 12L-29 21M0 15V26M24 12L29 21" />
    </g>
  );
}

export function Arbol({ informe, nodo, elegida, alElegir }: Props) {
  const caja = useRef<HTMLDivElement>(null);
  const [{ ancho, alto }, medir] = useState({ ancho: 0, alto: 0 });
  const [zoom, acercar] = useState<Nodo | null>(null);

  useLayoutEffect(() => {
    const ver = new ResizeObserver(([e]) => medir({ ancho: e!.contentRect.width, alto: e!.contentRect.height }));
    ver.observe(caja.current!);
    return () => ver.disconnect();
  }, []);
  useLayoutEffect(() => acercar(null), [informe.raiz]);

  const estados = estadosDe(informe);
  const global: Estado = informe.hallazgos.filter((h) => h.posicion === null).reduce<Estado>((e, h) => peor(e, h.severidad), 'bien');
  const raiz = zoom ?? nodo;
  const dibujo = () => {
    if (!raiz || ancho === 0) return <svg width={ancho} height={alto}><Ojo x={ancho / 2} y={52} resultado={informe.resultado} /></svg>;
    const cupo = Math.max(4, Math.min(16, Math.floor(ancho / 48)));
    const { arbol: cima, puntas } = recortar(raiz, estados, cupo);
    const paso = ancho / puntas.length;
    const lado = Math.min(ancho > 600 ? 92 : 64, paso - 4, alto * 0.16);
    const yHojas = alto - lado * 1.4 - 36;
    const yRaiz = 100;
    const px = (v: Vista) => paso * (v.x + 0.5);
    const py = (v: Vista) => (cima.nivel === 0 ? yHojas : yHojas - (v.nivel / cima.nivel) * (yHojas - yRaiz));
    const ramas: React.ReactNode[] = [];
    const trazar = (v: Vista) => v.hijos.forEach((h) => {
      const [x1, y1, x2, y2] = [px(h), py(h), px(v), py(v)];
      const d = `M${x1} ${y1}C${x1} ${y1 - (y1 - y2) * 0.6} ${x2} ${y2 + (y1 - y2) * 0.5} ${x2} ${y2}`;
      const grosor = 2.5 + h.nivel * 2;
      const corte = h.estado === 'RECHAZAR' && h.hijos.length === 0;
      ramas.push(
        <Rama key={`${h.nodo.desde}-${h.nodo.hasta}`} d={d} grosor={grosor} estado={h.estado} nivel={h.nivel} corte={corte ? [(x1 * 0.66 + x2 * 0.34), (y1 + y2) / 2 + (y1 - y2) * 0.05] : null} />,
      );
      trazar(h);
    });
    trazar(cima);
    const tronco = peor(cima.estado, global);
    return (
      <>
        <svg width={ancho} height={alto} aria-hidden="true">
          <Rama d={`M${px(cima)} ${py(cima)}C${px(cima)} ${py(cima) - 34} ${ancho / 2} 90 ${ancho / 2} 52`} grosor={5 + cima.nivel * 2} estado={tronco} nivel={cima.nivel} corte={global === 'RECHAZAR' ? [(px(cima) + ancho / 2) / 2, (py(cima) + 62) / 2] : null} />
          {ramas}
          {puntas.map((p) => <line key={p.nodo.desde} className="peciolo" x1={px(p)} y1={py(p)} x2={px(p)} y2={py(p) + 8} />)}
          <Ojo x={ancho / 2} y={50} resultado={informe.resultado} />
        </svg>
        {puntas.map((p) => {
          const i = p.nodo.desde;
          const cuantos = p.nodo.hasta - i;
          const e = informe.eventos[i];
          const estilo = { left: px(p) - paso / 2, top: py(p) + 4, width: paso, '--lado': `${lado}px`, '--espera': `${(p.x % 4) * -1.3}s` } as CSSProperties;
          const hoja = <img src={dibujoDeHoja(p.estado)} alt="" width={lado} height={lado * 1.4} />;
          if (cuantos > 1) {
            return (
              <button key={`r${i}-${cuantos}`} type="button" className={`hoja racimo ${p.estado}`} style={estilo} onClick={() => acercar(p.nodo)}
                aria-label={`Racimo de los eventos ${i + 1} a ${p.nodo.hasta}, ${ESTADO[p.estado]}. Acercar`}>
                <span className="cuerpo">{hoja}{hoja}{hoja}</span>
                <Signo estado={p.estado} />
              <span className="rotulo">{numero(cuantos)}</span>
              </button>
            );
          }
          return (
            <button key={i} type="button" className={`hoja ${p.estado}${elegida === i ? ' elegida' : ''}`} style={estilo} onClick={() => alElegir(i)}
              aria-pressed={elegida === i} aria-label={`Evento ${i + 1}, ${e ? NOMBRE[e.tipo] : ''}, ${ESTADO[p.estado]}`}>
              <span className="cuerpo">{hoja}</span>
              <Signo estado={p.estado} />
              <span className="rotulo"><b>{i + 1}</b>{paso >= 46 && e && <small>{CORTO[e.tipo]}</small>}</span>
            </button>
          );
        })}
      </>
    );
  };

  return (
    <div className="arbol" ref={caja}>
      <div key={`${informe.raiz}-${informe.resultado}`}>{dibujo()}</div>
      {zoom && <button type="button" className="boton chico volver" onClick={() => acercar(null)}>Ver todo el árbol</button>}
    </div>
  );
}

function Signo({ estado }: { estado: Estado }) {
  return estado === 'bien' ? null : <span className={`signo ${estado}`} aria-hidden="true">{MARCA[estado].signo}</span>;
}

function Rama({ d, grosor, estado, nivel, corte }: { d: string; grosor: number; estado: Estado; nivel: number; corte: number[] | null }) {
  const retraso = { '--retraso': `${0.15 + nivel * 0.4}s` } as CSSProperties;
  return (
    <g className={`rama ${estado}${corte ? ' cortada' : ''}`} style={retraso}>
      <path className="sombra" d={d} strokeWidth={grosor + 4} />
      <path className="madera" d={d} strokeWidth={grosor} pathLength={100} />
      {estado !== 'RECHAZAR' && (
        <>
          <path className="resplandor" d={d} strokeWidth={grosor + 9} pathLength={100} />
          <path className="luz" d={d} strokeWidth={Math.max(1.6, grosor * 0.45)} pathLength={100} />
          <path className="motas" d={d} strokeWidth={Math.max(2.4, grosor * 0.5)} pathLength={100} />
        </>
      )}
      {corte && (
        <g className="chispa" transform={`translate(${corte[0]} ${corte[1]})`}>
          <circle r="9" />
          <path d="M-8-8L8 8M8-8L-8 8" />
        </g>
      )}
    </g>
  );
}
