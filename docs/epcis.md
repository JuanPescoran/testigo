# Cómo se corresponde con EPCIS 2.0

Es una guía para quien ya usa EPCIS. Testigo **no cumple ni implementa la norma**: no importa ni exporta EPCIS.
Referencia: <https://ref.gs1.org/standards/epcis/>

| Evento de testigo | Lo más parecido en EPCIS 2.0 | Diferencia |
|---|---|---|
| COSECHA | ObjectEvent, `action` ADD | EPCIS identifica con URI de GS1; testigo usa un código de lote libre |
| ACOPIO | TransformationEvent (si junta lotes en uno nuevo) | EPCIS también podría verlo como AggregationEvent si los lotes se pueden volver a separar |
| TRANSFORMACION | TransformationEvent: `inputQuantityList` y `outputQuantityList` | El rendimiento máximo lo pone quien recibe, no el evento |
| DESPACHO | ObjectEvent, `action` OBSERVE, paso de envío | Testigo crea un lote «en camino» |
| RECEPCION | ObjectEvent, `action` OBSERVE, paso de recepción | La tolerancia la pone quien recibe |
| CORRECCION | Campo `errorDeclaration` de un evento | Testigo agrega un evento firmado aparte que apunta al original |

Las firmas, el árbol de Merkle y la raíz guardada son de testigo.
