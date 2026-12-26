import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const app = await readFile(new URL("../app.js", import.meta.url), "utf8");
const index = await readFile(new URL("../index.html", import.meta.url), "utf8");
const sw = await readFile(new URL("../sw.js", import.meta.url), "utf8");
const preview = await readFile(new URL("../preview-release.txt", import.meta.url), "utf8");
const start = app.indexOf("/* BOVEDA153-START"), end = app.indexOf("/* BOVEDA153-END */");
assert.ok(start >= 0 && end > start);
const ctx = { crypto, TextEncoder };
vm.runInNewContext(app.slice(start, end) +
  "\n;globalThis.generatePassword=generatePassword;globalThis.wifiPayload=wifiPayload;" +
  "globalThis.qrEncode=qrEncode;globalThis.qrSvg=qrSvg;", ctx);

test("153 Generador: longitud, símbolos y clases garantizadas", () => {
  for (let i = 0; i < 50; i++) {
    const p = ctx.generatePassword({ length: 20, symbols: true });
    assert.equal(p.length, 20);
    assert.match(p, /[a-z]/); assert.match(p, /[A-Z]/); assert.match(p, /[0-9]/);
    assert.match(p, /[!@#$%&*+\-_=?.]/);
    assert.ok(!/[lIO01]/.test(p), "Sin caracteres ambiguos");
  }
  const noSym = ctx.generatePassword({ length: 12, symbols: false });
  assert.equal(noSym.length, 12);
  assert.ok(!/[^A-Za-z0-9]/.test(noSym));
});

test("153 Wifi: payload estándar con escape", () => {
  assert.equal(ctx.wifiPayload("Casa;Ficticia", 'clave:de,prueba"1', "WPA", false),
    'WIFI:T:WPA;S:Casa\\;Ficticia;P:clave\\:de\\,prueba\\"1;;');
  assert.equal(ctx.wifiPayload("Abierta", "", "nopass", true),
    "WIFI:T:nopass;S:Abierta;H:true;;");
});

test("153 QR local: estructura, versiones y SVG", () => {
  const small = ctx.qrEncode("WIFI:T:WPA;S:Casa;P:corta1;;");
  assert.equal(small.size, small.version * 4 + 17);
  // Patrón buscador superior izquierdo
  assert.equal(small.modules[0].slice(0, 7).join(","), "true,true,true,true,true,true,true");
  assert.equal(small.modules[1][1], false);
  assert.equal(small.modules[3][3], true);
  const big = ctx.qrEncode(ctx.wifiPayload(
    "RedConNombreExtraordinariamenteLargoFicticioParaProbarVersionSiete",
    "ClaveExtraordinariamenteLargaDePrueba1234567890!@#$%&*+-_=?.", "WPA", false));
  assert.ok(big.version >= 7, "Versión con información de versión");
  assert.throws(() => ctx.qrEncode("x".repeat(300)), /demasiado largo/);
  const svg = ctx.qrSvg("WIFI:T:WPA;S:Casa;P:corta1;;", 7);
  assert.ok(svg.startsWith("<svg") && svg.includes('aria-label="Código QR"'));
});

test("153 Bóveda: subapartados, guardado cifrado y pins", () => {
  assert.ok(app.includes("vaultExtrasHtml()"));
  assert.ok(app.includes('data-vault-form="generator-save"'));
  assert.ok(app.includes('data-vault-form="wifi"'));
  assert.ok(app.includes("¿De dónde es o para qué es?"));
  assert.ok(app.includes('kind:"wifi"') && app.includes('kind:"password"'));
  assert.ok(app.includes("savePrivateVaultEntry"), "Reutiliza el almacén cifrado de la bóveda");
  assert.ok(app.includes("quien escanea el QR puede ver la clave"));
  assert.ok(app.includes('vaultGenPassword="";vaultQrId=null'), "Bloquear limpia generada y QR");
  assert.ok(app.includes('APP_BUILD="2.0.0-test.156"'));
  assert.ok(index.includes("app.js?v=182"));
  assert.ok(sw.includes('"mi-dia-2-0-v226"'));
  assert.ok(preview.includes("Build: 2.0.0-test.156"));
});
