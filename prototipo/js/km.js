// Estimador de Kaplan y Meier para el tiempo hasta la localización (V4, R5).
// Evento: la persona fue localizada (viva o fallecida).
// Censura: el caso sigue abierto; cuenta solo hasta la fecha de publicación de los datos.

/**
 * @param {Array<{d:number, ev:number}>} casos días y evento de cada caso
 * @param {number} horizonte último día que interesa
 * @returns {Array<{t:number, loc:number, inf:number, sup:number}>} % acumulado de localizados
 *          en cada día con eventos, con intervalo de confianza del 95 % (Greenwood)
 */
export function curvaLocalizacion(casos, horizonte = 365) {
  const validos = casos.filter((c) => Number.isFinite(c.d)).sort((a, b) => a.d - b.d);
  let enRiesgo = validos.length;
  let sigue = 1;            // probabilidad de seguir sin localizar
  let sumaGreenwood = 0;
  const pasos = [{ t: 0, loc: 0, inf: 0, sup: 0 }];

  let i = 0;
  while (i < validos.length && enRiesgo > 0) {
    const t = validos[i].d;
    if (t > horizonte) break;
    let eventos = 0;
    let censurados = 0;
    while (i < validos.length && validos[i].d === t) {
      if (validos[i].ev === 1) eventos += 1; else censurados += 1;
      i += 1;
    }
    if (eventos > 0) {
      sigue *= 1 - eventos / enRiesgo;
      if (enRiesgo > eventos) sumaGreenwood += eventos / (enRiesgo * (enRiesgo - eventos));
      const ee = sigue * Math.sqrt(sumaGreenwood);
      const loc = 1 - sigue;
      pasos.push({
        t,
        loc: loc * 100,
        inf: Math.max(0, loc - 1.96 * ee) * 100,
        sup: Math.min(1, loc + 1.96 * ee) * 100,
      });
    }
    enRiesgo -= eventos + censurados;
  }
  return pasos;
}

/**
 * Tabla al estilo KMunicate para días clave. Las tres filas suman el total de casos:
 * - localizados: localizados hasta ese día (incluido)
 * - censurados: casos abiertos cuyo seguimiento terminó hasta ese día
 * - enRiesgo: casos que siguen en seguimiento después de ese día
 */
export function tablaRiesgo(casos, dias = [0, 7, 30, 90, 365]) {
  const validos = casos.filter((c) => Number.isFinite(c.d));
  return dias.map((dia) => {
    let localizados = 0;
    let censurados = 0;
    for (const c of validos) {
      if (c.d <= dia) {
        if (c.ev === 1) localizados += 1; else censurados += 1;
      }
    }
    return { dia, enRiesgo: validos.length - localizados - censurados, localizados, censurados };
  });
}
