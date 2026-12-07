// V2: casos por mes (R1) con periodo seleccionable (R4) y meses provisionales marcados (R5).
// El periodo se puede arrastrar (las demás vistas responden mientras se arrastra) o
// reproducir como animación con una ventana móvil de 12 meses.
import { estado, actualizar, filtrar } from "./estado.js";
import {
  conteoCorto, entero, pct, dur, SUAVE, animacion, ficha, mostrarTooltip, ocultarTooltip, MIN_ESTABLE,
} from "./utiles.js";

const ANCHO = 760;
const ALTO = 244;
// Arriba: dos filas de anotaciones y una franja libre para la etiqueta del máximo
const M = { arriba: 50, derecha: 14, abajo: 24, izquierda: 46 };
const N_MESES = 108;
const FILA_1 = 12; // fila superior de anotaciones
const FILA_2 = 27; // fila inferior de anotaciones
// Los últimos 6 meses se consideran provisionales: entre marzo y septiembre de 2026
// el total de 2025 subió en 81 casos por denuncias tardías.
const PROVISIONAL_DESDE = 102; // julio de 2025
const COVID = [38, 44];         // marzo a septiembre de 2020 (estado de excepción)
const CONFLICTO = 84;           // enero de 2024 (conflicto armado interno)
const NUEVAS_CATEGORIAS = 60;   // enero de 2022 (aparecen nuevas causas violentas)
const VENTANA = 12;             // meses de la ventana de reproducción
const PASO_MS = 220;            // tiempo entre pasos de la reproducción

export function crearTiempo(contenedor, { casos, meta }) {
  const svg = d3.select(contenedor).append("svg")
    .attr("viewBox", `0 0 ${ANCHO} ${ALTO}`)
    .attr("role", "img").attr("aria-label", "Casos por mes de desaparición");

  const x = d3.scaleLinear().domain([0, N_MESES - 1]).range([M.izquierda, ANCHO - M.derecha]);
  const y = d3.scaleLinear().range([ALTO - M.abajo, M.arriba]);
  const alto = ALTO - M.arriba - M.abajo;

  const defs = svg.append("defs");
  const grad = defs.append("linearGradient").attr("id", "grad-area")
    .attr("x1", 0).attr("x2", 0).attr("y1", 0).attr("y2", 1);
  grad.append("stop").attr("offset", "0%").style("stop-color", "var(--acento)").style("stop-opacity", 0.5);
  grad.append("stop").attr("offset", "100%").style("stop-color", "var(--acento)").style("stop-opacity", 0.02);
  const recorte = defs.append("clipPath").attr("id", "recorte-periodo").append("rect")
    .attr("y", 0).attr("height", ALTO).attr("x", x.range()[0]).attr("width", x.range()[1] - x.range()[0]);

  /* ---------- Fondo y anotaciones ---------- */
  const fondo = svg.append("g");
  fondo.append("rect").attr("class", "banda-covid")
    .attr("x", x(COVID[0])).attr("width", x(COVID[1]) - x(COVID[0])).attr("y", M.arriba).attr("height", alto);
  fondo.append("text").attr("class", "anotacion").attr("x", x(COVID[0]) + 3).attr("y", FILA_1).text("COVID-19");
  fondo.append("rect").attr("class", "banda-provisional")
    .attr("x", x(PROVISIONAL_DESDE - 0.5)).attr("width", x(N_MESES - 1) - x(PROVISIONAL_DESDE - 0.5))
    .attr("y", M.arriba).attr("height", alto);
  fondo.append("text").attr("class", "anotacion").attr("x", ANCHO - M.derecha)
    .attr("text-anchor", "end").attr("y", FILA_2).text("Provisional");
  fondo.append("line").attr("class", "marca-evento")
    .attr("x1", x(CONFLICTO)).attr("x2", x(CONFLICTO)).attr("y1", M.arriba).attr("y2", ALTO - M.abajo);
  fondo.append("text").attr("class", "anotacion").attr("x", x(CONFLICTO) + 3).attr("y", FILA_1)
    .text("Conflicto armado interno");
  const marcaClasificacion = fondo.append("g").attr("opacity", 0);
  marcaClasificacion.append("line").attr("class", "marca-clasificacion")
    .attr("x1", x(NUEVAS_CATEGORIAS)).attr("x2", x(NUEVAS_CATEGORIAS)).attr("y1", M.arriba).attr("y2", ALTO - M.abajo);
  marcaClasificacion.append("text").attr("class", "anotacion-ambar")
    .attr("x", x(NUEVAS_CATEGORIAS) + 3).attr("y", FILA_2).text("Nuevas categorías de causa");

  const ejeY = svg.append("g").attr("class", "eje rejilla").attr("transform", `translate(${M.izquierda},0)`);
  svg.append("g").attr("class", "eje").attr("transform", `translate(0,${ALTO - M.abajo})`)
    .call(d3.axisBottom(x).tickValues(d3.range(0, N_MESES, 12)).tickFormat((m) => 2017 + m / 12).tickSizeOuter(0));

  /* ---------- Serie ---------- */
  // Contexto: la serie completa, atenuada, visible solo cuando hay un periodo elegido.
  // Foco: la misma serie recortada al periodo elegido.
  const contexto = svg.append("g").attr("opacity", 0);
  const areaContexto = contexto.append("path").attr("class", "area-contexto");
  const lineaContexto = contexto.append("path").attr("class", "linea-contexto");
  const foco = svg.append("g").attr("clip-path", "url(#recorte-periodo)");
  const area = foco.append("path").attr("fill", "url(#grad-area)");
  const linea = foco.append("path").attr("class", "linea-casos");
  const lineaProvisional = svg.append("path").attr("class", "linea-provisional");

  // Etiqueta directa del máximo (la única etiqueta de valor en la serie)
  const maximo = svg.append("g").attr("pointer-events", "none");
  maximo.append("circle").attr("r", 3).attr("class", "punto-guia");
  const textoMaximo = maximo.append("text").attr("class", "anotacion").attr("dy", "0.35em");

  const guia = svg.append("line").attr("class", "guia")
    .attr("y1", M.arriba).attr("y2", ALTO - M.abajo).style("opacity", 0);
  const puntoGuia = svg.append("circle").attr("class", "punto-guia").attr("r", 4.5).style("opacity", 0);

  const generadorArea = d3.area().x((d) => x(d.m)).y0(y(0)).y1((d) => y(d.n)).curve(d3.curveMonotoneX);
  const generadorLinea = d3.line().x((d) => x(d.m)).y((d) => y(d.n)).curve(d3.curveMonotoneX);

  /* ---------- Periodo (brush) ---------- */
  const aRango = (sel) => {
    const [a, b] = sel.map(x.invert);
    const inicio = Math.max(0, Math.round(a));
    const fin = Math.min(N_MESES - 1, Math.max(inicio + 1, Math.round(b)));
    return [Math.min(inicio, fin - 1), fin];
  };
  const igual = (r1, r2) => (r1 && r2 ? r1[0] === r2[0] && r1[1] === r2[1] : r1 === r2);

  function ponerRecorte(px, animar) {
    const [a, b] = px ?? x.range();
    const r = animar ? recorte.transition().duration(dur(250)).ease(d3.easeLinear) : recorte.interrupt();
    r.attr("x", a).attr("width", Math.max(0, b - a));
    contexto.transition().duration(dur(300)).attr("opacity", px ? 1 : 0);
  }

  // Mientras se arrastra, las demás vistas se actualizan como máximo una vez por cuadro
  let arrastrando = false;
  let cuadro = null;
  let rangoPendiente = null;
  function programar(rango) {
    rangoPendiente = rango;
    if (cuadro) return;
    cuadro = requestAnimationFrame(() => {
      cuadro = null;
      const r = rangoPendiente;
      rangoPendiente = null;
      if (r && !igual(r, estado.rango)) actualizar({ rango: r });
    });
  }
  function cancelarProgramado() {
    if (cuadro) cancelAnimationFrame(cuadro);
    cuadro = null;
    rangoPendiente = null;
  }

  const brush = d3.brushX()
    .extent([[M.izquierda, M.arriba], [ANCHO - M.derecha, ALTO - M.abajo]])
    .on("start", (ev) => {
      if (!ev.sourceEvent) return; // movimiento programático
      detener();
      arrastrando = true;
      animacion.rapida = true;
    })
    .on("brush", (ev) => {
      if (!ev.sourceEvent || !ev.selection) return;
      ponerRecorte(ev.selection, false);
      programar(aRango(ev.selection));
    })
    .on("end", (ev) => {
      if (!ev.sourceEvent) return;
      arrastrando = false;
      animacion.rapida = false;
      cancelarProgramado();
      if (!ev.selection) {
        actualizar({ rango: null });
        return;
      }
      const rango = aRango(ev.selection);
      gBrush.transition().duration(dur(200)).call(brush.move, rango.map(x));
      ponerRecorte(rango.map(x), true);
      actualizar({ rango });
    });
  const gBrush = svg.append("g").attr("class", "brush").call(brush);

  /* ---------- Cursor de lectura ---------- */
  let porMes = new Array(N_MESES).fill(0);
  const signo = (v) => (v > 0 ? "+" : v < 0 ? "−" : "");
  // Eventos "pointer" para que el cursor de lectura también funcione en pantallas táctiles
  gBrush.on("pointermove.tip", (ev) => {
    const [px] = d3.pointer(ev);
    const m = Math.max(0, Math.min(N_MESES - 1, Math.round(x.invert(px))));
    guia.attr("x1", x(m)).attr("x2", x(m)).style("opacity", 1);
    puntoGuia.attr("cx", x(m)).attr("cy", y(porMes[m])).style("opacity", 1);
    const lineas = [];
    if (m >= 12) {
      const antes = porMes[m - 12];
      const cambio = antes >= MIN_ESTABLE ? ` (${signo(porMes[m] - antes)}${pct(Math.abs((porMes[m] - antes) / antes) * 100, 0)})` : "";
      lineas.push(`${meta.meses[m - 12]}: ${conteoCorto(antes)}${cambio}`);
    }
    if (estado.rango && m >= estado.rango[0] && m <= estado.rango[1]) lineas.push("Dentro del periodo elegido");
    mostrarTooltip(ev, ficha({
      titulo: meta.meses[m],
      valor: conteoCorto(porMes[m]),
      unidad: "casos",
      lineas,
      nota: m >= PROVISIONAL_DESDE ? "Dato provisional: aún pueden llegar denuncias" : "",
    }));
  }).on("pointerleave.tip", () => {
    guia.style("opacity", 0);
    puntoGuia.style("opacity", 0);
    ocultarTooltip();
  });

  /* ---------- Reproducción ---------- */
  const boton = d3.select("#reproducir");
  const etiquetaVentana = d3.select("#ventana");
  let temporizador = null;

  function reproducir() {
    if (temporizador) {
      detener();
      return;
    }
    // Continúa desde el periodo elegido, o empieza en 2017
    let inicio = estado.rango && estado.rango[1] < N_MESES - 1 ? estado.rango[0] : 0;
    animacion.rapida = true;
    boton.attr("aria-pressed", "true").select("span").text("Pausar");
    const paso = () => {
      const fin = Math.min(N_MESES - 1, inicio + VENTANA - 1);
      actualizar({ rango: [inicio, fin] });
      if (fin >= N_MESES - 1) detener();
      else inicio += 1;
    };
    temporizador = d3.interval(paso, PASO_MS);
    paso();
  }

  function detener() {
    if (!temporizador) return;
    temporizador.stop();
    temporizador = null;
    animacion.rapida = false;
    boton.attr("aria-pressed", "false").select("span").text("Reproducir");
  }
  boton.on("click", reproducir);

  /* ---------- Dibujo ---------- */
  function render() {
    const datos = filtrar(casos, { sin: ["tiempo"] });
    porMes = new Array(N_MESES).fill(0);
    for (const d of datos) porMes[d.m] += 1;
    const serie = porMes.map((n, m) => ({ m, n }));

    y.domain([0, Math.max(5, d3.max(porMes))]).nice();
    const t = svg.transition("datos").duration(dur(600)).ease(SUAVE);
    ejeY.transition(t).call(d3.axisLeft(y).ticks(5).tickSize(-(ANCHO - M.izquierda - M.derecha)).tickFormat(entero));

    const firme = serie.filter((d) => d.m <= PROVISIONAL_DESDE);
    const provisional = serie.filter((d) => d.m >= PROVISIONAL_DESDE);
    area.transition(t).attr("d", generadorArea(firme));
    linea.transition(t).attr("d", generadorLinea(firme));
    areaContexto.transition(t).attr("d", generadorArea(firme));
    lineaContexto.transition(t).attr("d", generadorLinea(firme));
    lineaProvisional.transition(t).attr("d", generadorLinea(provisional));

    // Máximo de los meses firmes
    const mMax = d3.maxIndex(firme, (d) => d.n);
    const enDerecha = x(mMax) > ANCHO / 2;
    maximo.transition(t).attr("transform", `translate(${x(mMax)},${y(porMes[mMax])})`);
    textoMaximo.attr("x", enDerecha ? -4 : 4).attr("y", -10).attr("text-anchor", enDerecha ? "end" : "start")
      .text(`Máximo: ${conteoCorto(porMes[mMax])} (${meta.meses[mMax]})`);

    marcaClasificacion.transition().duration(dur(400)).attr("opacity", estado.violentos ? 1 : 0);

    // Sincroniza el brush cuando el periodo cambia desde otro lugar ("Limpiar", reproducción, dirección)
    if (!arrastrando) {
      const actual = d3.brushSelection(gBrush.node());
      const deseado = estado.rango ? estado.rango.map(x) : null;
      if (!deseado && actual) gBrush.call(brush.move, null);
      else if (deseado && (!actual || Math.abs(actual[0] - deseado[0]) > 0.5 || Math.abs(actual[1] - deseado[1]) > 0.5)) {
        gBrush.transition().duration(dur(temporizador ? PASO_MS : 350)).ease(d3.easeLinear).call(brush.move, deseado);
      }
      ponerRecorte(deseado, true);
    }
    etiquetaVentana.text(estado.rango ? `${meta.meses[estado.rango[0]]} – ${meta.meses[estado.rango[1]]}` : "");
  }

  return { render, detener };
}
