/* Auditoría completa de test.146 (test.147): regresiones de lo hallado.
   1) El borrado total no alcanzaba las posiciones de escucha de
      oposiciones (claves mi-dia-quiz-audio-temaN) ni el circuito de
      reintento de noticias: sobrevivían sin cifrar al «borrar todo».
   2) La declaración de privacidad no declaraba esos dos guardados sin
      cifrar (Ajustes ni la nota de Quiz).
   3) Texto de ayuda de adjuntos de Cursos a 10 px, bajo el mínimo 11. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const read = (name) => readFileSync(new URL("../" + name, import.meta.url), "utf8");
const app = read("app.js");
const quiz = read("quiz.js");
const courses = read("courses.js");
const index = read("index.html");
const sw = read("sw.js");
const release = read("preview-release.txt");

test("borrado total barre las posiciones de escucha por prefijo y el circuito de noticias", () => {
  assert.ok(app.includes('"mi-todo-news-circuit-v1"'), "el circuito de noticias debe estar en la lista de borrado");
  assert.match(app, /startsWith\("mi-dia-quiz-audio-tema"\)/, "debe barrer las claves de audio por tema");
  assert.match(app, /audioKeys\.push\(k\)/, "recoge primero las claves (borrar al iterar saltaría claves)");
  assert.match(app, /for\(const k of audioKeys\)localStorage\.removeItem\(k\)/);
  // La clave que genera quiz.js es exactamente ese prefijo + número.
  assert.ok(quiz.includes('"mi-dia-quiz-audio-tema" + Number(numero)'));
  assert.ok(quiz.includes('"mi-dia-quiz-audio-tema1"'));
});

test("privacidad declara los guardados sin cifrar reales", () => {
  assert.ok(app.includes("la posición de escucha de cada tema de oposiciones (tema, apartado, fragmento, velocidad y voz elegida)"));
  assert.ok(app.includes("los contadores técnicos de reintento de noticias"));
  assert.ok(quiz.includes("las mejores puntuaciones y la posición de escucha de cada tema se guardan sin cifrar en este dispositivo"));
});

test("ningún texto en línea baja de 11 px", () => {
  const root = new URL("../", import.meta.url);
  for (const name of readdirSync(root)) {
    if (!name.endsWith(".js") && name !== "index.html") continue;
    const src = read(name);
    for (const m of src.matchAll(/font-size:\s*([0-9.]+)px/g)) {
      assert.ok(Number(m[1]) >= 11, name + " tiene font-size " + m[1] + "px");
    }
  }
  assert.ok(courses.includes("font-size:11px;line-height:1.5\\\">PDF o fotos"));
});

test("versión test.155, SW v225 y pins coherentes", () => {
  assert.ok(app.includes('APP_BUILD="2.0.0-test.155"'));
  assert.match(sw, /mi-dia-2-0-v225/);
  for (const pin of ["app.js?v=181", "courses.js?v=6", "quiz.js?v=43"]) {
    assert.ok(index.includes(pin), "index pin " + pin);
    assert.ok(sw.includes('"./' + pin + '"'), "sw pin " + pin);
  }
  assert.ok(release.startsWith("Mi Todo — preview-release\nFecha: 2026-12-26\nBuild: 2.0.0-test.155\nRama: mi-dia-2-0"));
  assert.ok(release.includes("Service Worker actualizado a v225"));
  assert.ok(release.includes("actualización desde test.146"));
});
