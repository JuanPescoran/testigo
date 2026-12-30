import { fechaCorta, NOMBRE_TIPO, peso, porcentaje } from './escribir.ts';
import { comparable, instante, type Cantidad, type Evento, type Receptor, type Tipo } from './formato.ts';

export type Severidad = 'RECHAZAR' | 'REVISAR' | 'AVISO';
export type Hallazgo = {
  severidad: Severidad;
  regla: string;
  evento: string | null;
  posicion: number | null;
  dato: string;
  queHacer: string;
};
export type Anotar = (severidad: Severidad, regla: string, posicion: number | null, dato: string, queHacer: string) => void;

type Vigente = { entradas: Cantidad[]; salidas: Cantidad[] };
type Lote = { saldo: number; producto: string | undefined; nace: number; enTransito: boolean; exceso: number };

const suma = (c: readonly Cantidad[]) => c.reduce((total, x) => total + x.gramos, 0);
const lotes = (c: readonly Cantidad[]) => c.map((x) => x.lote).sort().join(', ');
const gramosDe = (c: readonly Cantidad[], lote: string) => c.find((x) => x.lote === lote)?.gramos ?? 0;

/** Sube una salida, baja una entrada o cambia de lotes: cualquiera deja producto para gastar. */
const liberaProducto = (antes: Vigente, ahora: Vigente) =>
  lotes(antes.entradas) !== lotes(ahora.entradas) ||
  lotes(antes.salidas) !== lotes(ahora.salidas) ||
  ahora.salidas.some((x) => x.gramos > gramosDe(antes.salidas, x.lote)) ||
  ahora.entradas.some((x) => x.gramos < gramosDe(antes.entradas, x.lote));
const detalle = (v: Vigente) => [...v.entradas.map((x) => `entra ${x.lote} ${peso(x.gramos)}`), ...v.salidas.map((x) => `sale ${x.lote} ${peso(x.gramos)}`)].join(', ');
const formaValida = (tipo: Tipo, v: Vigente) => v.salidas.length > 0 && (tipo === 'COSECHA' ? v.entradas.length === 0 : v.entradas.length > 0);

/** Aplica cada corrección sobre su original: cambia lo que se calcula, no lo que se ve. */
function corregir(eventos: readonly Evento[], anotar: Anotar): Map<number, Vigente> {
  const posiciones = new Map<string, number>();
  const vigentes = new Map<number, Vigente>();
  eventos.forEach((e, i) => {
    if (posiciones.has(e.id)) {
      anotar('RECHAZAR', 'id_repetido', i, `el código de evento "${e.id}" ya se usó`, 'Pide el historial con un código distinto por evento.');
      return;
    }
    posiciones.set(e.id, i);
    if (e.tipo !== 'CORRECCION') return;
    const j = posiciones.get(e.corrige!);
    const original = j === undefined ? undefined : eventos[j];
    const problema = !original || j === i ? `"${e.corrige}" no es un evento anterior`
      : original.tipo === 'CORRECCION' ? `"${e.corrige}" es otra corrección; apunta al evento original`
      : original.actor !== e.actor ? `"${e.actor}" corrige un evento de "${original.actor}"`
      : instante(e.fecha)! < instante(original.fecha)! ? 'la corrección tiene fecha anterior al original'
      : !formaValida(original.tipo, e) ? `las entradas y salidas no sirven para un evento de ${NOMBRE_TIPO[original.tipo].toLowerCase()}`
      : null;
    if (problema) {
      anotar('RECHAZAR', 'correccion', i, problema, 'La corrección la firma el mismo actor y apunta al evento original.');
      return;
    }
    const antes = vigentes.get(j!) ?? original!;
    const sube = liberaProducto(antes, e);
    anotar(
      sube ? 'REVISAR' : 'AVISO', sube ? 'correccion_sube' : 'correccion', i,
      `corrige "${e.corrige}" (${e.motivo}). Antes: ${detalle(antes)}. Ahora: ${detalle(e)}`,
      sube ? 'Deja más producto para usar o cambia lotes: pide el comprobante.' : 'El original sigue visible; comprueba que el motivo te convence.',
    );
    vigentes.set(j!, { entradas: e.entradas, salidas: e.salidas });
  });
  return vigentes;
}

/** Reglas de negocio, en el orden del archivo. */
export function aplicarReglas(eventos: readonly Evento[], receptor: Receptor, ahora: number, anotar: Anotar): void {
  const vigentes = corregir(eventos, anotar);
  const existentes = new Map<string, Lote>();
  const procesados = new Set([...receptor.conversiones.keys()].map((par) => par.split('\n')[1]));
  let anterior = -Infinity;

  eventos.forEach((e, i) => {
    const t = instante(e.fecha)!;
    if (t < anterior) anotar('REVISAR', 'orden_fechas', i, `${fechaCorta(e.fecha)} es anterior al evento que va antes`, 'Pregunta por qué se anotó fuera de orden.');
    anterior = t;
    if (t > ahora) anotar('REVISAR', 'fecha_futura', i, `${fechaCorta(e.fecha)} todavía no llega`, 'Revisa la fecha del evento y la de tu equipo.');
    if (e.tipo === 'CORRECCION') return;

    const v = vigentes.get(i) ?? e;
    const rechazar = (regla: string, dato: string, queHacer: string) => anotar('RECHAZAR', regla, i, dato, queHacer);
    if (!formaValida(e.tipo, v)) {
      rechazar('forma', `${NOMBRE_TIPO[e.tipo].toLowerCase()} con ${v.entradas.length} entradas y ${v.salidas.length} salidas`, 'La cosecha solo tiene salidas; los demás, entradas y salidas.');
    }

    const productos = new Set<string>();
    let exceso = 0;
    for (const { lote, gramos } of v.entradas) {
      const l = existentes.get(lote);
      if (!l) {
        rechazar('sale_sin_entrar', `el lote "${lote}" no ha entrado antes`, 'Falta el evento que crea ese lote: pídelo.');
        continue;
      }
      if (l.producto) productos.add(l.producto);
      if (t < l.nace) rechazar('fecha_lote', `usa "${lote}" con fecha anterior a la de su creación`, 'Pregunta cuál de las dos fechas está mal.');
      if (gramos > l.saldo) {
        rechazar('lote_gastado', `saca ${peso(gramos)} de "${lote}" y solo quedan ${peso(l.saldo)}`, 'Ese producto ya se usó o nunca existió: pide la explicación.');
      }
      if (l.enTransito && e.tipo !== 'RECEPCION') rechazar('en_transito', `"${lote}" está despachado y sin recibir`, 'Falta la recepción de ese despacho.');
      if (!l.enTransito && e.tipo === 'RECEPCION') rechazar('recepcion_sin_despacho', `"${lote}" no viene de un despacho`, 'Una recepción solo recibe lo despachado.');
      if (e.tipo === 'RECEPCION' && gramos < l.saldo) {
        rechazar('recepcion_parcial', `recibe ${peso(gramos)} de los ${peso(l.saldo)} despachados en "${lote}"`, 'La recepción declara todo lo despachado; la merma va en las salidas.');
      }
      const usado = Math.min(gramos, l.saldo);
      if (l.saldo > 0) {
        const parte = (l.exceso * usado) / l.saldo;
        exceso += parte;
        l.exceso -= parte;
      }
      l.saldo -= usado;
    }

    if (productos.size > 1) rechazar('mezcla', `junta productos distintos: ${[...productos].join(', ')}`, 'Separa un evento por producto.');
    const origen = productos.size === 1 ? [...productos][0] : undefined;
    const declarado = e.producto === undefined ? undefined : comparable(e.producto);
    const producto = declarado ?? origen;
    if (declarado !== undefined && !receptor.productos.has(declarado)) {
      anotar('REVISAR', 'producto_desconocido', i, `"${e.producto}" no está entre tus productos`, 'Revisa cómo está escrito o agrégalo a la lista de productos de tu archivo de actores.');
    }
    const entra = suma(v.entradas);
    const sale = suma(v.salidas);

    if (e.tipo === 'COSECHA' && procesados.has(declarado)) {
      anotar('REVISAR', 'cosecha_procesada', i, `declara "${e.producto}" como cosechado, y según tus conversiones sale de una transformación`, 'Pide los eventos anteriores a ese producto.');
    }

    if (e.tipo === 'TRANSFORMACION' && origen) {
      const maximo = receptor.conversiones.get(`${origen}\n${declarado}`);
      if (maximo === undefined) {
        anotar('REVISAR', 'sin_rendimiento', i, `no declaraste cuánto "${e.producto}" sale de "${origen}"`, 'Agrega la conversión a tu archivo de actores o rechaza el lote.');
      } else if (sale * 1000 > entra * maximo) {
        rechazar('rendimiento', `salen ${peso(sale)} de ${peso(entra)}; tu máximo es ${peso(Math.floor((entra * maximo) / 1000))}`, 'Pide el peso real o el origen del producto que sobra.');
      }
    }

    if (e.tipo === 'RECEPCION') {
      if (Math.abs(sale - entra) * 1000 > entra * receptor.toleranciaPorMil) {
        rechazar('recepcion_tolerancia', `llegaron ${peso(sale)} y se despacharon ${peso(entra)}; tu tolerancia es ${porcentaje(receptor.toleranciaPorMil)}`, 'Vuelve a pesar y revisa el transporte.');
      }
      exceso = Math.max(0, exceso + sale - entra);
      const dentro = Math.abs(sale - entra) * 1000 <= entra * receptor.toleranciaPorMil;
      if (dentro && exceso * 1000 > sale * receptor.toleranciaPorMil + 0.001) {
        anotar('REVISAR', 'excedente_acumulado', i, `sumando las recepciones desde la cosecha, este lote trae ${peso(Math.round(exceso))} sin origen`, 'Revisa las balanzas de los tramos anteriores.');
      }
    } else if (e.tipo !== 'COSECHA' && sale > entra) {
      rechazar('suma', `salen ${peso(sale)} y entraron ${peso(entra)}`, 'Las salidas no pueden pesar más que las entradas.');
    }

    const base = e.tipo === 'RECEPCION' ? sale : Math.max(entra, sale);
    for (const { lote, gramos } of v.salidas) {
      if (existentes.has(lote)) {
        rechazar('lote_repetido', `el lote "${lote}" ya existía`, 'Cada salida lleva un código de lote nuevo.');
        continue;
      }
      existentes.set(lote, {
        saldo: gramos, producto, nace: t, enTransito: e.tipo === 'DESPACHO',
        exceso: base > 0 ? Math.min(gramos, (exceso * gramos) / base) : 0,
      });
    }
  });
}
