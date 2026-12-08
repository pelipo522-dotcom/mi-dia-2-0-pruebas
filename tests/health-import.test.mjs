import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const source = await readFile(new URL("../health-import.js", import.meta.url), "utf8");
const window = {};
const context = { window, TextDecoder, TextEncoder, Uint8Array, Map, Date, Number, String, Error, Object, Array };
context.globalThis = context;
vm.runInNewContext(source, context, { filename: "health-import.js" });
const parser = window.MiDiaHealthImport;

function fileFromChunks(xml, chunkSize = 23) {
  const bytes = new TextEncoder().encode(xml);
  return {
    size: bytes.byteLength,
    stream() {
      let offset = 0;
      return { getReader() { return {
        async read() {
          if (offset >= bytes.length) return { done: true };
          const value = bytes.slice(offset, offset + chunkSize);
          offset += chunkSize;
          return { done: false, value };
        },
        releaseLock() {}
      }; } };
    }
  };
}

test("importa y agrega pasos, distancia, frecuencia cardiaca, energía, peso y sueño por día", async () => {
  const xml = `<?xml version="1.0"?><HealthData>
<Record type="HKQuantityTypeIdentifierStepCount" unit="count" value="1200" startDate="2026-12-08 08:00:00 +0100" endDate="2026-12-08 09:00:00 +0100"/>
<Record type="HKQuantityTypeIdentifierStepCount" unit="count" value="800" startDate="2026-12-08 12:00:00 +0100" endDate="2026-12-08 13:00:00 +0100"/>
<Record type="HKQuantityTypeIdentifierDistanceWalkingRunning" unit="m" value="2500" startDate="2026-12-08 08:00:00 +0100" endDate="2026-12-08 09:00:00 +0100"/>
<Record type="HKQuantityTypeIdentifierHeartRate" unit="count/min" value="80" startDate="2026-12-08 08:00:00 +0100" endDate="2026-12-08 08:01:00 +0100"/>
<Record type="HKQuantityTypeIdentifierHeartRate" unit="count/min" value="100" startDate="2026-12-08 09:00:00 +0100" endDate="2026-12-08 09:01:00 +0100"/>
<Record type="HKQuantityTypeIdentifierActiveEnergyBurned" unit="kcal" value="250" startDate="2026-12-08 08:00:00 +0100" endDate="2026-12-08 09:00:00 +0100"/>
<Record type="HKQuantityTypeIdentifierBodyMass" unit="lb" value="154.3235835" startDate="2026-12-08 07:00:00 +0100" endDate="2026-12-08 07:01:00 +0100"/>
<Record type="HKCategoryTypeIdentifierSleepAnalysis" value="HKCategoryValueSleepAnalysisAsleepCore" startDate="2026-12-07 23:00:00 +0100" endDate="2026-12-08 06:00:00 +0100"/>
<Record type="HKCategoryTypeIdentifierSleepAnalysis" value="HKCategoryValueSleepAnalysisAwake" startDate="2026-12-08 06:00:00 +0100" endDate="2026-12-08 06:10:00 +0100"/>
<Record type="HKQuantityTypeIdentifierUnsupported" unit="count" value="5" startDate="2026-12-08 10:00:00 +0100" endDate="2026-12-08 10:01:00 +0100"/>
</HealthData>`;
  const result = await parser.parseAppleHealthExport(fileFromChunks(xml));
  const get = key => result.metrics.find(x => x.type === key);
  assert.equal(get("steps").value, 2000);
  assert.equal(get("distance").value, 2.5);
  assert.equal(get("heartRate").value, 90);
  assert.equal(get("activeEnergy").value, 250);
  assert.ok(Math.abs(get("weight").value - 70) < 0.001);
  assert.equal(get("sleep").value, 420);
  assert.equal(result.recordsProcessed, 8);
});

test("el parser conserva registros XML divididos entre fragmentos y decodifica atributos", async () => {
  const xml = '<HealthData><Record type="HKQuantityTypeIdentifierStepCount" unit="count" value="42" sourceName="Salud &amp; reloj" startDate="2026-12-07 08:00:00 +0100" endDate="2026-12-07 08:01:00 +0100"/></HealthData>';
  const result = await parser.parseAppleHealthExport(fileFromChunks(xml, 7));
  assert.equal(result.metrics.length, 1);
  assert.equal(result.metrics[0].value, 42);
  assert.equal(result.metrics[0].date, "2026-12-07");
});

test("rechaza archivos no compatibles y exportaciones excesivamente grandes", async () => {
  await assert.rejects(() => parser.parseAppleHealthExport({ size: 10 }), /archivo XML/);
  await assert.rejects(() => parser.parseAppleHealthExport({ size: 201*1024*1024, stream() {} }), /200 MB/);
});

test("el importador establece límites de registros y resúmenes para evitar consumo descontrolado", async () => {
  assert.match(source, /MAX_RECORDS = 1000000/);
  assert.match(source, /MAX_METRICS = 100000/);
  assert.match(source, /demasiados registros para importarlo con seguridad/);
  assert.match(source, /demasiados resúmenes diarios para importarlo con seguridad/);
});
