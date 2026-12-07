// Punto de entrada: carga los datos, crea las cuatro vistas y las conecta con el estado compartido.
import { estado, actualizar, limpiarSeleccion, suscribir, filtrar } from "./estado.js";
import { entero, pct, decimal, contar, MIN_ESTABLE, MIN_MOSTRAR } from "./utiles.js";
import { crearPoblacion, personaAnios, tasa } from "./tasas.js";
import { crearMapa } from "./v1_mapa.js";
import { crearTiempo } from "./v2_tiempo.js";
import { crearPiramide } from "./v3_piramide.js";
import { crearResolucion } from "./v4_resolucion.js";

// Los códigos se leen como texto para conservar el cero inicial ("09", "0901")
const leerCaso = (r) => ({
  m: +r.m,
  p: r.p,
  c: r.c,
  s: r.s,
  e: r.e === "" ? null : +r.e,
  v: +r.v,
  st: r.st,
  d: r.d === "" ? NaN : +r.d,
  ev: +r.ev,
});

let casos;
let geo;
let meta;
let filasPoblacion;
try {
  [casos, geo, meta, filasPoblacion] = await Promise.all([
    d3.csv("data/casos.csv", leerCaso),
    d3.json("data/cantones.geojson"),
    d3.json("data/meta.json"),
    d3.csv("data/poblacion.csv"),
  ]);
} catch (error) {
  d3.select("#cargando p").html("No se pudieron cargar los datos.<br>"
    + "Abre el prototipo con un servidor local: <code>python -m http.server 8765</code>");
  d3.select("#cargando .pulso").remove();
  throw error;
}

const poblacion = crearPoblacion(filasPoblacion, meta);
const v1 = crearMapa("#v1", { casos, geo, meta, poblacion });
const v2 = crearTiempo("#v2", { casos, meta });
const v3 = crearPiramide("#v3", { casos, meta });
const v4 = crearResolucion("#v4");

/* ---------- Indicadores ---------- */
const corto = (n) => (n > 0 && n < MIN_MOSTRAR ? `< ${MIN_MOSTRAR}` : entero(Math.round(n)));
const porcentaje = (v) => (Number.isFinite(v) ? pct(v) : "—");

function indicadores() {
  const datos = filtrar(casos);
  const n = datos.length;
  const estable = n >= MIN_ESTABLE;
  let abiertos = 0;
  let conDias = 0;
  let rapidos = 0;
  let violentos = 0;
  let localizados = 0;
  for (const d of datos) {
    if (d.st === "D") abiertos += 1;
    if (d.v === 1) violentos += 1;
    if (d.ev === 1) localizados += 1;
    if (Number.isFinite(d.d)) {
      conDias += 1;
      if (d.ev === 1 && d.d <= 30) rapidos += 1;
    }
  }
  const hayFiltro = estado.prov || estado.rango || estado.edad !== null || estado.violentos;
  const pequeno = (v) => v > 0 && v < MIN_MOSTRAR;

  contar(d3.select("#kpi-casos"), n, (v) => (pequeno(n) ? corto(n) : entero(Math.round(v))));
  // Tasa anual del lugar y periodo elegidos (R2). No hay población por edad y sexo de cada cantón,
  // así que con un filtro de perfil no se calcula.
  const pobLugar = estado.canton ? poblacion.canton.get(estado.canton)
    : estado.prov ? poblacion.prov.get(estado.prov) : poblacion.pais;
  const textoTasa = estado.sexo === null && n >= MIN_MOSTRAR
    ? `${decimal(tasa(n, personaAnios(pobLugar, estado.rango)))} por 100 000 hab. al año` : "";
  const base = hayFiltro ? `${pct((n / casos.length) * 100)} del total nacional` : "Todo el país, 2017 a 2025";
  d3.select("#kpi-casos-nota").text(textoTasa ? `${base} · ${textoTasa}` : base);

  // El motivo solo se registra cuando la persona aparece: ningún caso abierto puede tener causa violenta.
  // Por eso, con "Solo causa violenta", este indicador no aplica, y el % violento se calcula sobre los localizados.
  if (estado.violentos) {
    contar(d3.select("#kpi-abiertos"), NaN, () => "No aplica");
    d3.select("#kpi-abiertos-nota").text("El motivo solo se conoce cuando la persona aparece");
  } else {
    contar(d3.select("#kpi-abiertos"), abiertos, (v) => (pequeno(abiertos) ? corto(abiertos) : entero(Math.round(v))));
    d3.select("#kpi-abiertos-nota").text(estable ? `${pct((abiertos / n) * 100)} de la selección` : "Muy pocos casos para un porcentaje");
  }

  contar(d3.select("#kpi-rapidos"), estable && conDias ? (rapidos / conDias) * 100 : NaN, porcentaje);
  d3.select("#kpi-rapidos-nota").text(estable ? `${corto(rapidos)} casos` : "Muy pocos casos para un porcentaje");

  const estableLoc = localizados >= MIN_ESTABLE;
  contar(d3.select("#kpi-violentos"), estableLoc ? (violentos / localizados) * 100 : NaN, porcentaje);
  d3.select("#kpi-violentos-nota").text(estableLoc
    ? `${corto(violentos)} de ${corto(localizados)} casos localizados`
    : "Muy pocos casos para un porcentaje");
}

/* ---------- Filtros activos como chips ---------- */
function chips() {
  const lista = [];
  if (estado.prov) lista.push({ id: "prov", texto: `Provincia: ${meta.provincias[estado.prov]}`, quitar: { prov: null, canton: null } });
  if (estado.canton) lista.push({ id: "canton", texto: `Cantón: ${meta.cantones[estado.canton].nombre}`, quitar: { canton: null } });
  if (estado.rango) {
    lista.push({ id: "rango", texto: `${meta.meses[estado.rango[0]]} – ${meta.meses[estado.rango[1]]}`, quitar: { rango: null } });
  }
  if (estado.sexo !== null && estado.edad !== null) {
    lista.push({
      id: "perfil",
      texto: `${estado.sexo === "H" ? "Hombres" : "Mujeres"} de ${meta.grupos_edad[estado.edad]} años`,
      quitar: { sexo: null, edad: null },
    });
  }
  if (estado.violentos) lista.push({ id: "violentos", texto: "Solo causa violenta", quitar: { violentos: false } });
  if (!lista.length) lista.push({ id: "vacio", texto: "Sin filtros: todo el país, 2017 a 2025", vacio: true });

  d3.select("#chips").selectAll(".chip").data(lista, (d) => d.id)
    .join((e) => {
      const chip = e.append("span").attr("class", "chip");
      chip.append("span").attr("class", "chip-texto");
      chip.append("button").attr("type", "button").text("×");
      return chip;
    })
    .classed("vacio", (d) => Boolean(d.vacio))
    .call((chip) => chip.select(".chip-texto").text((d) => d.texto))
    .call((chip) => chip.select("button")
      .style("display", (d) => (d.vacio ? "none" : null))
      .attr("aria-label", (d) => `Quitar filtro ${d.texto}`)
      .on("click", (ev, d) => {
        if ("rango" in d.quitar) v2.detener();
        actualizar(d.quitar);
      }));
}

/* ---------- Resumen para lectores de pantalla ---------- */
function resumen() {
  const partes = [];
  if (estado.canton) partes.push(`${meta.cantones[estado.canton].nombre} (${meta.provincias[estado.prov]})`);
  else if (estado.prov) partes.push(meta.provincias[estado.prov]);
  else partes.push("todo el país");
  partes.push(estado.rango ? `de ${meta.meses[estado.rango[0]]} a ${meta.meses[estado.rango[1]]}` : "de 2017 a 2025");
  if (estado.sexo !== null && estado.edad !== null) {
    partes.push(`${estado.sexo === "H" ? "hombres" : "mujeres"} de ${meta.grupos_edad[estado.edad]} años`);
  }
  if (estado.violentos) partes.push("solo causa violenta o criminal");
  d3.select("#resumen").text(`Selección: ${partes.join(", ")}. ${entero(filtrar(casos).length)} casos.`);
}

/* ---------- Dirección (para compartir una selección) ---------- */
// La selección se guarda en la dirección (#prov=08&violentos=1) para poder compartir
// o repetir un recorrido de evaluación exactamente igual.
function leerDireccion() {
  const p = new URLSearchParams(window.location.hash.slice(1));
  const inicial = {};
  if (meta.provincias[p.get("prov")]) inicial.prov = p.get("prov");
  if (meta.cantones[p.get("canton")]) {
    inicial.canton = p.get("canton");
    inicial.prov = meta.cantones[inicial.canton].prov;
  }
  // Solo se aceptan valores válidos; una dirección mal escrita se ignora en lugar de romper las vistas
  const entero = (clave, max) => {
    const v = Number(p.get(clave));
    return p.has(clave) && Number.isInteger(v) && v >= 0 && v <= max ? v : null;
  };
  const desde = entero("desde", meta.meses.length - 1);
  const hasta = entero("hasta", meta.meses.length - 1);
  if (desde !== null && hasta !== null && desde < hasta) inicial.rango = [desde, hasta];
  const edad = entero("edad", meta.grupos_edad.length - 1);
  if (["H", "M"].includes(p.get("sexo")) && edad !== null) {
    inicial.sexo = p.get("sexo");
    inicial.edad = edad;
  }
  if (p.get("violentos") === "1") inicial.violentos = true;
  if (p.get("capa") === "burbujas") inicial.capa = "burbujas";
  if (p.get("medida") === "tasa") inicial.medida = "tasa";
  return inicial;
}

function escribirDireccion() {
  const p = new URLSearchParams();
  if (estado.prov) p.set("prov", estado.prov);
  if (estado.canton) p.set("canton", estado.canton);
  if (estado.rango) { p.set("desde", estado.rango[0]); p.set("hasta", estado.rango[1]); }
  if (estado.sexo !== null && estado.edad !== null) { p.set("sexo", estado.sexo); p.set("edad", estado.edad); }
  if (estado.violentos) p.set("violentos", "1");
  if (estado.capa === "burbujas") p.set("capa", "burbujas");
  if (estado.medida === "tasa") p.set("medida", "tasa");
  const texto = p.toString();
  window.history.replaceState(null, "", texto ? `#${texto}` : window.location.pathname);
}

/* ---------- Tema claro / oscuro ---------- */
function botonTema() {
  const oscuro = document.documentElement.dataset.theme !== "light";
  d3.select("#tema").attr("aria-label", oscuro ? "Cambiar a modo claro" : "Cambiar a modo oscuro");
}
d3.select("#tema").on("click", () => {
  const raiz = document.documentElement;
  const nuevo = raiz.dataset.theme === "light" ? "dark" : "light";
  raiz.dataset.theme = nuevo;
  try { localStorage.setItem("tema", nuevo); } catch (e) { /* sin almacenamiento */ }
  botonTema();
  actualizar({}); // vuelve a dibujar con la nueva paleta
});
botonTema();

/* ---------- Conexión ---------- */
suscribir(() => {
  d3.selectAll("[data-violentos]")
    .classed("activa", function () { return (this.dataset.violentos === "true") === estado.violentos; });
  d3.selectAll("[data-capa]")
    .classed("activa", function () { return this.dataset.capa === estado.capa; });
  // La medida solo cambia el mapa de áreas: las burbujas siempre muestran conteos con su tamaño
  const burbujas = estado.capa === "burbujas";
  d3.selectAll("[data-medida]")
    .property("disabled", burbujas)
    .attr("title", function () {
      if (burbujas) return "Los círculos muestran conteos con su tamaño; elige «Áreas» para ver tasas";
      return this.dataset.medida === "tasa" ? "Casos por 100 000 habitantes al año (población del INEC)" : null;
    })
    .classed("activa", function () { return this.dataset.medida === (burbujas ? "conteo" : estado.medida); });
  v1.render();
  v2.render();
  v3.render();
  v4.render(casos);
  indicadores();
  chips();
  resumen();
  escribirDireccion();
});

d3.selectAll("[data-violentos]").on("click", function () {
  actualizar({ violentos: this.dataset.violentos === "true" });
});
d3.selectAll("[data-capa]").on("click", function () {
  actualizar({ capa: this.dataset.capa });
});
d3.selectAll("[data-medida]").on("click", function () {
  actualizar({ medida: this.dataset.medida });
});
d3.select("#limpiar").on("click", () => {
  v2.detener();
  limpiarSeleccion();
});
/* Ayuda «Cómo leer» de cada vista: se abre con «?» y se cierra con ×, Esc o el mismo botón */
function abrirAyuda(boton, abrir) {
  boton.setAttribute("aria-expanded", String(abrir));
  const caja = document.getElementById(boton.getAttribute("aria-controls"));
  caja.hidden = !abrir;
  if (abrir) {
    // Debajo del botón, aunque el título ocupe dos líneas
    const panel = boton.closest(".panel").getBoundingClientRect();
    caja.style.top = `${boton.getBoundingClientRect().bottom - panel.top + 6}px`;
  }
}
d3.selectAll(".boton-ayuda").on("click", function () {
  const abrir = this.getAttribute("aria-expanded") !== "true";
  d3.selectAll(".boton-ayuda").each(function () { abrirAyuda(this, false); });
  abrirAyuda(this, abrir);
});
d3.selectAll(".cerrar-ayuda").on("click", function () {
  const caja = this.closest(".como-leer");
  abrirAyuda(document.querySelector(`[aria-controls="${caja.id}"]`), false);
});
window.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape") {
    v2.detener();
    d3.selectAll(".boton-ayuda").each(function () { abrirAyuda(this, false); });
  }
});

actualizar(leerDireccion());
d3.select("#cargando").classed("listo", true);
