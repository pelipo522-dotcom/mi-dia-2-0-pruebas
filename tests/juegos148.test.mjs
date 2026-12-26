/* test.149: apartado Oposiciones, PDF por apartado, resúmenes
   visibles, mapas/esquemas conceptuales, Rosco, 30 juegos de
   oposiciones y 46 juegos generales. Solo datos ficticios. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

globalThis.window = globalThis.window || {};
await import("../quiz.js");
await import("../games.js");
const Quiz = globalThis.window.MiDiaQuiz;
const Games = globalThis.window.MiDiaGames;
const read = (name) =>
  readFileSync(new URL("../" + name, import.meta.url), "utf8");
const app = read("app.js");
const quizSrc = read("quiz.js");
const gamesSrc = read("games.js");
const index = read("index.html");
const sw = read("sw.js");
const release = read("preview-release.txt");

function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648;
    return s / 2147483648;
  };
}
const TEMAS = Quiz._test.TEMAS_COMPLETOS.map((t) => t.numero);

test("mapas y esquemas conceptuales nuevos en los 48 temas", () => {
  assert.equal(TEMAS.length, 48);
  for (const n of TEMAS) {
    const mc = Quiz.mapaConceptualTema(n);
    const ec = Quiz.esquemaConceptualTema(n);
    assert.ok(mc && mc.calidad.suficiente, "mapa tema " + n);
    assert.ok(mc.ramas.length >= 3, "ramas tema " + n);
    assert.ok(ec && ec.calidad.suficiente, "esquema tema " + n);
    assert.ok(ec.nodos.length >= 5, "nodos tema " + n);
  }
});

test("PDF por apartado: 14 apartados y tema completo con color", () => {
  assert.equal(Quiz.APARTADOS_ESTUDIO.length, 14);
  for (const apartado of Quiz.APARTADOS_ESTUDIO) {
    const bloques = Quiz.pdfBloquesApartado(1, apartado.clave);
    assert.ok(bloques.length >= 3, apartado.clave);
    assert.match(Quiz.pdfNombreApartado(1, apartado.clave),
      /^mi-todo-tema-1-.+\.pdf$/);
  }
  assert.equal(Quiz.pdfNombreApartado(1, "completo"),
    "mi-todo-tema-1-completo.pdf");
  const completo = Quiz.pdfBloquesTemaCompleto(1, "2026-12-24");
  const pdf = Quiz.buildPdfTexto(completo);
  const bytes = Buffer.from(pdf.bytes || pdf);
  assert.ok(bytes.length > 10000, "PDF completo con cuerpo");
  assert.ok(bytes.includes("0.70 0.28 0.14 rg"),
    "referencias internas en color terracota");
  assert.ok(bytes.includes("/F2"), "apartados en negrita");
  for (const n of TEMAS) {
    assert.ok(Quiz.pdfBloquesApartado(n, "resumen").length >= 3,
      "resumen PDF tema " + n);
    assert.ok(Quiz.pdfBloquesApartado(n, "mapa-conceptual")
      .length >= 3, "mapa PDF tema " + n);
  }
});

test("resúmenes visibles y descargas en la interfaz", () => {
  for (const texto of [
    "📄 Resúmenes de 4 páginas",
    "Descargar tema completo en PDF",
    "Mapa conceptual nuevo",
    "Esquema conceptual nuevo",
    "Resumen de 4 páginas",
    "Referencias del tema",
    "apartado-pdf-descargar",
    "apartado-pdf-compartir"
  ]) {
    assert.ok(quizSrc.includes(texto), texto);
  }
  assert.ok(
    quizSrc.indexOf("html += resumenesCard();") <
    quizSrc.indexOf("html += estudioTemaCard();"),
    "resúmenes antes que estudiar a fondo");
});

test("Rosco: 27 letras en todos los ámbitos y corrección", () => {
  assert.equal(Quiz.ROSCO_LETRAS.length, 27);
  for (const ambito of Object.keys(Quiz.ROSCO_AMBITOS)) {
    const rosco = Quiz.pickRosco(ambito, seeded(11));
    assert.equal(rosco.length, 27, ambito);
    assert.ok(rosco.every((item) => !item.sinDefinicion),
      "sin letras vacías en " + ambito);
    assert.equal(new Set(rosco.map((i) => i.letra)).size, 27);
  }
  assert.ok(Quiz.roscoRespuestaCorrecta(" lingüística ",
    "Lingüística"));
  assert.ok(!Quiz.roscoRespuestaCorrecta("espanola", "española"),
    "la Ñ no vale por N");
  assert.ok(quizSrc.includes("🔤 Rosco de palabras"));
  assert.ok(quizSrc.includes("Pasapalabra"));
});

test("30 juegos de oposiciones generan rondas válidas", () => {
  assert.equal(Quiz.JUEGOS10.length, 30);
  const ids = Quiz.JUEGOS10.map((j) => j.id);
  for (const id of ["autor","obra","cronologia","verdadfalso",
      "verso","crucigrama","sopa","quiensoy","duelo","intrusa",
      "memoria","ahorcado-temas","palabra-dia","siglo","corrige",
      "sinonimos","figuras","metrica","mapa","trivial","cita",
      "impostor","versos","genero","movimiento","etimologia",
      "prefijos","categorias","tildes","escalera"]) {
    assert.ok(ids.includes(id), id);
  }
  const rng = seeded(7);
  for (const id of ids) {
    if (["cronologia","crucigrama","sopa","memoria",
        "ahorcado-temas","palabra-dia","versos"].includes(id)) {
      continue;
    }
    const ronda = Quiz.juego10Ronda(id, rng);
    assert.ok(ronda.length >= 8, id + " rondas");
    for (const q of ronda) {
      assert.ok(q.enunciado && q.opciones.length >= 2, id);
      assert.ok(q.correcta >= 0 &&
        q.correcta < q.opciones.length, id + " correcta");
      assert.ok(q.explicacion, id + " explicación");
    }
  }
  const crono = Quiz.juego10Cronologia(seeded(3));
  assert.equal(new Set(crono.entradas.map((e) => e.ano)).size, 4);
  const cruci = Quiz.juego10Crucigrama(seeded(5));
  assert.ok(cruci.palabras.length >= 4 && cruci.rejilla.length);
  const sopa = Quiz.juego10Sopa(seeded(5));
  assert.ok(sopa.palabras.length >= 4);
  for (const p of sopa.palabras) {
    const letras = p.posiciones.map(([r, c]) =>
      sopa.rejilla[r][c]).join("");
    assert.equal(letras.toUpperCase(),
      p.palabra.toUpperCase().normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace("N\u0303", "Ñ"), "sopa esconde " + p.palabra);
  }
  const memoria = Quiz.juego10Memoria(seeded(9));
  assert.equal(memoria.cartas.length, 12);
  const versos = Quiz.juego10Versos(seeded(2));
  assert.equal(versos.versos.length, 4);
  const dia = Quiz.palabraLiterariaDelDia("2026-12-24");
  assert.equal(dia.palabra.length, 5);
  assert.deepEqual(
    Quiz.palabraLiterariaEstado(dia.palabra, dia.palabra),
    ["acierto","acierto","acierto","acierto","acierto"]);
});

test("apartado Oposiciones propio y ruta antigua viva", () => {
  assert.ok(app.includes('id:"oposiciones",name:"Oposiciones"'));
  assert.ok(app.includes(
    '{id:"oposiciones",name:"Oposiciones",emoji:"🎓"'));
  assert.ok(app.includes("38 módulos de los grupos"));
  assert.ok(app.includes('case"oposiciones":return oposicionesPage()'));
  assert.ok(app.includes("soloOposiciones:true"));
  assert.ok(quizSrc.includes("🎓 Oposiciones · Lengua y Literatura"));
  assert.ok(quizSrc.includes("La ruta antigua Juegos → Quiz → "));
  assert.ok(quizSrc.includes("Estudiar") &&
    quizSrc.includes("Practicar") &&
    quizSrc.includes("Progreso"));
  // La configuración de primarias no se toca.
  assert.ok(app.includes(
    'bottomNav:["home","calendar","advisor","finance"]'));
});

test("46 juegos generales: catálogo completo y jugable", () => {
  const juegos = Games._test.MAS_JUEGOS;
  assert.equal(juegos.length, 46);
  const nombres = juegos.map((j) => j.nombre).join(" | ");
  for (const nombre of ["2048","Buscaminas","Solitario",
      "Ajedrez contra la app","Damas","Parchís simplificado",
      "La oca","Serpientes y escaleras","Bloques que caen",
      "Snake","Pinball sencillo","Rompecabezas deslizable",
      "Colorear por números","Laberinto diario","Reflejos",
      "Conecta 4","Hundir la flota","Dominó","Bingo",
      "Ruleta de frases","Escalera de premios",
      "Piedra, papel o tijera","Yatzy de dados",
      "Póker de dados","Blackjack de puntos",
      "Memoria visual de colores","Atrapa la fruta",
      "Carrera esquivando","Pájaro entre tuberías",
      "Rompe ladrillos","Sopa de letras general",
      "Crucigrama diario","Kakuro","Nonogramas","Tangram",
      "Cubos de colores","Defensa de torres","Caza globos",
      "Piano guiado","Dibujo libre","Torre de Hanói",
      "Luces fuera","Caza números","Busca el tesoro",
      "Cadena de palabras","Busca la diferencia"]) {
    assert.ok(nombres.includes(nombre), nombre);
  }
  for (const juego of juegos) {
    const d = Games._test.MAS_INIT[juego.id]();
    const html = Games._test.MAS_RENDER[juego.id](d);
    assert.ok(html && html.length > 20, juego.id + " se dibuja");
  }
  assert.ok(Games._test.TABS.some((t) => t.id === "mas"));
  assert.ok(gamesSrc.includes("sin dinero real ni apuestas") ||
    gamesSrc.includes("Sin dinero real ni apuestas"));
  assert.ok(gamesSrc.includes("⏸️ Pausa") ||
    gamesSrc.includes("Pausa"));
  assert.equal(
    Games._test.masChessMoves(
      Games._test.MAS_INIT.ajedrez(), "w").length, 20,
    "ajedrez: 20 movimientos iniciales");
  const records = Games._test.masRecordsNormalizar({
    g2048: { partidas: 2, victorias: 1, mejor: 512 },
    inventado: { partidas: 9 }
  });
  assert.deepEqual(records, {
    g2048: { partidas: 2, victorias: 1, mejor: 512 }
  });
});

test("actualización desde test.147: datos ficticios intactos", () => {
  let antes = Quiz.normalizeStudyData(null);
  antes = Quiz.recordStudyAnswer(antes, 1, true,
    "2026-12-20T10:00:00.000Z");
  antes = Quiz.recordStudyAnswer(antes, 1, false,
    "2026-12-20T10:05:00.000Z");
  antes = Quiz.recordAhorcado(antes, true,
    "2026-12-20T11:00:00.000Z");
  const normalizado = Quiz.normalizeStudyData(
    JSON.parse(JSON.stringify(antes)));
  assert.equal(normalizado.temas[1].correct, 1);
  assert.equal(normalizado.temas[1].seen, 2);
  assert.equal(normalizado.simulacros.length, 0);
  assert.ok(Array.isArray(normalizado.glosarioSabidas));
  assert.equal(normalizado.ahorcado.ganadas, 1);
  assert.ok(!("rosco" in normalizado),
    "sin rosco previo no se inventa el campo");
  assert.ok(!("juegos10" in normalizado),
    "sin juegos previos no se inventa el campo");
  const conRosco = Quiz.recordRosco(normalizado,
    { ambito: "todos", aciertos: 20, fallos: 5,
      pendientes: 2, segundos: 240 }, "2026-12-24T20:00:00");
  assert.equal(conRosco.temas[1].correct, 1);
  assert.equal(conRosco.rosco.partidas, 1);
  assert.equal(conRosco.rosco.historial.length, 1);
  assert.ok(!JSON.stringify(conRosco.rosco)
    .includes("respuesta"), "nunca respuestas escritas");
  const conJuego = Quiz.recordJuego10(conRosco, "autor",
    8, 2, "2026-12-24T20:05:00");
  assert.equal(conJuego.juegos10.partidas, 1);
  assert.equal(conJuego.juegos10.porJuego.autor.mejor, 8);
  assert.equal(conJuego.rosco.partidas, 1);
  assert.equal(conJuego.temas[1].seen, 2);
});

test("versión, pins y notas de test.149", () => {
  assert.ok(app.includes('APP_BUILD="2.0.0-test.149"'));
  assert.match(sw, /mi-dia-2-0-v219/);
  for (const pin of ["app.js?v=175", "quiz.js?v=43",
      "styles.css?v=69", "games.js?v=6"]) {
    assert.ok(index.includes(pin), "index " + pin);
    assert.ok(sw.includes('"./' + pin + '"'), "sw " + pin);
  }
  assert.ok(release.includes("Build: 2.0.0-test.149"));
  assert.ok(release.includes("Apartado propio «Oposiciones»"));
  assert.ok(release.includes("Rosco de palabras"));
  assert.ok(release.includes("46 juegos generales"));
  assert.ok(app.includes("46 juegos generales nuevos"));
});
