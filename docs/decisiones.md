# Decisiones

| Qué | Por qué | Qué se descartó |
|---|---|---|
| Sin blockchain | Quien recibe ya decide en quién confía (su archivo de actores) y puede guardar la raíz. No hace falta que terceros se pongan de acuerdo sobre un registro | Cadena de bloques: pide red, nodos o comisiones y no evita que un firmante anote un peso falso |
| `@noble/ed25519` y `@noble/hashes` | Ed25519 y SHA-256 iguales en navegador y Node, sin código nativo, licencia MIT | WebCrypto: es asíncrono y Ed25519 no está en todos los navegadores que usa un acopio |
| Verificación estricta (`zip215: false`) y sin claves de orden pequeño | Regla de RFC 8032; una clave débil aceptaría firmas ajenas | El modo por defecto de la librería |
| Lector de JSON propio | `JSON.parse` acepta claves repetidas (gana la última) y lee `1.0` como entero | Validar después de `JSON.parse`: el dato ya se perdió |
| Identificadores en ASCII | Dos lotes que se ven iguales con letras de otro alfabeto permitirían gastar dos veces | Unicode libre con normalización |
| Las reglas y el rendimiento van en el archivo de actores | Los pone quien recibe; nunca el historial | Que el evento declare su rendimiento |
| Los productos se comparan normalizados y solo valen los de la lista de quien recibe | Con "Pergamino" se saltaba una regla sin que se viera | Exigir el nombre letra por letra |
| El producto se declara al cosechar y al transformar | Sin producto no se sabe qué rendimiento aplicar | Deducirlo del código de lote |
| El archivo de orden manda en el árbol | La raíz depende del orden | Ordenar por fecha: permitiría reacomodar sin que se note |
| La raíz guardada puede llevar las hojas | Con solo la raíz se sabe que algo cambió; con las hojas, cuál evento | Guardar el historial entero |
| Una recepción declara todo lo despachado | Si no, la merma se esconde dejando saldo en camino | Recepciones parciales |
| Lo que sube o libera producto en una corrección sale como REVISAR | Es la forma de fabricar saldo después | Aceptar toda corrección firmada |
| Se guarda el excedente de peso entre recepciones; la merma lo reduce en la misma proporción | Varios tramos dentro de la tolerancia suman peso de la nada, y secar 100 kg no convierte 100 g de más en cereza en 100 g de más en pergamino | Mirar cada recepción sola; que la merma borre primero el excedente |
| No se sigue al revisor en que +0.4 %, merma y +0.3 % deba salir ACEPTAR | La ganancia en proporción es 0.7 %, sobre una tolerancia de 0.5 %. Que lo recibido pese menos que lo cosechado no lo explica: la merma ya quedó declarada | Comparar solo contra el peso de la cosecha |
| La CLI corre TypeScript directo en Node 22.18 | Una pieza menos | `tsx` o un paso de compilación |
| Vite, React, Vitest, fast-check, TypeScript | Estructura común del proyecto; React solo en la pantalla | — |
| La página revisa en un Web Worker, con avance y cancelar | 10,000 firmas tardan varios segundos y la pantalla se congelaría | Revisar en el hilo de la pantalla |
| El núcleo acepta `avance(hechos, total)` | Para mostrar cuánto falta sin que el núcleo sepa de la pantalla | Una barra que no mide nada |
| La raíz se dibuja arriba, como un ojo que se abre si todo pasa | El veredicto se ve sin leer (propuesta de Claude) | Raíz abajo, como un árbol real |
| Las hojas se calculan en un lienzo | Relieve y brillo sin imágenes ni dependencias (propuesta de Claude) | SVG con degradado; Blender |
| `@fontsource-variable/bricolage-grotesque` | La letra va dentro del repositorio, licencia OFL | Letra desde internet |
| Política de contenido solo en la compilación | El servidor de desarrollo necesita scripts en línea | Permitir `unsafe-inline` |
| El recorrido del navegador es un script de Python fuera de CI | Evita sumar un navegador a las dependencias y a CI | `@playwright/test` |
| En pantalla y en los mensajes, pesos en kg desde 1 kg, con coma de miles y punto decimal; el archivo sigue en gramos | Así se escribe en el Perú; los gramos enteros evitan decimales en lo que se firma | Cambiar el formato a kg |
| Los mensajes nombran el dato en palabras («el peso»), no el campo (`gramos`) | Los lee quien recibe, no quien programa | Citar el campo |
| Cada severidad lleva signo y palabra además del color | Se tiene que leer en gris y sin distinguir rojo de verde | Solo color |

## Formatos

- Historial: `{"formato": "testigo/1", "nota"?, "eventos": [...]}`.
- Se firma el texto canónico del evento sin `firma`: claves ordenadas, sin espacios, UTF-8.
- La hoja del árbol es el texto canónico del evento con su firma.
- Archivo de actores y reglas: ver `ejemplos/actores.json`.

## Por qué se cerró

La regla se escribió antes de medir: acertar 1.5 veces lo que ya se puede hacer gratis, o fallar un tercio menos, y que no exista ya. Se midió contra una hoja de cálculo con sumas por lote: de 600 errores de anotación plantados, Testigo atrapó 516 y la hoja 515. Además, ya hay herramientas abiertas y gratis para esto, como INATrace.

Seis tipos de error, 100 de cada uno: un dígito mal, un cero de más, un día mal, un evento que falta, uno repetido y un lote confundido. Lo que Testigo sí agrega, notar una historia reescrita después de verla, no figura como motivo propio en los rechazos publicados del café peruano. Una sola corrida.
