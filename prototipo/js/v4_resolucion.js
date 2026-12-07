// V4: curva de resolución por año de desaparición con Kaplan y Meier (R5).
// Sigue las recomendaciones de KMunicate: intervalo de confianza y tabla de casos en riesgo.
import { estado, filtrar } from "./estado.js";
import { curvaLocalizacion, tablaRiesgo } from "./km.js";
import {
  MIN_ESTABLE, conteoCorto, entero, pct, paleta, dur, SUAVE, animacion,
  mostrarTooltip, moverTooltip, ocultarTooltip,
} from "./utiles.js";

const ANCHO = 420;
const ALTO = 250;
const M = { arriba: 12, derecha: 52, abajo: 30, izquierda: 40 };
const HORIZONTE = 365;
const DIAS_TABLA = [0, 7, 30, 90, 365];
const MIN_IC_ESTRECHO = 100;   // por debajo, el intervalo de confianza es ancho

/**
 * Lleva la curva escalonada a un valor por día (0 a HORIZONTE). Así todas las curvas
 * tienen los mismos puntos y D3 puede animar el cambio de una forma a otra.
 */
function remuestrear(pasos) {
  const salida = new Array(HORIZONTE + 1);
  let j = 0;
  for (let t = 0; t <= HORIZONTE; t += 1) {
    while (j + 1 < pasos.length && pasos[j + 1].t <= t) j += 1;
    const { loc, inf, sup } = pasos[j];
    salida[t] = { t, loc, inf, sup };
  }
  return salida;
}

export function crearResolucion(contenedor) {
  const raiz = d3.select(contenedor);
  const svg = raiz.append("svg")
    .attr("viewBox", `0 0 ${ANCHO} ${ALTO}`)
    .attr("role", "img").attr("aria-label", "Curvas de resolución por año de desaparición");
  const nota = raiz.append("p").attr("class", "ayuda").style("margin", "4px 0 0");
  const tabla = raiz.append("table").attr("class", "tabla-riesgo");

  // Escala logarítmica sobre día + 1, para ver bien los primeros días
  const x = d3.scaleLog().domain([1, HORIZONTE + 1]).range([M.izquierda, ANCHO - M.derecha]);
  const y = d3.scaleLinear().domain([0, 100]).range([ALTO - M.abajo, M.arriba]);

  svg.append("g").attr("class", "eje rejilla").attr("transform", `translate(${M.izquierda},0)`)
    .call(d3.axisLeft(y).ticks(5).tickFormat((v) => `${v} %`).tickSize(-(ANCHO - M.izquierda - M.derecha)));
  svg.append("g").attr("class", "eje").attr("transform", `translate(0,${ALTO - M.abajo})`)
    .call(d3.axisBottom(x).tickValues([0, 1, 3, 7, 30, 90, 365].map((d) => d + 1)).tickFormat((v) => v - 1));
  svg.append("text").attr("class", "anotacion").attr("x", ANCHO - M.derecha).attr("y", ALTO - 2)
    .attr("text-anchor", "end").text("días desde la desaparición");

  const capaBanda = svg.append("g");
  const capaCurvas = svg.append("g");
  const guia = svg.append("line").attr("class", "guia").attr("y1", M.arriba).attr("y2", ALTO - M.abajo)
    .style("opacity", 0);
  const capaPuntos = svg.append("g").style("opacity", 0);
  const capaLeyenda = svg.append("g");
  const zona = svg.append("rect").attr("fill", "transparent").style("cursor", "crosshair")
    .attr("x", M.izquierda).attr("y", M.arriba)
    .attr("width", ANCHO - M.izquierda - M.derecha).attr("height", ALTO - M.arriba - M.abajo);

  const linea = d3.line().x((p) => x(p.t + 1)).y((p) => y(p.loc)).curve(d3.curveStepAfter);
  const banda = d3.area().x((p) => x(p.t + 1)).y0((p) => y(p.inf)).y1((p) => y(p.sup)).curve(d3.curveStepAfter);

  let curvas = [];
  let porAnio = new Map();
  let colorAnio = () => "";
  let ultimo = null;
  let resaltado = null;  // año más cercano al cursor
  let fijado = null;     // año fijado con un clic
  let focoTabla = null;

  const foco = () => {
    const validos = curvas.map((c) => c.anio);
    if (validos.includes(resaltado)) return resaltado;
    if (validos.includes(fijado)) return fijado;
    return ultimo;
  };

  /** Actualiza solo el énfasis visual (sin recalcular Kaplan y Meier). */
  function pintarFoco() {
    const f = foco();
    const hayFoco = resaltado !== null || fijado !== null;
    const curvaFoco = curvas.find((c) => c.anio === f);

    capaBanda.selectAll("path").data(curvaFoco ? [curvaFoco] : [])
      .join((e) => e.append("path").attr("class", "banda-ic").attr("opacity", 0))
      .attr("fill", (c) => colorAnio(c.anio))
      .transition("foco").duration(dur(350)).ease(SUAVE)
      .attr("opacity", 0.2)
      .attr("d", (c) => banda(c.pasos));

    capaCurvas.selectAll("path.curva")
      .transition("foco").duration(dur(250))
      .attr("stroke-width", (c) => (c.anio === f ? 2.6 : 1.4))
      .attr("opacity", (c) => (hayFoco && c.anio !== f ? 0.25 : 1));
    capaCurvas.selectAll("path.curva").filter((c) => c.anio === f).raise();

    capaLeyenda.selectAll("g.leyenda-anio")
      .classed("foco", (c) => c.anio === f)
      .classed("fijado", (c) => c.anio === fijado)
      .transition("foco").duration(dur(250))
      .attr("opacity", (c) => (hayFoco && c.anio !== f ? 0.45 : 1));

    // Nota y tabla de casos en riesgo del año en foco (KMunicate)
    const textoNota = [];
    if (curvaFoco) {
      textoNota.push(`Año ${f}: ${entero(curvaFoco.n)} casos, ${pct(curvaFoco.final)} localizados al día 365.`);
      if (curvaFoco.n < MIN_IC_ESTRECHO) textoNota.push("Pocos casos: el intervalo de confianza es ancho.");
      if (fijado === f) textoNota.push("Año fijado (clic de nuevo para soltarlo).");
    } else if (estado.violentos) {
      // El motivo solo se registra cuando la persona aparece: no hay casos abiertos con causa violenta,
      // así que la curva llegaría siempre al 100 % y daría una idea falsa (sesgo de selección).
      textoNota.push("Con «Solo causa violenta» no se dibuja la curva: el motivo solo se registra cuando "
        + "la persona aparece, así que todos estos casos están resueltos y la curva llegaría al 100 %.");
    } else {
      textoNota.push("No hay suficientes casos para estimar la curva.");
    }
    const omitidos = estado.violentos ? []
      : [...porAnio.keys()].sort().filter((a) => porAnio.get(a).length < MIN_ESTABLE);
    if (omitidos.length) textoNota.push(`Se omiten años con menos de ${MIN_ESTABLE} casos (${omitidos.join(", ")}).`);
    nota.text(textoNota.join(" "));

    const filas = curvaFoco ? tablaRiesgo(porAnio.get(f), DIAS_TABLA) : [];
    const cuerpo = [
      [`Día (año ${f ?? "–"})`, ...DIAS_TABLA.map(String)],
      ["Siguen en seguimiento", ...filas.map((r) => conteoCorto(r.enRiesgo))],
      ["Localizados (acumulado)", ...filas.map((r) => conteoCorto(r.localizados))],
      ["Abiertos sin más seguimiento", ...filas.map((r) => conteoCorto(r.censurados))],
    ];
    tabla.selectAll("tr").data(curvaFoco ? cuerpo : []).join("tr")
      .selectAll("td").data((fila) => fila).join("td").text((v) => v);
    if (f !== focoTabla && !animacion.rapida) {
      // Destello breve para señalar que la tabla cambió de año
      tabla.classed("cambio", false);
      void tabla.node().offsetWidth;
      tabla.classed("cambio", true);
    }
    focoTabla = f;
  }

  /* ---------- Cursor: lee todos los años en el día señalado ---------- */
  zona.on("pointermove", (ev) => {
    if (!curvas.length) return;
    const [px, py] = d3.pointer(ev);
    const dia = Math.max(0, Math.min(HORIZONTE, Math.round(x.invert(px) - 1)));
    // El año en foco es la curva más cercana al cursor en vertical
    const cercano = d3.least(curvas, (c) => Math.abs(y(c.pasos[dia].loc) - py));
    if (cercano.anio !== resaltado) {
      resaltado = cercano.anio;
      pintarFoco();
    }
    guia.attr("x1", x(dia + 1)).attr("x2", x(dia + 1)).style("opacity", 1);
    capaPuntos.style("opacity", 1).selectAll("circle").data(curvas, (c) => c.anio)
      .join((e) => e.append("circle").attr("class", "punto-anio"))
      .attr("cx", x(dia + 1))
      .attr("cy", (c) => y(c.pasos[dia].loc))
      .attr("r", (c) => (c.anio === resaltado ? 5 : 3))
      .attr("fill", (c) => colorAnio(c.anio))
      .attr("opacity", (c) => (c.anio === resaltado ? 1 : 0.55));

    const filas = [...curvas].sort((a, b) => b.pasos[dia].loc - a.pasos[dia].loc).map((c) =>
      `<div class="tt-fila${c.anio === resaltado ? " foco" : ""}"><i style="background:${colorAnio(c.anio)}"></i>`
      + `${c.anio}<b>${pct(c.pasos[dia].loc)}</b></div>`);
    mostrarTooltip(ev, `<div class="tt-titulo">Localizados al día ${dia}</div>${filas.join("")}`
      + `<div class="tt-linea" style="margin-top:4px">Clic para ${fijado === resaltado ? "soltar" : "fijar"} ${resaltado}</div>`);
    moverTooltip(ev);
  }).on("pointerleave", () => {
    resaltado = null;
    guia.style("opacity", 0);
    capaPuntos.style("opacity", 0);
    ocultarTooltip();
    pintarFoco();
  }).on("click", () => {
    if (resaltado === null) return;
    fijado = fijado === resaltado ? null : resaltado;
    pintarFoco();
  });

  function render(casos) {
    const p = paleta();
    colorAnio = d3.scaleSequential(d3.piecewise(d3.interpolateLab, [p.anio0, p.anioM, p.anio1])).domain([2017, 2025]);
    // Ver la nota de pintarFoco: con solo causa violenta la curva no tiene sentido
    const datos = estado.violentos ? [] : filtrar(casos);
    porAnio = d3.group(datos, (d) => 2017 + Math.floor(d.m / 12));
    const validos = [...porAnio.keys()].sort().filter((a) => porAnio.get(a).length >= MIN_ESTABLE);

    curvas = validos.map((anio) => {
      const pasos = remuestrear(curvaLocalizacion(porAnio.get(anio), HORIZONTE));
      return { anio, pasos, n: porAnio.get(anio).length, final: pasos[HORIZONTE].loc };
    });
    ultimo = validos.length ? validos[validos.length - 1] : null;
    if (!validos.includes(fijado)) fijado = null;

    const t = svg.transition("datos").duration(dur(650)).ease(SUAVE);
    capaCurvas.selectAll("path.curva").data(curvas, (c) => c.anio)
      .join(
        (e) => e.append("path").attr("class", "curva").attr("fill", "none")
          .attr("d", (c) => linea(c.pasos))
          .attr("stroke", (c) => colorAnio(c.anio))
          .each(function () {
            // Trazado animado al aparecer
            if (animacion.rapida || !dur(1)) return;
            const largo = this.getTotalLength();
            d3.select(this).attr("stroke-dasharray", `${largo} ${largo}`).attr("stroke-dashoffset", largo)
              .transition("trazo").duration(dur(1100)).ease(d3.easeCubicOut)
              .delay((c) => (c.anio - 2017) * 70)
              .attr("stroke-dashoffset", 0)
              .on("end", function () { d3.select(this).attr("stroke-dasharray", null); });
          }),
        (u) => u,
        // Las curvas que salen dejan de ser "curva" para que el énfasis no las toque
        (x0) => x0.attr("class", "curva-saliendo").transition(t).attr("opacity", 0).remove(),
      )
      .attr("stroke", (c) => colorAnio(c.anio))
      .transition(t)
      .attr("d", (c) => linea(c.pasos));

    // Leyenda: muestra de línea + año en tinta neutra; clic para fijar
    const leyenda = capaLeyenda.selectAll("g.leyenda-anio").data(curvas, (c) => c.anio)
      .join((e) => {
        const g = e.append("g").attr("class", "leyenda-anio").attr("opacity", 0);
        g.append("rect").attr("x", -2).attr("y", -7).attr("width", M.derecha - 4).attr("height", 13)
          .attr("fill", "transparent");
        g.append("line").attr("x1", 0).attr("x2", 12).attr("stroke-width", 2.4).attr("stroke-linecap", "round");
        g.append("text").attr("x", 16).attr("dy", "0.35em");
        return g;
      });
    leyenda.attr("transform", (_, i) => `translate(${ANCHO - M.derecha + 6}, ${M.arriba + 6 + i * 14})`)
      .on("pointerenter", (ev, c) => { resaltado = c.anio; pintarFoco(); })
      .on("pointerleave", () => { resaltado = null; pintarFoco(); })
      .on("click", (ev, c) => { fijado = fijado === c.anio ? null : c.anio; pintarFoco(); });
    leyenda.select("line").attr("stroke", (c) => colorAnio(c.anio));
    leyenda.select("text").text((c) => c.anio);

    pintarFoco();
  }

  return { render };
}
