export type Tono = 'bien' | 'AVISO' | 'REVISAR' | 'RECHAZAR' | 'apagada';

const TONOS: Record<Tono, [number, number, number]> = {
  bien: [112, 214, 96],
  AVISO: [96, 204, 150],
  REVISAR: [244, 160, 62],
  RECHAZAR: [236, 82, 66],
  apagada: [54, 98, 76],
};

const hechas = new Map<Tono, string>();

/** Una hoja con relieve, nervios y luz desde arriba, calculada píxel a píxel. Devuelve un PNG en data URL. */
export function dibujoDeHoja(tono: Tono): string {
  const ya = hechas.get(tono);
  if (ya) return ya;
  const ancho = 120;
  const alto = 168;
  const lienzo = document.createElement('canvas');
  lienzo.width = ancho;
  lienzo.height = alto;
  const ctx = lienzo.getContext('2d')!;
  const imagen = ctx.createImageData(ancho, alto);
  const [r, g, b] = TONOS[tono];
  const borde = (t: number) => (t <= 0 || t >= 1 ? 0 : 0.47 * Math.sin(Math.PI * t ** 0.78) ** 0.85 * (1 - 0.22 * t ** 3));
  const relieve = (u: number, t: number) => {
    const w = borde(t) || 0.001;
    const q = Math.min(1, Math.abs(u) / w);
    const vena = Math.abs((((t * 7 - Math.abs(u) * 9) % 1) + 1) % 1 - 0.5);
    return 0.2 * Math.sqrt(1 - q * q) + 0.42 * Math.abs(u) - 0.014 * Math.exp(-((vena / 0.09) ** 2)) * (1 - q) + 0.022 * Math.exp(-((u / 0.012) ** 2));
  };
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const t = y / (alto - 1);
      const u = (x - ancho / 2) / ancho - 0.035 * Math.sin(t * Math.PI);
      const dentro = (borde(t) - Math.abs(u)) * ancho;
      if (dentro <= 0) continue;
      const e = 0.008;
      const nx = -(relieve(u + e, t) - relieve(u - e, t)) / (2 * e);
      const ny = -(relieve(u, t + e) - relieve(u, t - e)) / (2 * e * 1.4);
      const n = Math.hypot(nx, ny, 1);
      const luz = Math.max(0, (nx * -0.42 + ny * -0.62 + 0.66) / n);
      const brillo = Math.max(0, (nx * -0.25 + ny * -0.38 + 0.89) / n) ** 28;
      const nervio = Math.exp(-((u / 0.011) ** 2)) * (1 - t * 0.7);
      const canto = dentro < 3 ? 0.22 : 0;
      const k = 0.24 + 0.92 * luz + canto;
      const p = (y * ancho + x) * 4;
      imagen.data[p] = r * k + 150 * brillo + 70 * nervio;
      imagen.data[p + 1] = g * k + 160 * brillo + 70 * nervio;
      imagen.data[p + 2] = b * k + 130 * brillo + 40 * nervio;
      imagen.data[p + 3] = Math.min(1, dentro) * 255;
    }
  }
  ctx.putImageData(imagen, 0, 0);
  const url = lienzo.toDataURL();
  hechas.set(tono, url);
  return url;
}
