// Estado compartido de la selección y filtrado cruzado (R4).
// Cada vista se filtra con todas las selecciones excepto la suya, así conserva el contexto
// de su propia dimensión y resalta lo seleccionado.

export const estado = {
  prov: null,        // código de provincia, por ejemplo "08"
  canton: null,      // código de cantón, por ejemplo "0801"
  rango: null,       // [mesInicial, mesFinal] como índices 0 a 107
  sexo: null,        // "H" o "M"
  edad: null,        // índice del grupo de edad (0 a 17)
  violentos: false,  // solo casos con causa violenta o criminal
  capa: "areas",     // forma del mapa: "areas" (coropletas) o "burbujas"; no filtra datos
  medida: "conteo",  // qué colorea el mapa de áreas: "conteo" o "tasa" por 100 000; no filtra datos
};

const oyentes = [];

export function suscribir(funcion) {
  oyentes.push(funcion);
}

export function actualizar(cambios) {
  Object.assign(estado, cambios);
  oyentes.forEach((f) => f(estado));
}

export function limpiarSeleccion() {
  actualizar({ prov: null, canton: null, rango: null, sexo: null, edad: null });
}

/**
 * Devuelve los casos que cumplen la selección actual.
 * @param {Array} casos todos los casos
 * @param {Object} opciones { sin: ["lugar" | "tiempo" | "perfil"] } dimensiones que no se filtran
 */
export function filtrar(casos, { sin = [] } = {}) {
  const usarLugar = !sin.includes("lugar");
  const usarTiempo = !sin.includes("tiempo");
  const usarPerfil = !sin.includes("perfil");
  const { prov, canton, rango, sexo, edad, violentos } = estado;
  return casos.filter((d) =>
    (!violentos || d.v === 1) &&
    (!usarLugar || ((!prov || d.p === prov) && (!canton || d.c === canton))) &&
    (!usarTiempo || !rango || (d.m >= rango[0] && d.m <= rango[1])) &&
    (!usarPerfil || ((!sexo || d.s === sexo) && (edad === null || d.e === edad)))
  );
}
