// Formatos en español (Ecuador), tema de color, animaciones y tooltip compartido.

const local = d3.formatLocale({ decimal: ",", thousands: ".", grouping: [3], currency: ["$", ""] });
export const entero = local.format(",d");
export const pct = (v, dec = 1) => `${local.format(`.${dec}f`)(v)} %`;
export const decimal = (v, dec = 1) => local.format(`.${dec}f`)(v);

// Umbrales de confiabilidad (R5)
export const MIN_ESTABLE = 20;   // por debajo: valor inestable, se marca con rayas
export const MIN_MOSTRAR = 5;    // por debajo: no se muestra el número (privacidad)

/* ---------- Tema ---------- */

// Los colores viven en css/estilo.css como variables; aquí se leen para usarlos en D3.
// Así el modo claro y el oscuro comparten el mismo código de dibujo.
const VARIABLES = {
  tinta: "--tinta", tinta2: "--tinta-2", tenue: "--tenue", superficie: "--tarjeta", linea: "--linea",
  acento: "--acento", seleccion: "--seleccion",
  serieH: "--serie-h", serieM: "--serie-m",
  mapa0: "--mapa-0", mapaM: "--mapa-m", mapa1: "--mapa-1", fuera: "--mapa-fuera", sinDato: "--mapa-sin-dato",
  rayas: "--rayas", anio0: "--anio-0", anioM: "--anio-m", anio1: "--anio-1",
};

export function paleta() {
  const css = getComputedStyle(document.documentElement);
  const p = {};
  for (const [clave, variable] of Object.entries(VARIABLES)) p[clave] = css.getPropertyValue(variable).trim();
  return p;
}

/* ---------- Animación ---------- */

const reducir = window.matchMedia("(prefers-reduced-motion: reduce)");
// Durante la reproducción o el arrastre las transiciones se acortan para no quedarse atrás.
export const animacion = { rapida: false };

/** Duración de una transición en ms, respetando "reducir movimiento" del sistema. */
export function dur(ms) {
  if (reducir.matches) return 0;
  return animacion.rapida ? Math.min(ms, 180) : ms;
}

export const SUAVE = d3.easeCubicInOut;

/**
 * Anima un número en un elemento de texto desde su valor anterior.
 * @param {d3.Selection} sel elemento HTML o SVG
 * @param {number} valor valor final
 * @param {(v:number) => string} formato cómo escribirlo
 */
export function contar(sel, valor, formato) {
  const nodo = sel.node();
  const desde = Number.isFinite(nodo.__valor) ? nodo.__valor : 0;
  nodo.__valor = valor;
  if (!Number.isFinite(valor)) {
    sel.interrupt().text(formato(valor));
    return;
  }
  sel.interrupt().transition().duration(dur(650)).ease(d3.easeCubicOut)
    .textTween(() => {
      const i = d3.interpolateNumber(desde, valor);
      return (t) => formato(i(t));
    });
}

/* ---------- Tooltip ---------- */

const tip = d3.select("#tooltip");

/**
 * Tooltip con jerarquía: el valor es lo más visible; el nombre y las notas, secundarios.
 * @param {Object} f { titulo, valor, unidad, lineas: string[], nota }
 */
export function ficha({ titulo, valor = "", unidad = "", lineas = [], nota = "" }) {
  return `<div class="tt-titulo">${titulo}</div>`
    + (valor !== "" ? `<div class="tt-valor">${valor}<span>${unidad}</span></div>` : "")
    + lineas.map((l) => `<div class="tt-linea">${l}</div>`).join("")
    + (nota ? `<div class="tt-nota">${nota}</div>` : "");
}

export function mostrarTooltip(evento, html) {
  tip.html(html).classed("visible", true);
  moverTooltip(evento);
}

export function moverTooltip(evento) {
  const nodo = tip.node();
  const ancho = nodo.offsetWidth;
  const alto = nodo.offsetHeight;
  let x = evento.clientX + 16;
  let y = evento.clientY + 14;
  if (x + ancho > window.innerWidth - 8) x = evento.clientX - ancho - 16;
  if (y + alto > window.innerHeight - 8) y = evento.clientY - alto - 14;
  tip.style("transform", `translate(${x}px, ${y}px)`);
}

export function ocultarTooltip() {
  tip.classed("visible", false);
}

/** Texto de un conteo respetando la supresión de celdas pequeñas. */
export function conteoSeguro(n) {
  return n > 0 && n < MIN_MOSTRAR ? `menos de ${MIN_MOSTRAR}` : entero(n);
}

/** Versión corta para tablas, ejes y etiquetas ("< 5"). */
export function conteoCorto(n) {
  return n > 0 && n < MIN_MOSTRAR ? `< ${MIN_MOSTRAR}` : entero(n);
}
