// Demo de escalado: carga de golpe para que el HPA pase de 1 a 4 réplicas en una sola
// decisión y se vea en Grafana en menos de dos minutos. No es un test de carga más.
import { THRESHOLDS_LAXOS } from './lib/config.js';
import { prepararDatos, usuarioMixto } from './lib/flujos.js';

const VUS_PICO = 150;
const VUS_RECUPERACION = 5;

export const options = {
  stages: [
    { duration: '10s', target: VUS_PICO },
    { duration: '70s', target: VUS_PICO },
    { duration: '10s', target: VUS_RECUPERACION },
    { duration: '15s', target: VUS_RECUPERACION },
  ],
  thresholds: THRESHOLDS_LAXOS,
};

export const setup = prepararDatos;
export default usuarioMixto;
