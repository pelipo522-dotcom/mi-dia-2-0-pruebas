/* Pruebas polish107 · Santoral completo: un santo para cada día del año.
   Petición de Josemi: «Que en santoral, aparezca el nombre del santo de
   ese día, los 365 o 366 días». Se extrae el calendario local de app.js
   (bloque saintsCalendar) y la función saint() del widget de Inicio, y se
   comprueba programáticamente que no falta ningún día, incluido el
   29 de febrero de los años bisiestos. Solo fechas ficticias. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const app = await readFile(new URL("../app.js", import.meta.url), "utf8");

const block = app.match(
  /const saintsCalendar=\[[\s\S]*?\]\.map\(\(\[date,names\]\)=>\(\{date,names\}\)\);/
);
assert.ok(block, "bloque saintsCalendar no encontrado en app.js");
const saintFn = app.match(/^function saint\(\).*$/m);
assert.ok(saintFn, "función saint() no encontrada en app.js");

// Ejecuta solo el calendario y la función del widget, sin cargar la app.
const { saintsCalendar, saint } = new Function(
  block[0] + "\n" + saintFn[0] + "\nreturn { saintsCalendar, saint };"
)();

const keyOf = (d) =>
  String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");

// Las 366 claves posibles: un año bisiesto ficticio día a día.
function leapYearKeys(year = 2028) {
  const keys = [];
  for (let d = new Date(year, 0, 1); d.getFullYear() === year; d.setDate(d.getDate() + 1)) {
    keys.push(keyOf(d));
  }
  return keys;
}

test("santoral: los 366 días del año tienen santo, sin huecos", () => {
  const expected = leapYearKeys();
  assert.equal(expected.length, 366);
  assert.ok(expected.includes("02-29"), "el año bisiesto incluye el 29-02");
  assert.equal(saintsCalendar.length, 366, "366 entradas en el calendario local");
  assert.deepEqual(
    saintsCalendar.map((x) => x.date),
    expected,
    "una entrada por día, en orden, de 01-01 a 12-31 pasando por 02-29"
  );
});

test("santoral: sin claves duplicadas ni fechas imposibles", () => {
  const dates = saintsCalendar.map((x) => x.date);
  assert.equal(new Set(dates).size, dates.length, "ninguna fecha repetida");
  const daysInMonth = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  for (const date of dates) {
    assert.match(date, /^\d\d-\d\d$/, date);
    const [month, day] = date.split("-").map(Number);
    assert.ok(month >= 1 && month <= 12, date + ": mes imposible");
    assert.ok(day >= 1 && day <= daysInMonth[month - 1], date + ": día imposible");
  }
  for (const impossible of ["02-30", "04-31", "06-31", "09-31", "11-31", "13-01", "00-10"]) {
    assert.ok(!dates.includes(impossible), impossible + " no debe existir");
  }
});

test("santoral: cada día tiene al menos un nombre no vacío, el principal primero", () => {
  for (const { date, names } of saintsCalendar) {
    assert.equal(typeof names, "string", date);
    const parts = names.split(";").map((s) => s.trim());
    assert.ok(parts.length >= 1 && parts[0].length > 2, date + ": principal vacío");
    assert.ok(parts.every((s) => s.length > 2), date + ": nombre vacío en «" + names + "»");
  }
});

test("widget de Inicio: saint() devuelve nombre para cualquier fecha ficticia", () => {
  // 29 de febrero bisiesto y 28 de febrero no bisiesto: días distintos.
  assert.match(saint(new Date(2028, 1, 29)), /San Osvaldo de Worcester/);
  assert.match(saint(new Date(2027, 1, 28)), /San Román de Condat/);
  assert.match(saint(new Date(2028, 1, 28)), /San Román de Condat/);
  // Fechas ficticias cualesquiera, también de días antes vacíos.
  assert.match(saint(new Date(2031, 6, 7)), /San Fermín/);
  assert.match(saint(new Date(2030, 11, 18)), /Nuestra Señora de la Esperanza/);
  assert.match(saint(new Date(2029, 0, 30)), /Santa Martina/);
  // Sin argumento sigue siendo el santo de hoy, nunca el texto de reserva.
  const hoy = saint();
  assert.ok(hoy.trim().length > 2);
  assert.notEqual(hoy, "Consulta el santoral por fecha o nombre");
});

test("widget de Inicio: ningún día de un año bisiesto ni de uno común queda vacío", () => {
  for (const year of [2027, 2028]) {
    let days = 0;
    for (let d = new Date(year, 0, 1); d.getFullYear() === year; d.setDate(d.getDate() + 1)) {
      days += 1;
      const name = saint(new Date(d));
      assert.ok(name.trim().length > 2, year + " " + keyOf(d) + " sin santo");
      assert.notEqual(name, "Consulta el santoral por fecha o nombre", keyOf(d));
    }
    assert.equal(days, year === 2028 ? 366 : 365);
  }
});

test("santoral: principales habituales en España en días clave", () => {
  const byDate = new Map(saintsCalendar.map((x) => [x.date, x.names]));
  const principal = (date) => byDate.get(date).split(";")[0].trim();
  assert.equal(principal("02-01"), "Santa Brígida de Irlanda");
  assert.equal(principal("02-29"), "San Osvaldo de Worcester");
  assert.equal(principal("03-02"), "Santa Ángela de la Cruz");
  assert.equal(principal("04-05"), "San Vicente Ferrer");
  assert.equal(principal("05-12"), "San Pancracio");
  assert.equal(principal("07-07"), "San Fermín");
  assert.equal(principal("07-25"), "Santiago Apóstol");
  assert.equal(principal("08-16"), "San Roque");
  assert.equal(principal("09-24"), "Nuestra Señora de la Merced");
  assert.equal(principal("10-12"), "Nuestra Señora del Pilar");
  assert.equal(principal("11-13"), "San Diego de Alcalá");
  assert.equal(principal("12-04"), "Santa Bárbara");
  assert.equal(principal("12-08"), "Inmaculada Concepción");
  assert.equal(principal("12-18"), "Nuestra Señora de la Esperanza (la O)");
});

test("santoral: el módulo declara el criterio y sigue siendo local", () => {
  assert.ok(app.includes(
    "Santoral católico habitual en España; cuando hay varios, se muestra primero el principal"
  ));
  assert.ok(app.includes("una por cada día del año (incluido el 29 de febrero)"));
  assert.ok(app.includes("no un calendario exhaustivo ni oficial"));
  assert.match(app, /[Nn]o sustituye al calendario litúrgico oficial ni al Martirologio Romano/);
  assert.doesNotMatch(app, /fetch\([^)]*saint|fetch\([^)]*santoral/i);
});
