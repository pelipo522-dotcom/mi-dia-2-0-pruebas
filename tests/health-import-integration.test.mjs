import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";

async function loadParser() {
  const source = await readFile(new URL("../health-import.js", import.meta.url), "utf8");
  const window = {};
  const context = { window, TextDecoder, Date, Map, Number, String, RegExp, Object, Array, Math, Error, Uint8Array };
  vm.runInNewContext(source, context, { filename: "health-import.js" });
  return window.MiDiaHealthImport;
}

function streamedFile(xml, chunkSize = 23) {
  const bytes = new TextEncoder().encode(xml);
  return {
    size: bytes.byteLength,
    stream() {
      let offset = 0;
      return { getReader() {
        return {
          async read() {
            if (offset >= bytes.length) return { done: true };
            const value = bytes.slice(offset, offset + chunkSize);
            offset += chunkSize;
            return { done: false, value };
          },
          releaseLock() {}
        };
      }};
    }
  };
}

test("el importador de Apple Salud agrupa métricas, convierte unidades y soporta etiquetas XML partidas entre bloques", async () => {
  const parser = await loadParser();
  const xml = `<?xml version="1.0"?><HealthData>
    <Record type="HKQuantityTypeIdentifierStepCount" value="1200" unit="count" startDate="2026-12-07 08:00:00 +0100" endDate="2026-12-07 09:00:00 +0100"/>
    <Record type="HKQuantityTypeIdentifierDistanceWalkingRunning" value="1500" unit="m" startDate="2026-12-07 09:00:00 +0100" endDate="2026-12-07 10:00:00 +0100"/>
    <Record type="HKQuantityTypeIdentifierHeartRate" value="70" unit="count/min" startDate="2026-12-07 10:00:00 +0100" endDate="2026-12-07 10:01:00 +0100"/>
    <Record type="HKQuantityTypeIdentifierHeartRate" value="90" unit="count/min" startDate="2026-12-07 11:00:00 +0100" endDate="2026-12-07 11:01:00 +0100"/>
    <Record type="HKQuantityTypeIdentifierBodyMass" value="154.3236" unit="lb" startDate="2026-12-07 12:00:00 +0100" endDate="2026-12-07 12:01:00 +0100"/>
    <Record type="HKQuantityTypeIdentifierOxygenSaturation" value="0.98" unit="%" startDate="2026-12-07 13:00:00 +0100" endDate="2026-12-07 13:01:00 +0100"/>
    <Record type="HKCategoryTypeIdentifierSleepAnalysis" value="HKCategoryValueSleepAnalysisAsleepCore" startDate="2026-12-06 23:00:00 +0100" endDate="2026-12-07 07:00:00 +0100"/>
    <Record type="HKQuantityTypeIdentifierUnknown" value="999" unit="x" startDate="2026-12-07 14:00:00 +0100" endDate="2026-12-07 14:01:00 +0100"/>
  </HealthData>`;
  const result = await parser.parseAppleHealthExport(streamedFile(xml, 19));
  assert.equal(result.recordsProcessed, 7);
  const metric = key => result.metrics.find(x => x.type === key);
  assert.equal(metric("steps").value, 1200);
  assert.equal(metric("distance").value, 1.5);
  assert.equal(metric("heartRate").value, 80);
  assert.ok(Math.abs(metric("weight").value - 70) < 0.01);
  assert.equal(metric("oxygen").value, 98);
  assert.equal(metric("sleep").value, 480);
  assert.ok(result.metrics.every(x => x.date === "2026-12-07" || x.type === "sleep"));
});

test("el importador rechaza archivos inválidos o demasiado grandes y descarta valores corruptos", async () => {
  const parser = await loadParser();
  await assert.rejects(() => parser.parseAppleHealthExport(null), /Selecciona un archivo XML/);
  await assert.rejects(() => parser.parseAppleHealthExport({ size: 200*1024*1024+1, stream() { throw new Error("no debe abrirse"); } }), /200 MB/);
  const xml = `<HealthData>
    <Record type="HKQuantityTypeIdentifierStepCount" value="NaN" unit="count" startDate="2026-12-07 08:00:00 +0100"/>
    <Record type="HKQuantityTypeIdentifierStepCount" value="-10" unit="count" startDate="2026-12-07 08:00:00 +0100"/>
    <Record type="HKQuantityTypeIdentifierStepCount" value="25" unit="count" startDate="fecha-invalida"/>
  </HealthData>`;
  const result = await parser.parseAppleHealthExport(streamedFile(xml));
  assert.equal(result.recordsProcessed, 0);
  assert.equal(result.metrics.length, 0);
});
