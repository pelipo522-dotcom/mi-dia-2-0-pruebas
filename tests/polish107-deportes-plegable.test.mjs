/* Pulido 107 · Deportes plegable: petición de Josemi de que en la
   lista larga de partidos seguidos haya una división que se esconda
   pulsando y se despliegue pulsando de nuevo. Hoy y ayer se agrupan
   por competición y «Eventos y partidos» por día; los grupos de un
   solo partido también se pliegan. El estado es solo de sesión (en
   memoria): sobrevive a repintados y refrescos de datos dentro de la
   sesión, no se guarda en la configuración. Datos ficticios, sin red:
   fetch siempre es un doble que falla. */
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

globalThis.window = globalThis.window || {};
await import("../sports.js");
const Sports = globalThis.window.MiDiaSports;
const P = Sports.pure;

beforeEach(() => { P.collapsedSportsGroups.clear(); });

function at(offsetDays, hour = 21, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}
function dayKey(offsetDays) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function match(id, title, competition, leagueCode, offset, hour, extra = {}) {
  const [home, away] = title.split(" vs ");
  return { id, title, home, away, competition, leagueCode, date: at(offset, hour), status: "Programado", result: "", venue: "Estadio Ficticio", city: "Ciudad Ficticia", source: "ESPN (fuente no oficial)", url: "https://example.invalid/" + id, ...extra };
}

/* Extrae las cabeceras de grupo del HTML con sus atributos clave. */
function headers(html) {
  return [...html.matchAll(/<button type="button" class="sports-group-head[^"]*" data-sports-group-toggle="([^"]*)" data-sports-group-scope="([^"]*)" data-sports-group-id="([^"]*)" aria-expanded="(true|false)" aria-controls="([^"]*)"><span class="sports-group-chevron" aria-hidden="true">(▸|▾)<\/span><span class="sports-group-label">([^<]*)<\/span><span class="sports-group-count">([^<]*)<\/span><\/button>/g)]
    .map((m) => ({ key: m[1], scope: m[2], id: m[3], expanded: m[4], controls: m[5], chevron: m[6], label: m[7], count: m[8] }));
}
function bodyTag(html, controls) {
  const m = html.match(new RegExp('<div class="sports-group-body" id="' + controls + '"( hidden)?>'));
  assert.ok(m, "Debe existir el cuerpo del grupo " + controls);
  return m[0];
}

test("agenda: grupos por día con cabecera, contador e indicador; el grupo de un solo evento también se pliega", () => {
  const rows = [
    match("g1", "Equipo Azul vs Equipo Rojo", "LaLiga · España", "esp.1", 1, 18),
    match("g2", "Equipo Verde vs Equipo Azul", "LaLiga · España", "esp.1", 1, 21),
    match("g3", "Equipo Rojo vs Equipo Verde", "Champions League", "uefa.champions", 3, 21)
  ];
  const html = P.agendaGroupsHTML(rows, {});
  const heads = headers(html);
  assert.equal(heads.length, 2, "Dos días = dos divisiones plegables");
  assert.deepEqual(heads.map((h) => [h.scope, h.id, h.expanded, h.chevron, h.count]), [
    ["agenda", "dia:" + dayKey(1), "true", "▾", "2 eventos"],
    ["agenda", "dia:" + dayKey(3), "true", "▾", "1 evento"]
  ]);
  assert.match(heads[0].label, /^Mañana · /);
  for (const head of heads) assert.doesNotMatch(bodyTag(html, head.controls), /hidden/, "Desplegado por defecto");
  assert.match(html, /data-sports-groups-all="agenda"[^>]*>Plegar todo</, "Botón plegar/desplegar todo con más de un grupo");
  /* Las filas conservan detalle, dónde verlo, .ics, WhatsApp y favoritos. */
  assert.match(html, /data-match-detail="g1"/);
  assert.match(html, /Dónde verlo en España/);
  assert.match(html, /data-match-ics="g1"/);
  assert.match(html, /data-match-whatsapp="g1"/);
  assert.match(html, /data-fav-team="Equipo Azul"/);
  assert.match(html, /data-fav-comp="LaLiga · España"/);
  assert.match(html, /href="https:\/\/example\.invalid\/g1"/, "Enlace a la fuente intacto");
  assert.equal(P.agendaGroupsHTML([], {}), "", "Sin eventos no se inventa ninguna cabecera");
});

test("plegar oculta las filas y deja cabecera con contador e indicador; desplegar las devuelve", () => {
  const rows = [
    match("g1", "Equipo Azul vs Equipo Rojo", "LaLiga · España", "esp.1", 1, 18),
    match("g2", "Equipo Verde vs Equipo Azul", "LaLiga · España", "esp.1", 1, 21)
  ];
  const id = "dia:" + dayKey(1);
  assert.equal(P.toggleSportsGroup("agenda", id), true, "Primer toque: plegado");
  const folded = P.agendaGroupsHTML(rows, {});
  const [head] = headers(folded);
  assert.equal(head.expanded, "false", "aria-expanded=false al plegar");
  assert.equal(head.chevron, "▸");
  assert.equal(head.count, "2 eventos", "El contador sigue visible plegado");
  assert.match(head.label, /^Mañana · /, "La cabecera sigue visible plegada");
  assert.match(bodyTag(folded, head.controls), /hidden/, "Las filas quedan ocultas (hidden)");
  assert.doesNotMatch(folded, /data-sports-groups-all/, "Con un solo grupo no hay botón de plegar todo");

  assert.equal(P.toggleSportsGroup("agenda", id), false, "Segundo toque: desplegado");
  const unfolded = P.agendaGroupsHTML(rows, {});
  const [head2] = headers(unfolded);
  assert.equal(head2.expanded, "true");
  assert.equal(head2.chevron, "▾");
  assert.doesNotMatch(bodyTag(unfolded, head2.controls), /hidden/);
  assert.match(unfolded, /Equipo Azul vs Equipo Rojo/);
});

test("el estado sobrevive a un re-render con datos nuevos y no se mezcla entre Hoy y ayer", () => {
  const hoyLiga = match("h1", "Equipo Azul vs Equipo Rojo", "LaLiga · España", "esp.1", 0, 21);
  const hoyChampions = match("h2", "Equipo Verde vs Equipo Azul", "Champions League", "uefa.champions", 0, 18);
  const ayerLiga = match("a1", "Equipo Rojo vs Equipo Verde", "LaLiga · España", "esp.1", -1, 21, { status: "Final", result: "2 - 1" });
  const settings = (events) => ({ todayCache: { fetchedAt: new Date().toISOString(), events, errors: [] }, cache: {} });

  P.setSportsGroupCollapsed("hoy", "comp:LaLiga · España", true);
  const html = P.todayPanel(settings([hoyLiga, hoyChampions, ayerLiga]), []);
  let heads = headers(html);
  const byScope = Object.fromEntries(heads.map((h) => [h.scope + "|" + h.id, h]));
  assert.equal(byScope["hoy|comp:LaLiga · España"].expanded, "false", "Hoy · LaLiga plegado");
  assert.equal(byScope["hoy|comp:Champions League"].expanded, "true", "Hoy · Champions desplegado");
  assert.equal(byScope["ayer:" + dayKey(-1) + "|comp:LaLiga · España"].expanded, "true",
    "Plegar LaLiga en Hoy no pliega LaLiga en ayer: ámbitos distintos");
  assert.match(html, /Resultados de ayer/);
  assert.match(html, /Dónde verlo en España/);

  /* Refresco con datos nuevos: entra otro partido de LaLiga hoy y el
     grupo sigue plegado, con el contador actualizado. */
  const nuevo = match("h3", "Equipo Blanco vs Equipo Negro", "LaLiga · España", "esp.1", 0, 16);
  const html2 = P.todayPanel(settings([hoyLiga, hoyChampions, ayerLiga, nuevo]), []);
  heads = headers(html2);
  const liga = heads.find((h) => h.scope === "hoy" && h.id === "comp:LaLiga · España");
  assert.equal(liga.expanded, "false", "Tras refrescar, el grupo plegado sigue plegado");
  assert.equal(liga.count, "2 partidos", "El contador refleja los datos nuevos");
  assert.match(bodyTag(html2, liga.controls), /hidden/);
  assert.equal(P.isSportsGroupCollapsed("hoy", "comp:LaLiga · España"), true);
  assert.equal(P.collapsedSportsGroups.size, 1, "Solo vive en memoria de sesión, sin guardar nada más");
});

test("cabecera accesible y táctil: botón real, aria-expanded/controls y ≥44 px con foco visible en CSS", async () => {
  const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");
  const headRule = css.match(/\.sports-group-head\{([^}]*)\}/);
  assert.ok(headRule, "Debe existir la regla de la cabecera");
  const minHeight = Number(headRule[1].match(/min-height:(\d+)px/)?.[1]);
  assert.ok(minHeight >= 44, "Cabecera de al menos 44 px de alto: " + minHeight);
  assert.match(css, /\.sports-group-head:focus-visible\{[^}]*outline:/, "Foco visible en la cabecera");
  const allRule = css.match(/\.sports-groups-all\{([^}]*)\}/);
  assert.ok(Number(allRule[1].match(/min-height:(\d+)px/)?.[1]) >= 44, "«Plegar todo» también ≥44 px");
  assert.match(css, /\.sports-group-body\[hidden\]\{display:none\}/);
  const source = await readFile(new URL("../sports.js", import.meta.url), "utf8");
  assert.doesNotMatch(source, /(?<![\w.])confirm\s*\(/);
  assert.doesNotMatch(source, /(?<![\w.])prompt\s*\(/);
});

/* --- Integración con DOM falso, como en polish107-sports.test.mjs --- */
function fakeRoot() {
  const elements = new Map();
  const handlers = {};
  const element = () => ({
    innerHTML: "", textContent: "", value: "", hidden: false, style: {},
    attrs: {},
    classList: { toggle() {} },
    setAttribute(name, value) { this.attrs[name] = value; },
    getAttribute(name) { return this.attrs[name] ?? null; },
    querySelector() { return null; }
  });
  return {
    innerHTML: "",
    handlers,
    elements,
    addEventListener(type, fn) { handlers[type] = fn; },
    querySelector(sel) {
      if (!elements.has(sel)) elements.set(sel, element());
      return elements.get(sel);
    },
    querySelectorAll() { return []; }
  };
}
function fakeHead(head) {
  const chevron = { textContent: head.chevron };
  return {
    dataset: { sportsGroupToggle: head.key, sportsGroupScope: head.scope, sportsGroupId: head.id },
    attrs: { "aria-expanded": head.expanded, "aria-controls": head.controls },
    chevron,
    classList: { toggle() {} },
    setAttribute(name, value) { this.attrs[name] = value; },
    getAttribute(name) { return this.attrs[name] ?? null; },
    querySelector(sel) { return sel === ".sports-group-chevron" ? chevron : null; }
  };
}

test("clic en la cabecera pliega y despliega en el sitio; «Plegar todo» actúa sobre la lista", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error("Sin red en el test"); };
  const now = new Date().toISOString();
  const root = fakeRoot();
  try {
    await Sports.mount(root, {
      cache: { "football:featured:0:Baseball": { fetchedAt: now, events: [
        match("g1", "Equipo Azul vs Equipo Rojo", "LaLiga · España", "esp.1", 1, 21),
        match("g2", "Equipo Verde vs Equipo Azul", "Champions League", "uefa.champions", 3, 21)
      ] } },
      newsCache: { fetchedAt: now, items: [], errors: [] },
      leadersCache: { "esp.1": { fetchedAt: now, league: "esp.1", tables: { goals: [], assists: [], cleanSheets: [] } } },
      todayCache: { fetchedAt: now, events: [], errors: [] },
      standingsCache: {}
    }, async () => {}, []);

    const agendaHeads = headers(root.innerHTML).filter((h) => h.scope === "agenda");
    assert.equal(agendaHeads.length, 2, "La agenda montada trae sus dos días plegables");
    const [first, second] = agendaHeads.map(fakeHead);
    const bodies = agendaHeads.map((h) => root.querySelector("#" + h.controls));
    const clickHead = (head) => root.handlers.click({ target: { closest: (sel) => (sel === "[data-sports-group-toggle]" ? head : null) } });

    await clickHead(first);
    assert.equal(first.getAttribute("aria-expanded"), "false");
    assert.equal(first.chevron.textContent, "▸");
    assert.equal(bodies[0].hidden, true, "El cuerpo se oculta sin repintar");
    assert.equal(P.isSportsGroupCollapsed("agenda", agendaHeads[0].id), true, "Estado guardado para el próximo repintado");

    await clickHead(first);
    assert.equal(first.getAttribute("aria-expanded"), "true");
    assert.equal(first.chevron.textContent, "▾");
    assert.equal(bodies[0].hidden, false);

    /* Plegar todo / desplegar todo sobre los grupos visibles de la lista. */
    root.querySelectorAll = (sel) => (sel === '[data-sports-group-scope="agenda"]' ? [first, second] : []);
    const allButton = { dataset: { sportsGroupsAll: "agenda" }, textContent: "Plegar todo" };
    const clickAll = () => root.handlers.click({ target: { closest: (sel) => (sel === "[data-sports-groups-all]" ? allButton : null) } });
    await clickAll();
    assert.deepEqual([first.getAttribute("aria-expanded"), second.getAttribute("aria-expanded")], ["false", "false"]);
    assert.deepEqual(bodies.map((b) => b.hidden), [true, true]);
    assert.equal(allButton.textContent, "Desplegar todo");
    await clickAll();
    assert.deepEqual([first.getAttribute("aria-expanded"), second.getAttribute("aria-expanded")], ["true", "true"]);
    assert.deepEqual(bodies.map((b) => b.hidden), [false, false]);
    assert.equal(allButton.textContent, "Plegar todo");
    assert.equal(P.collapsedSportsGroups.size, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
