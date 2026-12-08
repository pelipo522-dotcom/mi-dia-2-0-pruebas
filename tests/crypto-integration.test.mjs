import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { webcrypto } from "node:crypto";

const source = await readFile(new URL("../crypto.js", import.meta.url), "utf8");
const context = {
  window: {},
  crypto: webcrypto,
  TextEncoder,
  TextDecoder,
  Uint8Array,
  ArrayBuffer,
  Blob,
  btoa: value => Buffer.from(value, "binary").toString("base64"),
  atob: value => Buffer.from(value, "base64").toString("binary")
};
context.globalThis = context;
vm.runInNewContext(source, context, { filename: "crypto.js" });
const C = context.window.MiDiaCrypto;

test("Web Crypto cifra y descifra datos JSON Unicode con integridad", async () => {
  const key = await C.createDataKey();
  const original = { title: "Mi Día", notes: "Málaga · Fátima · ñáé", values: [1, true, null] };
  const envelope = await C.encryptJson(key, original);
  assert.equal(JSON.stringify(await C.decryptJson(key, envelope)), JSON.stringify(original));
});

test("la clave de datos se envuelve y recupera con contraseña maestra", async () => {
  const key = await C.createDataKey();
  const wrapped = await C.wrapDataKey(key, "contraseña robusta de prueba 2026");
  const restored = await C.unwrapDataKey(wrapped, "contraseña robusta de prueba 2026");
  const envelope = await C.encryptJson(key, { ok: true });
  assert.equal(JSON.stringify(await C.decryptJson(restored, envelope)), JSON.stringify({ ok: true }));
});

test("una contraseña incorrecta no permite recuperar la clave", async () => {
  const key = await C.createDataKey();
  const wrapped = await C.wrapDataKey(key, "contraseña correcta 123");
  await assert.rejects(() => C.unwrapDataKey(wrapped, "contraseña incorrecta 123"), /Contraseña incorrecta|clave dañada/);
});

test("el cifrado rechaza cambios del ciphertext y contextos AAD diferentes", async () => {
  const key = await C.createDataKey();
  const envelope = await C.encryptBytes(key, new Uint8Array([1, 2, 3, 4]), "attachment-bytes", "archivo-1");
  const changed = { ...envelope, ciphertext: C.toBase64(Uint8Array.from(C.fromBase64(envelope.ciphertext), (x, i) => i === 0 ? x ^ 1 : x)) };
  await assert.rejects(() => C.decryptBytes(key, changed, "attachment-bytes", "archivo-1"));
  await assert.rejects(() => C.decryptBytes(key, envelope, "attachment-bytes", "archivo-2"));
});

test("cada cifrado genera un IV distinto", async () => {
  const key = await C.createDataKey();
  const a = await C.encryptJson(key, { same: true });
  const b = await C.encryptJson(key, { same: true });
  assert.notEqual(a.iv, b.iv);
});

test("el formato rechaza Base64 inválido y contraseñas demasiado cortas", async () => {
  assert.throws(() => C.fromBase64("%%%"));
  const key = await C.createDataKey();
  await assert.rejects(() => C.wrapDataKey(key, "corta"), /al menos 12 caracteres/);
});


test("la bóveda utiliza una clave distinta de la clave principal de Mi Día", async () => {
  const mainKey = await C.createDataKey();
  const vaultKey = await C.createDataKey();
  const entry = { id: "vault-item-01", title: "Correo", username: "usuario@example.test", secret: "secreto de prueba" };
  const envelope = await C.encryptJson(vaultKey, entry, "private-vault-entry", entry.id);
  assert.equal(JSON.stringify(await C.decryptJson(vaultKey, envelope, "private-vault-entry", entry.id)), JSON.stringify(entry));
  await assert.rejects(() => C.decryptJson(mainKey, envelope, "private-vault-entry", entry.id));
});

test("una entrada de bóveda no puede descifrarse cambiando su identificador asociado", async () => {
  const key = await C.createDataKey();
  const envelope = await C.encryptJson(key, { id: "secret-1", title: "Acceso" }, "private-vault-entry", "secret-1");
  await assert.rejects(() => C.decryptJson(key, envelope, "private-vault-entry", "secret-2"));
});

test("el sobre cifrado de una entrada no expone nombre, usuario ni secreto", async () => {
  const key = await C.createDataKey();
  const entry = { id: "secret-3", title: "Banco", username: "cliente", secret: "clave privada", notes: "dato reservado" };
  const envelope = await C.encryptJson(key, entry, "private-vault-entry", entry.id);
  const serialized = JSON.stringify(envelope);
  for (const value of [entry.title, entry.username, entry.secret, entry.notes]) assert.equal(serialized.includes(value), false);
});

test("la contraseña propia de la bóveda envuelve y recupera solo su clave independiente", async () => {
  const vaultKey = await C.createDataKey();
  const wrapped = await C.wrapDataKey(vaultKey, "frase privada exclusiva para bóveda 2026");
  const restored = await C.unwrapDataKey(wrapped, "frase privada exclusiva para bóveda 2026");
  const envelope = await C.encryptJson(vaultKey, { secret: "solo bóveda" }, "private-vault-entry", "entry-1");
  assert.equal(JSON.stringify(await C.decryptJson(restored, envelope, "private-vault-entry", "entry-1")), JSON.stringify({ secret: "solo bóveda" }));
  await assert.rejects(() => C.unwrapDataKey(wrapped, "otra contraseña distinta para probar 2026"));
});
