import { describe, expect, it } from 'vitest';
import { canonico, leerJson, limpio } from '../src/nucleo/json.ts';

const leer = (t: string | Uint8Array) => leerJson(t, 'x');

describe('texto canónico', () => {
  it('da lo mismo con las claves en otro orden y otros espacios', () => {
    expect(canonico(leer('{"b":[1,{"d":"ñ","c":2}],"a":"x"}'))).toBe(canonico(leer('{ "a" : "x", "b": [ 1, {"c":2,"d":"\\u00f1"} ] }')));
    expect(canonico({ b: 1, a: 'x' })).toBe('{"a":"x","b":1}');
  });
  it('rechaza decimales al leer y al escribir', () => {
    for (const t of ['1.5', '1.0', '1e3', '01', '-0', '9007199254740993']) expect(() => leer(t), t).toThrow();
    expect(() => canonico(1.5)).toThrow(/entero/);
  });
});

describe('lectura estricta', () => {
  it.each([
    ['{"a":1,"a":2}', /repetido/],
    ['{"a":1,"\\u0061":2}', /repetido/],
    ['true', /solo se admiten/],
    ['null', /solo se admiten/],
    ['"\\ud800"', /surrogate/],
    ['[1,]', /solo se admiten/],
    ['{} {}', /sobra/],
    ['[[[[[[[[[[[1]]]]]]]]]]]', /demasiadas/],
    ['"abc', /sin cerrar/],
    ['', /solo se admiten/],
  ])('rechaza %s', (t, motivo) => {
    expect(() => leer(t)).toThrow(motivo);
  });
  it('trata __proto__ como un campo más', () => {
    expect(canonico(leer('{"__proto__":1}'))).toBe('{"__proto__":1}');
  });
  it('corta por tamaño y por codificación', () => {
    expect(() => leer('x'.repeat(5_000_001))).toThrow(/5 MB/);
    expect(() => leer(`"${'ñ'.repeat(2_500_001)}"`)).toThrow(/5 MB/);
    expect(() => leer(new Uint8Array([34, 255, 34]))).toThrow(/UTF-8/);
    expect(leer(new Uint8Array([0xef, 0xbb, 0xbf, 49]))).toBe(1);
  });
  it('aguanta un texto de casi 5 MB sin caerse', () => {
    expect(leer(`"${'\\n'.repeat(2_400_000)}"`)).toHaveLength(2_400_000);
  });
  it('no deja pasar caracteres de control a los mensajes', () => {
    expect(limpio('a\u001b[2J\u202eb')).toBe('a\\u{1b}[2J\\u{202e}b');
  });
});
