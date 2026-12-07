// Tasas por 100 000 habitantes (R2) y su intervalo de confianza (R5).
// La población viene del INEC (revisión 2024), por cantón y año, al 30 de junio.

export const ANIO_INICIAL = 2017;
const POR = 100000;
const Z = 1.96;

/**
 * Agrupa la población por cantón, provincia y país.
 * @param {Array<Object>} filas filas de poblacion.csv: { c, y2017, …, y2025 }
 * @param {Object} meta meta.json (para saber la provincia de cada cantón)
 * @returns {{ canton: Map<string, number[]>, prov: Map<string, number[]>, pais: number[] }}
 */
export function crearPoblacion(filas, meta) {
  const anios = Object.keys(filas[0]).filter((k) => k.startsWith("y")).sort();
  const canton = new Map(filas.map((f) => [f.c, anios.map((a) => +f[a])]));
  const prov = new Map();
  const pais = anios.map(() => 0);
  for (const [c, valores] of canton) {
    const p = meta.cantones[c].prov;
    if (!prov.has(p)) prov.set(p, anios.map(() => 0));
    valores.forEach((v, i) => {
      prov.get(p)[i] += v;
      pais[i] += v;
    });
  }
  return { canton, prov, pais };
}

/**
 * Persona-años de un área en un periodo: cada mes aporta la población de su año / 12.
 * Así la tasa de cualquier periodo queda en "casos por 100 000 habitantes al año".
 * @param {number[]} poblacion población por año (2017 a 2025)
 * @param {[number, number] | null} rango meses elegidos (0 a 107) o null para todo el periodo
 */
export function personaAnios(poblacion, rango) {
  if (!poblacion) return 0;
  const [m0, m1] = rango ?? [0, poblacion.length * 12 - 1];
  let total = 0;
  for (let m = m0; m <= m1; m += 1) total += poblacion[Math.floor(m / 12)] / 12;
  return total;
}

/** Casos por 100 000 habitantes al año. */
export function tasa(n, pa) {
  return pa > 0 ? (n / pa) * POR : NaN;
}

/**
 * Intervalo de confianza del 95 % de una tasa, suponiendo que los casos siguen una
 * distribución de Poisson (aproximación de Byar, buena incluso con pocos casos).
 * @returns {[number, number]} límites inferior y superior, por 100 000 habitantes al año
 */
export function intervaloTasa(n, pa) {
  if (!(pa > 0)) return [NaN, NaN];
  const inf = n === 0 ? 0 : n * (1 - 1 / (9 * n) - Z / (3 * Math.sqrt(n))) ** 3;
  const m = n + 1;
  const sup = m * (1 - 1 / (9 * m) + Z / (3 * Math.sqrt(m))) ** 3;
  return [(inf / pa) * POR, (sup / pa) * POR];
}
