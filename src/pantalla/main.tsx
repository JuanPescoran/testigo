import { createRoot } from 'react-dom/client';
import actores from '../../ejemplos/actores.json?raw';
import historial from '../../ejemplos/rendimiento.json?raw';
import { verificar } from '../nucleo/indice.ts';

const informe = verificar({ historial, actores, ahora: new Date().toISOString() });

createRoot(document.getElementById('raiz')!).render(<pre>{JSON.stringify(informe.hallazgos, null, 2) + `\n${informe.resultado}`}</pre>);
