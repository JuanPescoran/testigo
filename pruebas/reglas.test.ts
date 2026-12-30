import { describe, expect, it } from 'vitest';
import { c, cosecha, paso, receptor, reglas, revisar } from './ayudas.ts';

const secar = (salen: number) => paso('TRANSFORMACION', 'A', 100_000, 'B', salen, { producto: 'pergamino' });

describe('rendimiento', () => {
  it('19 kg de 100 kg con máximo 0,20 pasa; 20 kg justos pasan; 25 kg falla', () => {
    expect(revisar([cosecha(), secar(19_000)]).resultado).toBe('ACEPTAR');
    expect(revisar([cosecha(), secar(20_000)]).resultado).toBe('ACEPTAR');
    expect(reglas(revisar([cosecha(), secar(20_001)]))).toEqual(['rendimiento']);
    const informe = revisar([cosecha(), secar(25_000)]);
    expect(informe.resultado).toBe('RECHAZAR');
    expect(informe.hallazgos[0]).toMatchObject({ evento: 'e2', regla: 'rendimiento', dato: 'salen 25000 g de 100000 g; tu máximo es 20000 g' });
  });
  it('una conversión que no declaraste no pasa sola', () => {
    const informe = revisar([cosecha(), paso('TRANSFORMACION', 'A', 100_000, 'B', 90_000, { producto: 'verde' })]);
    expect([informe.resultado, reglas(informe)]).toEqual(['REVISAR', ['sin_rendimiento']]);
  });
});

describe('cantidades y lotes', () => {
  const casos: [string, Parameters<typeof revisar>[0], string[]][] = [
    ['gastar dos veces', [cosecha(), paso('ACOPIO', 'A', 100_000, 'B', 100_000), paso('ACOPIO', 'A', 1, 'C', 1)], ['lote_gastado']],
    ['usar en partes', [cosecha(), paso('ACOPIO', 'A', 60_000, 'B', 60_000), paso('ACOPIO', 'A', 40_000, 'C', 40_000)], []],
    ['sacar más de lo que hay', [cosecha(), paso('ACOPIO', 'A', 100_001, 'B', 100_001)], ['lote_gastado']],
    ['usar un lote que no entró', [paso('ACOPIO', 'A', 1, 'B', 1)], ['sale_sin_entrar']],
    ['salir antes de entrar', [paso('ACOPIO', 'A', 1, 'B', 1), cosecha()], ['sale_sin_entrar']],
    ['salidas más pesadas que entradas', [cosecha(), paso('ACOPIO', 'A', 100_000, 'B', 100_001)], ['suma']],
    ['volver a llenar un lote', [cosecha(), cosecha()], ['lote_repetido']],
    ['salida con el mismo lote', [cosecha(), paso('ACOPIO', 'A', 100_000, 'A', 100_000)], ['lote_repetido']],
    ['cosecha con entradas', [cosecha(), { ...cosecha('B'), entradas: c('A', 1) }], ['forma']],
    ['mezclar productos', [cosecha(), { ...cosecha('V'), producto: 'verde' }, { tipo: 'ACOPIO', entradas: [...c('A', 1), ...c('V', 1)], salidas: c('M', 2) }], ['mezcla']],
  ];
  it.each(casos)('%s', (_, pasos, esperado) => {
    expect(reglas(revisar(pasos))).toEqual(esperado);
  });
  it('rechaza un id repetido', () => {
    expect(reglas(revisar([cosecha(), { ...cosecha('B'), id: 'e1' }]))).toContain('id_repetido');
  });
});

describe('cosecha', () => {
  it('pide revisar si se cosecha algo que solo sale de una transformación', () => {
    expect(reglas(revisar([{ ...cosecha(), producto: 'pergamino' }]))).toEqual(['cosecha_procesada']);
  });
});

describe('nombres de producto', () => {
  it.each(['Pergamino', '  PERGAMÍNO ', 'pergamino'])('cosechar "%s" es cosechar un producto procesado', (producto) => {
    expect(reglas(revisar([{ ...cosecha(), producto }]))).toEqual(['cosecha_procesada']);
  });
  it('minúsculas, tildes y espacios no cambian la conversión ni el producto', () => {
    const actores = receptor({ conversiones: [{ de: 'Café cereza', a: 'café  pergamino', maximoPorMil: 200 }] });
    const informe = revisar([{ ...cosecha(), producto: 'CAFE CEREZA' }, paso('TRANSFORMACION', 'A', 100_000, 'B', 19_000, { producto: 'Cafe Pergamino' })], { actores });
    expect([informe.resultado, reglas(informe)]).toEqual(['ACEPTAR', []]);
  });
  it('un producto que quien recibe no tiene en su lista no pasa en silencio', () => {
    const informe = revisar([{ ...cosecha(), producto: 'cacao' }]);
    expect([informe.resultado, reglas(informe)]).toEqual(['REVISAR', ['producto_desconocido']]);
    expect(revisar([{ ...cosecha(), producto: 'Cacao' }], { actores: receptor({ productos: ['cacao'] }) }).resultado).toBe('ACEPTAR');
  });
});

describe('despacho y recepción', () => {
  const despacho = paso('DESPACHO', 'A', 100_000, 'G', 100_000);
  const recibe = (llega: number, g = 100_000) => paso('RECEPCION', 'G', g, 'R', llega, { actor: 'beto' });

  it('acepta dentro de la tolerancia, por arriba y por abajo', () => {
    for (const llega of [99_500, 100_000, 100_500]) expect(reglas(revisar([cosecha(), despacho, recibe(llega)])), `${llega}`).toEqual([]);
  });
  it.each([99_499, 100_501])('rechaza %i g de 100 000 g', (llega) => {
    expect(reglas(revisar([cosecha(), despacho, recibe(llega)]))).toContain('recepcion_tolerancia');
  });
  it('no deja esconder la merma recibiendo solo una parte', () => {
    expect(reglas(revisar([cosecha(), despacho, recibe(50_000, 50_000)]))).toContain('recepcion_parcial');
  });
  it('no deja usar lo que sigue en camino ni recibir lo que no se despachó', () => {
    expect(reglas(revisar([cosecha(), despacho, paso('ACOPIO', 'G', 1, 'Z', 1)]))).toEqual(['en_transito']);
    expect(reglas(revisar([cosecha(), paso('RECEPCION', 'A', 100_000, 'R', 100_000)]))).toEqual(['recepcion_sin_despacho']);
  });
  it('repartir en lotes chicos no borra el excedente', () => {
    const partes = Array.from({ length: 100 }, (_, i) => ({ lote: `p${i}`, gramos: 1004 }));
    const informe = revisar([
      cosecha(), despacho, recibe(100_400),
      { tipo: 'ACOPIO', entradas: c('R', 100_400), salidas: partes },
      { tipo: 'DESPACHO', entradas: partes, salidas: c('G2', 100_400) },
      paso('RECEPCION', 'G2', 100_400, 'R2', 100_800),
    ]);
    expect(reglas(informe)).toEqual(['excedente_acumulado']);
  });
  it('avisa si el peso crece tramo a tramo dentro de la tolerancia', () => {
    const informe = revisar([
      cosecha(), despacho, recibe(100_400),
      paso('DESPACHO', 'R', 100_400, 'G2', 100_400), paso('RECEPCION', 'G2', 100_400, 'R2', 100_800),
    ]);
    expect([informe.resultado, reglas(informe)]).toEqual(['REVISAR', ['excedente_acumulado']]);
  });
});

describe('correcciones', () => {
  const corregir = (salen: number, extra: object = {}) => ({
    tipo: 'CORRECCION' as const, corrige: 'e2', motivo: 'mal pesado', entradas: c('A', 100_000), salidas: c('B', salen), ...extra,
  });

  it('una corrección válida arregla el dato y deja visible el original', () => {
    const informe = revisar([cosecha(), secar(25_000), corregir(19_000)]);
    expect([informe.resultado, reglas(informe)]).toEqual(['ACEPTAR', ['correccion']]);
    expect(informe.eventos[1]!.salidas[0]!.gramos).toBe(25_000);
    expect(informe.hallazgos.find((h) => h.regla === 'correccion')!.dato).toContain('sale B 25000 g');
  });
  it('las reglas se aplican a lo corregido', () => {
    expect(reglas(revisar([cosecha(), secar(19_000), corregir(25_000)]))).toEqual(['rendimiento', 'correccion_sube']);
  });
  it('una corrección que sube cantidades no pasa sola', () => {
    expect(revisar([cosecha(), secar(18_000), corregir(19_000)]).resultado).toBe('REVISAR');
  });
  it('bajar una entrada libera producto: tampoco pasa sola', () => {
    const informe = revisar([cosecha(), secar(19_000), corregir(9_000, { entradas: c('A', 50_000) })]);
    expect([informe.resultado, reglas(informe)]).toEqual(['REVISAR', ['correccion_sube']]);
  });
  it.each([
    ['de otro actor', { actor: 'beto' }],
    ['de un evento que no existe', { corrige: 'e9' }],
    ['de sí misma', { corrige: 'e3' }],
    ['con fecha anterior', { fecha: '2026-03-01T00:00:00Z' }],
  ])('rechaza una corrección %s', (_, extra) => {
    expect(reglas(revisar([cosecha(), secar(19_000), corregir(18_000, extra)]))).toContain('correccion');
  });
  it('rechaza corregir una corrección', () => {
    expect(reglas(revisar([cosecha(), secar(19_000), corregir(18_000), corregir(17_000, { corrige: 'e3' })]))).toContain('correccion');
  });
});

describe('fechas y claves', () => {
  it('pide revisar fechas fuera de orden o en el futuro', () => {
    expect(reglas(revisar([cosecha(), { ...cosecha('B'), fecha: '2026-02-01T12:00:00Z' }]))).toEqual(['orden_fechas']);
    expect(reglas(revisar([cosecha()], { ahora: '2026-02-01T00:00:00Z' }))).toEqual(['fecha_futura']);
  });
  it('compara instantes, no textos, con zonas distintas', () => {
    expect(reglas(revisar([cosecha(), { ...paso('ACOPIO', 'A', 1, 'B', 1), fecha: '2026-03-01T08:00:00-05:00' }]))).toEqual([]);
    expect(reglas(revisar([cosecha(), { ...paso('ACOPIO', 'A', 1, 'B', 1), fecha: '2026-03-01T13:00:00+05:00' }]))).toEqual(['fecha_lote', 'orden_fechas']);
  });
  it('rechaza una clave fuera de vigencia', () => {
    const actores = receptor().replaceAll('"desde":"2026-01-01T00:00:00Z"', '"desde":"2026-06-01T00:00:00Z"');
    expect(reglas(revisar([cosecha()], { actores }))).toEqual(['clave_vigencia']);
  });
});
