// V1: mapa por provincia con detalle por cantón (R2) y marcas de confiabilidad (R5).
// Las geometrías se proyectan una sola vez; el acercamiento a una provincia es un "vuelo"
// animado con d3.zoom, así el lector no pierde la referencia de dónde está.
import { estado, actualizar, filtrar } from "./estado.js";
import {
  MIN_ESTABLE, MIN_MOSTRAR, conteoSeguro, entero, pct, decimal, paleta, dur, SUAVE,
  ficha, mostrarTooltip, moverTooltip, ocultarTooltip,
} from "./utiles.js";
import { personaAnios, tasa, intervaloTasa } from "./tasas.js";

const ANCHO = 520;
const ALTO = 600;
const PIE = 92;                                        // franja inferior para la leyenda
const MARCO_MAPA = [[124, 12], [ANCHO - 44, ALTO - PIE - 8]];
const MARCO_GALAPAGOS = [[14, 42], [114, 128]];
const GALAPAGOS = "20";
const K_MAX = 40;
const ANCHO_GRADIENTE = 200;

export function crearMapa(contenedor, { casos, geo, meta, poblacion }) {
  const svg = d3.select(contenedor).append("svg")
    .attr("viewBox", `0 0 ${ANCHO} ${ALTO}`)
    .attr("role", "img")
    .attr("aria-label", "Mapa de casos por provincia y cantón");
  const defs = svg.append("defs");
  defs.append("clipPath").attr("id", "recorte-mapa")
    .append("rect").attr("width", ANCHO).attr("height", ALTO - PIE);

  // Rayas y brillo por capa: cada capa tiene su propio nivel de zoom y hay que compensarlo
  function crearDefsCapa(nombre) {
    const patron = defs.append("pattern").attr("id", `rayas-${nombre}`)
      .attr("patternUnits", "userSpaceOnUse").attr("width", 5).attr("height", 5)
      .attr("patternTransform", "rotate(45)");
    const linea = patron.append("line").attr("x1", 0).attr("y1", 0).attr("x2", 0).attr("y2", 5)
      .attr("stroke-width", 1.1);
    const filtro = defs.append("filter").attr("id", `brillo-${nombre}`)
      .attr("x", "-50%").attr("y", "-50%").attr("width", "200%").attr("height", "200%");
    const desenfoque = filtro.append("feGaussianBlur").attr("in", "SourceGraphic")
      .attr("stdDeviation", 2.5).attr("result", "difuso");
    const mezcla = filtro.append("feMerge");
    mezcla.append("feMergeNode").attr("in", "difuso");
    mezcla.append("feMergeNode").attr("in", "SourceGraphic");
    return { patron, linea, desenfoque };
  }

  /* ---------- Geometría (se calcula una vez) ---------- */
  const features = geo.features;
  const esIsla = (f) => f.properties.prov === GALAPAGOS;
  const continente = { type: "FeatureCollection", features: features.filter((f) => !esIsla(f)) };
  const islas = { type: "FeatureCollection", features: features.filter(esIsla) };
  const topo = topojson.topology({ cantones: geo });
  const geometrias = topo.objects.cantones.geometries;
  const bordesProvincia = topojson.mesh(topo, topo.objects.cantones,
    (a, b) => a !== b && a.properties.prov !== b.properties.prov);
  const contornoProv = new Map(d3.groups(geometrias, (g) => g.properties.prov)
    .map(([p, gs]) => [p, topojson.merge(topo, gs)]));

  const caminoPais = d3.geoPath(d3.geoMercator().fitExtent(MARCO_MAPA, continente));
  const caminoIslas = d3.geoPath(d3.geoMercator().fitExtent(MARCO_GALAPAGOS, islas));
  const caminoDe = (f) => (esIsla(f) ? caminoIslas : caminoPais);
  const caminoProv = (p) => (p === GALAPAGOS ? caminoIslas : caminoPais);
  const capaDe = (prov) => (prov === GALAPAGOS ? "islas" : "cont");

  const dCanton = new Map(features.map((f) => [f.properties.cod, caminoDe(f)(f)]));
  const centroCanton = new Map(features.map((f) => [f.properties.cod, caminoDe(f).centroid(f)]));
  const dProv = new Map([...contornoProv].map(([p, g]) => [p, caminoProv(p)(g)]));
  const centroProv = new Map([...contornoProv].map(([p, g]) => [p, caminoProv(p).centroid(g)]));
  const cantonesDe = d3.group(Object.keys(meta.cantones), (c) => meta.cantones[c].prov);

  /* ---------- Capas ---------- */
  const capaMapa = svg.append("g").attr("clip-path", "url(#recorte-mapa)");
  const marcoIslas = capaMapa.append("g");
  marcoIslas.append("rect").attr("class", "marco-galapagos")
    .attr("x", 6).attr("y", 24).attr("width", 116).attr("height", 112).attr("rx", 6);
  marcoIslas.append("text").attr("x", 14).attr("y", 38).attr("class", "anotacion").text("Galápagos");

  function crearCapa(nombre, feats) {
    const g = capaMapa.append("g");
    const c = { nombre, g, feats, ...crearDefsCapa(nombre) };
    c.unidades = g.append("g").selectAll("path").data(feats, (f) => f.properties.cod).join("path")
      .attr("class", "unidad").attr("d", (f) => dCanton.get(f.properties.cod));
    c.rayas = g.append("g");
    c.bordes = g.append("path").attr("class", "borde-provincia");
    c.contornoProv = g.append("path").attr("class", "contorno-prov");
    c.burbujas = g.append("g");
    c.sel = g.append("path").attr("class", "contorno-sel").attr("filter", `url(#brillo-${nombre})`);
    c.hover = g.append("path").attr("class", "contorno-hover").attr("filter", `url(#brillo-${nombre})`);
    return c;
  }
  const capas = { cont: crearCapa("cont", continente.features), islas: crearCapa("islas", islas.features) };
  capas.cont.bordes.attr("d", caminoPais(bordesProvincia));

  /* ---------- Zoom y vuelo ---------- */
  let k = 1;
  let capaActiva = "cont";
  const kDe = (nombre) => (nombre === capaActiva ? k : 1);

  const zoom = d3.zoom()
    .scaleExtent([1, K_MAX])
    .translateExtent([[-ANCHO, -ALTO], [2 * ANCHO, 2 * ALTO]])
    .clickDistance(4)
    .on("zoom", (ev) => aplicarZoom(ev.transform));
  svg.call(zoom).on("dblclick.zoom", null);

  function aplicarZoom(t) {
    k = t.k;
    for (const c of Object.values(capas)) {
      const activa = c.nombre === capaActiva;
      const kk = kDe(c.nombre);
      c.g.attr("transform", activa ? t : null);
      // Compensa el zoom para que rayas, brillo y burbujas conserven su tamaño en pantalla
      c.patron.attr("patternTransform", `rotate(45) scale(${1 / kk})`);
      c.desenfoque.attr("stdDeviation", 2.5 / kk);
      c.burbujas.selectAll("g.burbuja").attr("transform", (b) => `translate(${b.x},${b.y}) scale(${1 / kk})`);
    }
  }

  function encuadre(prov) {
    if (!prov) return d3.zoomIdentity;
    const [[x0, y0], [x1, y1]] = caminoProv(prov).bounds(contornoProv.get(prov));
    const [[mx0, my0], [mx1, my1]] = MARCO_MAPA;
    const escala = Math.min(K_MAX, 0.9 * Math.min((mx1 - mx0) / (x1 - x0), (my1 - my0) / (y1 - y0)));
    return d3.zoomIdentity
      .translate((mx0 + mx1) / 2, (my0 + my1) / 2)
      .scale(escala)
      .translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
  }

  function volar(prov) {
    const nueva = capaDe(prov ?? "");
    svg.interrupt("vuelo");
    if (nueva !== capaActiva) {
      // Cambiar entre continente y Galápagos: se reinicia la vista de la capa que se va
      capaActiva = nueva;
      svg.call(zoom.transform, d3.zoomIdentity);
    }
    svg.transition("vuelo").duration(dur(950)).ease(SUAVE).call(zoom.transform, encuadre(prov));
  }

  d3.selectAll("[data-zoom]").on("click", function () {
    const accion = this.dataset.zoom;
    if (accion === "encuadrar") volar(estado.prov);
    else svg.transition("vuelo").duration(dur(350)).call(zoom.scaleBy, accion === "mas" ? 1.6 : 1 / 1.6);
  });

  /* ---------- Leyenda ---------- */
  const leyenda = svg.append("g").attr("transform", `translate(14, ${ALTO - PIE + 18})`);
  const grad = defs.append("linearGradient").attr("id", "grad-mapa");
  grad.selectAll("stop").data(d3.range(0, 1.001, 0.1)).join("stop").attr("offset", (t) => `${t * 100}%`);

  const leyArea = leyenda.append("g");
  const tituloLeyenda = leyArea.append("text").attr("class", "anotacion");
  leyArea.append("rect").attr("y", 6).attr("width", ANCHO_GRADIENTE).attr("height", 10).attr("rx", 2)
    .attr("fill", "url(#grad-mapa)");
  const ejeLeyenda = leyArea.append("g").attr("class", "eje").attr("transform", "translate(0,16)");

  const leyBurbujas = leyenda.append("g");
  leyBurbujas.append("text").attr("class", "anotacion").text("Tamaño = casos de la selección");
  const circulosLeyenda = leyBurbujas.append("g").attr("transform", "translate(30, 66)");

  const leyItems = leyenda.append("g").attr("transform", "translate(250, 4)");
  const defsLeyenda = crearDefsCapa("leyenda");   // rayas de la leyenda, sin zoom

  function dibujarLeyenda(p, { burbujas, color, dominio, radio, modoTasa, sinTasaPorPerfil }) {
    defsLeyenda.linea.attr("stroke", p.rayas);
    leyArea.style("display", burbujas ? "none" : null);
    leyBurbujas.style("display", burbujas ? null : "none");

    if (!burbujas) {
      const [a, b] = dominio;
      if (modoTasa) {
        tituloLeyenda.text("Casos por 100 000 hab. al año");
        grad.selectAll("stop").attr("stop-color", (t) => color(a + t * (b - a)));
        ejeLeyenda.transition().duration(dur(400))
          .call(d3.axisBottom(d3.scaleLinear().domain(dominio).range([0, ANCHO_GRADIENTE])).ticks(4).tickSize(4));
      } else {
        tituloLeyenda.text(sinTasaPorPerfil
          ? "Casos (sin tasa: no hay población por edad y sexo)"
          : "Casos (escala logarítmica)");
        grad.selectAll("stop").attr("stop-color", (t) => color(Math.exp(Math.log(a) + t * (Math.log(b) - Math.log(a)))));
        ejeLeyenda.transition().duration(dur(400))
          .call(d3.axisBottom(d3.scaleLog().domain(dominio).range([0, ANCHO_GRADIENTE])).ticks(4, "~s").tickSize(4));
      }
    } else {
      const maximo = radio.domain()[1];
      const redondear = (v) => { const e = 10 ** Math.floor(Math.log10(v)); return Math.max(1, Math.round(v / e) * e); };
      const valores = [...new Set([maximo, maximo / 4].map(redondear))].filter((v) => v >= MIN_MOSTRAR);
      const rMax = radio(d3.max(valores) ?? 1);
      circulosLeyenda.selectAll("g").data(valores).join((e) => {
        const g = e.append("g");
        g.append("circle");
        g.append("line");
        g.append("text").attr("class", "anotacion").attr("dy", "0.35em");
        return g;
      }).each(function (v) {
        const r = radio(v);
        const g = d3.select(this);
        g.select("circle").attr("cy", -r).attr("r", r).attr("fill", "none").attr("stroke", p.tinta2);
        g.select("line").attr("x1", 0).attr("x2", rMax + 10).attr("y1", -2 * r).attr("y2", -2 * r)
          .attr("stroke", p.tenue).attr("stroke-dasharray", "2 2");
        g.select("text").attr("x", rMax + 14).attr("y", -2 * r).text(entero(v));
      });
    }

    const items = burbujas
      ? [
        { tipo: "circulo", texto: `Trazo discontinuo: menos de ${MIN_ESTABLE} casos` },
        { tipo: "nada", texto: `Sin círculo: menos de ${MIN_MOSTRAR} casos (no se muestra)` },
      ]
      : [
        { tipo: "rayas", texto: `Menos de ${MIN_ESTABLE} casos: valor inestable` },
        { tipo: "gris", texto: `Menos de ${MIN_MOSTRAR} casos: no se muestra` },
      ];
    leyItems.selectAll("*").remove();
    items.forEach((it, i) => {
      const g = leyItems.append("g").attr("transform", `translate(0, ${i * 20})`);
      if (it.tipo === "rayas") {
        g.append("rect").attr("width", 14).attr("height", 12).attr("y", -9).attr("rx", 2).attr("fill", color(dominio[0]));
        g.append("rect").attr("width", 14).attr("height", 12).attr("y", -9).attr("rx", 2).attr("fill", "url(#rayas-leyenda)")
          .attr("stroke", p.linea);
      } else if (it.tipo === "gris") {
        g.append("rect").attr("width", 14).attr("height", 12).attr("y", -9).attr("rx", 2).attr("fill", p.sinDato)
          .attr("stroke", p.linea);
      } else if (it.tipo === "circulo") {
        g.append("circle").attr("cx", 7).attr("cy", -3).attr("r", 6).attr("fill", p.acento).attr("fill-opacity", 0.2)
          .attr("stroke", p.acento).attr("stroke-dasharray", "3 2");
      }
      g.append("text").attr("x", it.tipo === "nada" ? 0 : 20).attr("class", "anotacion").text(it.texto);
    });
  }

  /* ---------- Interacción ---------- */
  // Valores de la última vista dibujada, usados por el tooltip
  let porUnidad = new Map();
  let total = 0;
  let puesto = new Map();
  let nUnidades = 0;
  let modoTasa = false;
  let tasaDe = new Map();     // unidad -> { r, ic, pa }

  function contenidoTooltip({ cod, prov }) {
    if (prov.startsWith("9")) {
      const n = porUnidad.get(prov) ?? 0;
      return ficha({ titulo: "Zona no delimitada", valor: estado.prov ? "" : conteoSeguro(n), unidad: "casos" });
    }
    const nivelCanton = Boolean(estado.prov);
    if (nivelCanton && prov !== estado.prov) {
      return ficha({ titulo: meta.provincias[prov], lineas: ["Clic para ver sus cantones"] });
    }
    const clave = nivelCanton ? cod : prov;
    const n = porUnidad.get(clave) ?? 0;
    const titulo = nivelCanton
      ? `${meta.cantones[cod]?.nombre ?? cod} · ${meta.provincias[prov]}`
      : meta.provincias[prov];
    const lineas = [];
    const unidades = nivelCanton ? "cantones" : "provincias";
    const t = tasaDe.get(clave);
    const conTasa = modoTasa && t && n >= MIN_MOSTRAR;
    if (conTasa) {
      lineas.push(`${conteoSeguro(n)} casos · ${entero(t.pa / mesesElegidos() * 12)} habitantes`);
      lineas.push(`Intervalo de confianza 95 %: ${decimal(t.ic[0])} a ${decimal(t.ic[1])}`);
      lineas.push(`Puesto ${puesto.get(clave)} de ${nUnidades} ${unidades} por tasa`);
    } else if (total && n >= MIN_MOSTRAR) {
      lineas.push(`${pct((n / total) * 100)} de los casos ${nivelCanton ? "de la provincia" : "del país"}`);
      lineas.push(`Puesto ${puesto.get(clave)} de ${nUnidades} ${unidades}`);
    }
    if (nivelCanton) lineas.push(estado.canton === cod ? "Clic para quitar el filtro" : "Clic para filtrar este cantón");
    else lineas.push("Clic para ver sus cantones");
    const nota = n > 0 && n < MIN_ESTABLE
      ? `Menos de ${MIN_ESTABLE} casos: ${conTasa ? "tasa" : "comparación"} poco confiable` : "";
    return conTasa
      ? ficha({ titulo, valor: decimal(t.r), unidad: "por 100 000 hab. al año", lineas, nota })
      : ficha({ titulo, valor: conteoSeguro(n), unidad: "casos", lineas, nota });
  }

  const mesesElegidos = () => (estado.rango ? estado.rango[1] - estado.rango[0] + 1 : meta.meses.length);

  function resaltar(u) {
    for (const c of Object.values(capas)) c.hover.attr("d", null);
    if (!u || u.prov.startsWith("9")) return;
    const dentro = estado.prov && u.prov === estado.prov && u.cod;
    capas[capaDe(u.prov)].hover.attr("d", dentro ? dCanton.get(u.cod) : dProv.get(u.prov));
  }

  function alEntrar(ev, u) {
    resaltar(u);
    mostrarTooltip(ev, contenidoTooltip(u));
  }
  function alSalir() {
    resaltar(null);
    ocultarTooltip();
  }
  function alClic(ev, { cod, prov }) {
    if (prov.startsWith("9")) return;
    ocultarTooltip();
    if (!estado.prov || prov !== estado.prov) actualizar({ prov, canton: null });
    else if (cod) actualizar({ canton: estado.canton === cod ? null : cod });
  }

  const props = (f) => f.properties;
  svg.selectAll(".unidad")
    .on("pointerenter", (ev, f) => alEntrar(ev, props(f)))
    .on("pointermove", moverTooltip)
    .on("pointerleave", alSalir)
    .on("click", (ev, f) => alClic(ev, props(f)));

  /* ---------- Migas ---------- */
  function dibujarMigas() {
    const nav = d3.select("#migas").html("");
    const partes = [{ texto: "Ecuador", accion: estado.prov ? () => actualizar({ prov: null, canton: null }) : null }];
    if (estado.prov) {
      partes.push({ texto: meta.provincias[estado.prov], accion: estado.canton ? () => actualizar({ canton: null }) : null });
    }
    if (estado.canton) partes.push({ texto: meta.cantones[estado.canton].nombre, accion: null });
    partes.forEach((p, i) => {
      if (i) nav.append("span").attr("aria-hidden", "true").text("›");
      if (p.accion) nav.append("button").attr("type", "button").text(p.texto).on("click", p.accion);
      else nav.append("span").attr("class", "actual").text(p.texto);
    });
  }

  /* ---------- Dibujo ---------- */
  let provAnterior;          // undefined hasta el primer dibujo
  let primera = true;

  function render() {
    const p = paleta();
    const nivelCanton = Boolean(estado.prov);
    const burbujas = estado.capa === "burbujas";
    const datos = filtrar(casos, { sin: ["lugar"] });
    porUnidad = d3.rollup(datos, (v) => v.length, nivelCanton ? (d) => d.c : (d) => d.p);

    const clave = (f) => (nivelCanton ? f.properties.cod : f.properties.prov);
    const relevante = (f) => !nivelCanton || f.properties.prov === estado.prov;
    const valor = (f) => (relevante(f) ? porUnidad.get(clave(f)) ?? 0 : 0);

    // Tasa por 100 000 hab. al año (R2). Sin población por edad y sexo de cada cantón,
    // con un filtro de perfil el mapa vuelve a mostrar conteos.
    const pideTasa = estado.medida === "tasa" && !burbujas;
    const sinTasaPorPerfil = pideTasa && estado.sexo !== null;
    modoTasa = pideTasa && !sinTasaPorPerfil;

    // Orden y total dentro del ámbito visible (país o provincia elegida)
    const ambito = nivelCanton ? cantonesDe.get(estado.prov) ?? [] : Object.keys(meta.provincias);
    tasaDe = new Map(ambito.map((u) => {
      const n = porUnidad.get(u) ?? 0;
      const pa = personaAnios(nivelCanton ? poblacion.canton.get(u) : poblacion.prov.get(u), estado.rango);
      return [u, { r: tasa(n, pa), ic: intervaloTasa(n, pa), pa }];
    }));
    const medida = (u) => (modoTasa ? tasaDe.get(u)?.r ?? 0 : porUnidad.get(u) ?? 0);
    const orden = ambito.map((u) => [u, medida(u), porUnidad.get(u) ?? 0]).sort((a, b) => b[1] - a[1]);
    puesto = new Map(orden.map(([u], i) => [u, i + 1]));
    nUnidades = orden.length;
    total = d3.sum(orden, (o) => o[2]);

    let color;
    let dominio;
    if (modoTasa) {
      // Escala lineal. El rango se fija con las unidades de al menos 20 casos, para que una tasa
      // extrema de un cantón pequeño (inestable y con rayas) no aplaste los colores de los demás.
      let tasas = orden.filter((o) => o[2] >= MIN_ESTABLE).map((o) => o[1]);
      if (tasas.length < 2) tasas = orden.filter((o) => o[2] >= MIN_MOSTRAR).map((o) => o[1]);
      const [minimo, maximo] = tasas.length ? d3.extent(tasas) : [0, 1];
      dominio = [minimo, maximo > minimo ? maximo : minimo + 1];
      color = d3.scaleSequential(d3.piecewise(d3.interpolateLab, [p.mapa0, p.mapaM, p.mapa1])).domain(dominio).clamp(true);
    } else {
      // Escala logarítmica: los conteos van de decenas a miles
      const valores = orden.map((o) => o[2]).filter((n) => n >= MIN_MOSTRAR);
      const [minimo, maximo] = valores.length ? d3.extent(valores) : [1, 10];
      dominio = [minimo, Math.max(maximo, minimo * 10)];
      color = d3.scaleSequentialLog(d3.piecewise(d3.interpolateLab, [p.mapa0, p.mapaM, p.mapa1])).domain(dominio).clamp(true);
    }

    const relleno = (f) => {
      if (!relevante(f)) return p.fuera;
      if (burbujas) return p.sinDato;
      const n = valor(f);
      if (n < MIN_MOSTRAR) return p.sinDato;
      return modoTasa ? color(tasaDe.get(clave(f))?.r ?? 0) : color(n);
    };
    // En el nivel de provincia los límites cantonales se ocultan pintando el borde del mismo color
    const trazo = (f) => (!nivelCanton ? relleno(f) : relevante(f) ? p.superficie : p.fuera);

    // Vuelo a la provincia elegida (solo cuando cambia)
    if (estado.prov !== provAnterior) {
      volar(estado.prov);
      provAnterior = estado.prov;
    }
    const enIslas = estado.prov === GALAPAGOS;
    capas.cont.g.style("pointer-events", enIslas ? "none" : null)
      .transition("vis").duration(dur(500)).attr("opacity", enIslas ? 0 : 1);
    const islasOcultas = nivelCanton && !enIslas;
    capas.islas.g.style("pointer-events", islasOcultas ? "none" : null)
      .transition("vis").duration(dur(500)).attr("opacity", islasOcultas ? 0 : 1);
    marcoIslas.transition("vis").duration(dur(500)).attr("opacity", nivelCanton ? 0 : 1);

    // Relleno de las áreas; la primera vez entra con un barrido de oeste a este
    const unidades = svg.selectAll(".unidad").classed("fuera", (f) => !relevante(f));
    if (primera) {
      const x0 = MARCO_MAPA[0][0];
      const retraso = (f) => {
        const cx = centroCanton.get(f.properties.cod)[0];
        return Number.isFinite(cx) ? dur(900) * Math.max(0, (cx - x0) / (ANCHO - x0)) : 0;
      };
      unidades.attr("fill", p.fuera).style("stroke", p.fuera)
        .transition("color").delay(retraso).duration(dur(700)).ease(SUAVE)
        .attr("fill", relleno).style("stroke", trazo);
      primera = false;
    } else {
      unidades.transition("color").duration(dur(550)).ease(SUAVE)
        .attr("fill", relleno).style("stroke", trazo);
    }

    for (const c of Object.values(capas)) {
      c.linea.attr("stroke", p.rayas);

      // Rayas sobre las unidades con pocos casos (R5)
      const conRayas = burbujas ? [] : c.feats.filter((f) => relevante(f) && valor(f) > 0 && valor(f) < MIN_ESTABLE);
      c.rayas.selectAll("path").data(conRayas, (f) => f.properties.cod).join(
        (e) => e.append("path").attr("class", "rayas")
          .attr("d", (f) => dCanton.get(f.properties.cod))
          .attr("fill", `url(#rayas-${c.nombre})`)
          .attr("opacity", 0)
          .call((s) => s.transition().duration(dur(500)).attr("opacity", 1)),
        (u) => u.call((s) => s.transition().duration(dur(300)).attr("opacity", 1)),
        (x) => x.call((s) => s.transition().duration(dur(300)).attr("opacity", 0).remove()),
      );

      // Contorno de la provincia elegida y del cantón elegido
      const provAqui = nivelCanton && capaDe(estado.prov) === c.nombre;
      c.contornoProv.attr("d", provAqui ? dProv.get(estado.prov) : null);
      const cantonAqui = estado.canton && capaDe(estado.prov) === c.nombre;
      c.sel.attr("d", cantonAqui ? dCanton.get(estado.canton) : null);
    }

    // Burbujas: una por provincia, o una por cantón de la provincia elegida
    let lista = [];
    if (burbujas) {
      if (nivelCanton) {
        lista = features.filter(relevante).map((f) => {
          const [x, y] = centroCanton.get(f.properties.cod);
          return { id: f.properties.cod, cod: f.properties.cod, prov: f.properties.prov, n: valor(f), x, y };
        });
      } else {
        lista = [...contornoProv.keys()].filter((pr) => !pr.startsWith("9")).map((pr) => {
          const [x, y] = centroProv.get(pr);
          return { id: pr, cod: null, prov: pr, n: porUnidad.get(pr) ?? 0, x, y };
        });
      }
      lista = lista.filter((b) => b.n >= MIN_MOSTRAR && Number.isFinite(b.x)).sort((a, b) => b.n - a.n);
    }
    const radio = d3.scaleSqrt().domain([0, d3.max(lista, (b) => b.n) || 1]).range([0, nivelCanton ? 22 : 26]);

    for (const c of Object.values(capas)) {
      const kk = kDe(c.nombre);
      c.burbujas.selectAll("g.burbuja")
        .data(lista.filter((b) => capaDe(b.prov) === c.nombre), (b) => b.id)
        .join(
          (e) => e.append("g").attr("class", "burbuja").call((g) => g.append("circle").attr("r", 0)),
          (u) => u,
          (x) => x.call((s) => s.select("circle").transition("r").duration(dur(300)).attr("r", 0))
            .transition().delay(dur(300)).remove(),
        )
        .attr("transform", (b) => `translate(${b.x},${b.y}) scale(${1 / kk})`)
        .classed("inestable", (b) => b.n < MIN_ESTABLE)
        .order()
        .on("pointerenter", alEntrar)
        .on("pointermove", moverTooltip)
        .on("pointerleave", alSalir)
        .on("click", alClic)
        .select("circle")
        .transition("r").duration(dur(650)).ease(SUAVE)
        .attr("r", (b) => radio(b.n))
        .attr("fill", p.acento)
        .attr("fill-opacity", (b) => (b.n < MIN_ESTABLE ? 0.18 : 0.42))
        .attr("stroke", (b) => (b.cod && b.cod === estado.canton ? p.seleccion : p.acento))
        .attr("stroke-width", (b) => (b.cod && b.cod === estado.canton ? 2.6 : 1.3));
    }

    dibujarLeyenda(p, { burbujas, color, dominio, radio, modoTasa, sinTasaPorPerfil });
    dibujarMigas();
  }

  return { render };
}
