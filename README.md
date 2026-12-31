# Testigo

[![CI](https://github.com/JuanPescoran/testigo/actions/workflows/ci.yml/badge.svg)](https://github.com/JuanPescoran/testigo/actions/workflows/ci.yml)

> **Cerrado el 31 de diciembre de 2026.** Se midió contra una hoja de cálculo con sumas por lote: de 600 errores de anotación plantados, Testigo atrapó 516 y la hoja 515. Además, ya hay herramientas abiertas y gratis para esto, como INATrace. El código queda como referencia; [el detalle](docs/decisiones.md#por-qué-se-cerró).

Testigo revisa el historial de un lote (café, cacao, palta) y dice qué evento falla y por qué, para el acopiador o exportador pequeño que tiene que aceptarlo o rechazarlo. El archivo se revisa en tu equipo y no se sube a ningún lado.

![Testigo con un lote en regla: la luz sube de cinco hojas hasta un ojo abierto](docs/captura.png)

[Demo](https://juanpescoran.github.io/testigo/) · **In English:** checks the history of a produce lot (coffee, cocoa, avocado) and says which event fails and why: signature, order, weights or rewritten history. Ed25519 signatures, an RFC 6962 Merkle tree with consistency proofs, and mass balance, with no blockchain and an explanation of why it is not needed. TypeScript core, CLI and web page; the file never leaves your computer.

Nació de un proyecto universitario en grupo. Esta versión está escrita desde cero.

## Cómo probarlo

Necesitas Node 22.18 o superior.

```
npm ci
node src/cli.ts verificar ejemplos/bueno.json --actores ejemplos/actores.json --raiz-guardada ejemplos/raiz-guardada.json
node src/cli.ts verificar ejemplos/rendimiento.json --actores ejemplos/actores.json
npm run pruebas
npm run dev
```

El primero sale ACEPTAR y el segundo RECHAZAR. `npm run dev` abre la página: sueltas tus dos archivos, el historial que te mandan y tu archivo de actores (y la raíz, si la guardaste), y cada evento aparece como una hoja. Si falta uno de los dos, te dice cuál. Si todo pasa, la luz llega a la raíz y el ojo se abre; si algo falla, se corta en esa hoja. Puedes tocar una hoja y sumarle un gramo para ver cómo cambian la firma y la raíz. Los archivos de `ejemplos/` son inventados y están firmados con claves de juguete.

Con tus propios datos:

```
node src/cli.ts clave --actor mi-finca --salida mi-finca.clave
node src/cli.ts firmar historial.json --clave mi-finca.clave
node src/cli.ts verificar historial.json --actores actores.json --guardar-raiz raiz.json
node src/cli.ts verificar historial.json --actores actores.json --raiz-guardada raiz.json
```

La tercera línea es la primera vez que recibes a alguien; la cuarta, las siguientes. El archivo `.clave` es privado: no lo subas ni lo envíes. `actores.json` lo armas tú, con las claves públicas que te dio cada actor por otro medio; copia la forma de `ejemplos/actores.json`. Tus productos son los de `conversiones` más los que pongas en `"productos"` (por ejemplo, `"productos": ["cacao en grano"]`).

La salida es 0 (ACEPTAR), 1 (REVISAR) o 2 (RECHAZAR o error).

## El cálculo del corazón

**Rendimiento.** Tú declaras que de café cereza a pergamino sale como máximo el 20 % (0.20). Este número es de ejemplo: pon el tuyo.

- Entran 100 kg de cereza. El máximo es 100 × 0.20 = 20 kg.
- Salen 19 kg: pasa.
- Salen 25 kg: falla, sobran 5 kg sin origen. El mensaje es «salen 25 kg de 100 kg; tu máximo es 20 kg».

Dentro de los archivos los pesos van en gramos enteros y el rendimiento en por mil (200).

**Árbol.** Cada evento es una hoja: `SHA-256(0x00 ‖ evento)`. Dos hojas se juntan en `SHA-256(0x01 ‖ izquierda ‖ derecha)` hasta quedar una sola raíz. Con cinco eventos:

```
              raíz
            /      \
        n(1-4)      h5
        /    \
    n(1-2)  n(3-4)
    /   \    /   \
   h1   h2  h3   h4
```

Si guardaste la raíz cuando había tres eventos, el historial de cinco tiene que contener esos tres sin cambios. Si alguien cambia la cosecha y vuelve a firmar todo, las firmas cuadran, pero la raíz de los tres primeros ya no es la tuya.

## Qué revisa

| Revisa | Resultado si falla |
|---|---|
| Formato, firma de cada evento y vigencia de la clave | RECHAZAR |
| Que nada salga antes de entrar ni se use dos veces | RECHAZAR |
| Que las salidas no pesen más que las entradas (en la recepción manda tu tolerancia) | RECHAZAR |
| Rendimiento de cada transformación | RECHAZAR; REVISAR si no declaraste la conversión |
| Recepción contra despacho, con tu tolerancia | RECHAZAR; REVISAR si el peso ganado desde la cosecha pasa la tolerancia (la merma posterior lo reduce en la misma proporción) |
| Correcciones: mismo actor y evento anterior | RECHAZAR; REVISAR si dejan más producto para usar |
| Fechas fuera de orden, futuras, o cosecha de un producto procesado | REVISAR |
| Producto que no está en tu lista (se compara sin distinguir mayúsculas, tildes ni espacios de más) | REVISAR |
| Raíz que guardaste | RECHAZAR |

## Por qué no usa blockchain

Tú decides en quién confías con tu archivo de actores y guardas tu propia raíz. Eso basta para saber si un evento cambió después de que lo viste. Una cadena de bloques tampoco sabría si el peso anotado fue el real.

## Cómo se comprobó

`npm run pruebas` corre estas comprobaciones:

- Raíces del árbol para 0 a 8 hojas, contra los datos de prueba de [transparency-dev/merkle](https://github.com/transparency-dev/merkle/blob/main/testonly/constants.go).
- Firmas contra los vectores 1 a 3 de [RFC 8032, sección 7.1](https://www.rfc-editor.org/rfc/rfc8032.txt).
- Inclusión y consistencia según [RFC 9162](https://www.rfc-editor.org/rfc/rfc9162.txt), para todo tamaño de 1 a 64.
- Historiales honestos al azar (cosechas, viajes, secado, trilla, partición y mezcla) siempre dan ACEPTAR.
- Con entradas al azar (fast-check): cambiar un byte de un evento, quitar un evento y darle basura al verificador.
- Los siete ejemplos dan el resultado anunciado y la línea de comandos sale con el código correcto.
- En la página: el recorte de árboles grandes, el tamaño del archivo antes de leerlo, el cambio de un gramo, qué archivo falta y que cada severidad tenga signo y palabra, no solo color.

Aparte, un recorrido en Chromium a 360×640 y 1280×800 comprueba la página, incluido arrastrar y soltar uno, dos y tres archivos. Va fuera de `npm run pruebas` porque instala un navegador y por eso no corre en CI. Necesita Python con Playwright:

```
npm run compilar
pip install playwright
python -m playwright install chromium
python pruebas/navegador/recorrido.py
```

## Límites

- Dos pesadas al alza, cada una dentro de tu tolerancia, pueden pasarla sumadas: sale REVISAR aunque nadie mienta. La propiedad que se prueba es que, si cada pesada cae a no más de 0.4 tolerancias del peso real, el historial sale ACEPTAR.
- Testigo no sabe si lo anotado pasó de verdad. Un firmante puede mentir dentro de los márgenes, o declarar una cosecha que no existió.
- La primera vez que recibes a alguien no hay raíz con qué comparar: un historial recortado o reescrito entero pasa.
- Una raíz guardada de cero eventos no sirve de referencia y se avisa.
- Sin una raíz guardada no se nota que quitaron los últimos eventos.
- El campo `nota` de un historial no va firmado: cualquiera pudo cambiarlo. Por eso ni la página ni la línea de comandos lo muestran.
- Quien lleva el historial puede mostrar uno distinto a cada persona. Solo se nota si comparan raíces.
- Cualquier actor de tu archivo puede firmar cualquier tipo de evento y usar lotes que creó otro.
- Quien roba una clave puede firmar con fecha antigua. Al cambiar de clave, pon `hasta` en la anterior y compara con tu raíz guardada.
- Un evento firmado se puede copiar en otro historial: la firma cubre el evento, no los anteriores.
- Los historiales tienen un máximo de 10,000 eventos y 5 MB. Con 10,000 eventos la línea de comandos tardó unos 15 segundos en una máquina de dos procesadores.
- La página se probó en Chromium, con pantallas de celular simuladas. No se probó en Firefox, Safari ni en un celular real.
- En un historial grande el árbol agrupa eventos en racimos; hay que abrirlos para llegar a una hoja.
- No es certificación legal ni de origen, y no cumple ninguna norma de trazabilidad. Ver [la comparación con EPCIS](docs/epcis.md).

## Licencia

MIT. Ver [LICENSE](LICENSE). La letra Bricolage Grotesque va con [SIL Open Font License 1.1](public/licencias/bricolage-grotesque-OFL.txt).
