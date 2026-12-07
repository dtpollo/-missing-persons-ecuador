// V3: pirámide de edad y sexo de la selección frente a la referencia nacional (R3).
import { estado, actualizar, filtrar } from "./estado.js";
import {
  conteoSeguro, entero, pct, decimal, paleta, dur, SUAVE, contar, animacion, MIN_MOSTRAR,
  ficha, mostrarTooltip, moverTooltip, ocultarTooltip,
} from "./utiles.js";

const ANCHO = 420;
const ALTO = 350;
const M = { arriba: 40, derecha: 18, abajo: 26, izquierda: 18 };   // margen lateral para las etiquetas del eje
const HUECO = 58;             // espacio central para las etiquetas de edad
const MIN_FORMA = 100;        // por debajo, la forma de la pirámide es inestable (R5)
const SEXOS = [{ s: "H", nombre: "Hombres", lado: -1 }, { s: "M", nombre: "Mujeres", lado: 1 }];

export function crearPiramide(contenedor, { casos, meta }) {
  const grupos = meta.grupos_edad;
  const svg = d3.select(contenedor).append("svg")
    .attr("viewBox", `0 0 ${ANCHO} ${ALTO}`)
    .attr("role", "img").attr("aria-label", "Pirámide de edad y sexo");

  const centro = (M.izquierda + ANCHO - M.derecha) / 2;
  const medio = (ANCHO - M.izquierda - M.derecha - HUECO) / 2;
  const y = d3.scaleBand().domain(d3.range(grupos.length).reverse())
    .range([M.arriba, ALTO - M.abajo]).padding(0.14);
  const ancho = d3.scaleLinear().range([0, medio]);
  const borde = (lado) => centro + lado * (HUECO / 2);
  const lado = (s) => SEXOS.find((x) => x.s === s).lado;

  // Fila resaltada bajo el cursor
  const filaHover = svg.append("rect").attr("class", "fila-hover")
    .attr("x", M.izquierda).attr("width", ANCHO - M.izquierda - M.derecha).attr("rx", 4);

  // Encabezados con muestra de color (la identidad no depende solo del color: también del lado y el texto)
  const encabezados = svg.append("g").selectAll("g").data(SEXOS).join("g")
    .attr("transform", (d) => `translate(${borde(d.lado) + d.lado * 4}, 16)`);
  encabezados.append("rect")
    .attr("class", (d) => `muestra-${d.s.toLowerCase()}`)
    .attr("x", (d) => (d.lado < 0 ? -10 : 0)).attr("y", -9).attr("width", 10).attr("height", 10).attr("rx", 2);
  const textoSexo = encabezados.append("text")
    .attr("x", (d) => d.lado * 14).attr("text-anchor", (d) => (d.lado < 0 ? "end" : "start"))
    .attr("font-weight", 600);
  textoSexo.append("tspan").text((d) => `${d.nombre}: `);
  const cifraSexo = textoSexo.append("tspan");

  const aviso = svg.append("text").attr("class", "aviso").attr("x", centro).attr("y", 33).attr("text-anchor", "middle");
  const etiquetasEdad = svg.append("g").selectAll("text").data(grupos).join("text")
    .attr("x", centro).attr("y", (_, i) => y(i) + y.bandwidth() / 2).attr("dy", "0.35em")
    .attr("text-anchor", "middle").attr("class", "anotacion").text((g) => g);

  const capaBarras = svg.append("g");
  const capaReferencia = svg.append("g");
  const ejes = SEXOS.map(() => svg.append("g").attr("class", "eje").attr("transform", `translate(0,${ALTO - M.abajo})`));
  const capaZonas = svg.append("g");

  // La referencia nacional depende solo del tipo de caso (todos o solo violentos)
  const cacheReferencia = new Map();
  function referencia() {
    const clave = String(estado.violentos);
    if (!cacheReferencia.has(clave)) {
      const base = estado.violentos ? casos.filter((d) => d.v === 1) : casos;
      cacheReferencia.set(clave, distribucion(base));
    }
    return cacheReferencia.get(clave);
  }

  function distribucion(datos) {
    const conteo = d3.rollup(datos.filter((d) => d.e !== null), (v) => v.length, (d) => d.s, (d) => d.e);
    const total = d3.sum(datos, (d) => (d.e !== null ? 1 : 0));
    const celdas = [];
    for (const { s } of SEXOS) {
      for (let e = 0; e < grupos.length; e += 1) {
        const n = conteo.get(s)?.get(e) ?? 0;
        celdas.push({ s, e, n, p: total ? (n / total) * 100 : 0 });
      }
    }
    return { celdas, total };
  }

  // Zonas de clic: media fila completa por sexo, mucho más grande que la barra
  let sel = { celdas: [], total: 0 };
  let ref = { celdas: [] };
  const elegido = (c) => c.s === estado.sexo && c.e === estado.edad;

  function mostrarFila(e) {
    filaHover.classed("visible", e !== null);
    if (e !== null) filaHover.attr("y", y(e) - 1).attr("height", y.bandwidth() + 2);
    etiquetasEdad.attr("font-weight", (_, i) => (i === e ? 700 : null));
  }

  capaZonas.selectAll("rect")
    .data(SEXOS.flatMap(({ s }) => grupos.map((_, e) => ({ s, e }))))
    .join("rect")
    .attr("class", "zona")
    .attr("x", (z) => (lado(z.s) < 0 ? M.izquierda : centro))
    .attr("width", (ANCHO - M.izquierda - M.derecha) / 2)
    .attr("y", (z) => y(z.e) - (y.step() - y.bandwidth()) / 2)
    .attr("height", y.step())
    .on("pointerenter", (ev, z) => {
      mostrarFila(z.e);
      const c = sel.celdas.find((x) => x.s === z.s && x.e === z.e);
      const r = ref.celdas.find((x) => x.s === z.s && x.e === z.e);
      const sexo = SEXOS.find((x) => x.s === z.s).nombre;
      const dif = c.p - r.p;
      const signo = dif > 0 ? "+" : dif < 0 ? "−" : "±";
      mostrarTooltip(ev, ficha({
        titulo: `${sexo} de ${grupos[z.e]} años`,
        valor: pct(c.p),
        unidad: "de la selección",
        lineas: [
          `${conteoSeguro(c.n)} casos`,
          `Referencia nacional: ${pct(r.p)} (${signo}${decimal(Math.abs(dif))} pp)`,
          elegido(c) ? "Clic para quitar el filtro" : "Clic para filtrar este grupo",
        ],
      }));
    })
    .on("pointermove", moverTooltip)
    .on("pointerleave", () => {
      mostrarFila(null);
      ocultarTooltip();
    })
    .on("click", (ev, z) => {
      actualizar(elegido(z) ? { sexo: null, edad: null } : { sexo: z.s, edad: z.e });
    });

  function render() {
    const p = paleta();
    sel = distribucion(filtrar(casos, { sin: ["perfil"] }));
    ref = referencia();
    ancho.domain([0, Math.max(1, d3.max([...sel.celdas, ...ref.celdas], (c) => c.p))]).nice();
    const xBarra = (c) => (lado(c.s) < 0 ? borde(-1) - ancho(c.p) : borde(1));
    const hayEleccion = estado.sexo !== null && estado.edad !== null;
    const t = svg.transition("datos").duration(dur(650)).ease(SUAVE);

    capaBarras.selectAll("rect").data(sel.celdas, (c) => `${c.s}${c.e}`)
      .join((e) => e.append("rect")
        .attr("x", (c) => borde(lado(c.s))).attr("width", 0)
        .attr("y", (c) => y(c.e)).attr("height", y.bandwidth()).attr("rx", 2))
      .attr("class", (c) => `barra ${c.s}`)
      .attr("stroke", (c) => (elegido(c) ? p.tinta : "none"))
      .attr("stroke-width", 1.5)
      .transition(t)
      .delay((c) => (animacion.rapida ? 0 : dur(c.e * 12)))
      .attr("x", xBarra)
      .attr("width", (c) => ancho(c.p))
      .attr("opacity", (c) => (hayEleccion && !elegido(c) ? 0.3 : 1));

    // Marca vertical en el valor de la referencia nacional para cada barra
    const xRef = (c) => borde(lado(c.s)) + lado(c.s) * ancho(c.p);
    capaReferencia.selectAll("line").data(ref.celdas, (c) => `${c.s}${c.e}`)
      .join((e) => e.append("line").attr("class", "referencia")
        .attr("x1", xRef).attr("x2", xRef)
        .attr("y1", (c) => y(c.e) - 2).attr("y2", (c) => y(c.e) + y.bandwidth() + 2))
      .transition(t)
      .attr("x1", xRef).attr("x2", xRef);

    cifraSexo.each(function (d) {
      const n = d3.sum(sel.celdas.filter((c) => c.s === d.s), (c) => c.n);
      const pequeno = n > 0 && n < MIN_MOSTRAR;
      contar(d3.select(this), n, (v) => (pequeno ? conteoSeguro(n) : entero(Math.round(v))));
    });

    SEXOS.forEach(({ lado: l }, i) => {
      const escala = d3.scaleLinear().domain(ancho.domain())
        .range(l < 0 ? [borde(-1), borde(-1) - medio] : [borde(1), borde(1) + medio]);
      ejes[i].transition(t).call(d3.axisBottom(escala).ticks(3).tickFormat((v) => `${v} %`).tickSizeOuter(0));
    });

    aviso.text(sel.total > 0 && sel.total < MIN_FORMA
      ? `Solo ${entero(sel.total)} casos: la forma de la pirámide es inestable`
      : "");
  }

  return { render };
}
