"use strict";
(() => {
  const mappings = {
    HKQuantityTypeIdentifierStepCount: { key: "steps", label: "Pasos", unit: "pasos", mode: "sum" },
    HKQuantityTypeIdentifierDistanceWalkingRunning: { key: "distance", label: "Distancia caminando/corriendo", unit: "km", mode: "sum", convert: (v,u) => u === "m" ? v/1000 : u === "mi" ? v*1.609344 : v },
    HKQuantityTypeIdentifierHeartRate: { key: "heartRate", label: "Frecuencia cardiaca", unit: "lpm", mode: "average" },
    HKQuantityTypeIdentifierRestingHeartRate: { key: "restingHeartRate", label: "Frecuencia cardiaca en reposo", unit: "lpm", mode: "average" },
    HKQuantityTypeIdentifierActiveEnergyBurned: { key: "activeEnergy", label: "Energía activa", unit: "kcal", mode: "sum" },
    HKQuantityTypeIdentifierAppleExerciseTime: { key: "exercise", label: "Tiempo de ejercicio", unit: "min", mode: "sum" },
    HKQuantityTypeIdentifierFlightsClimbed: { key: "flights", label: "Pisos subidos", unit: "pisos", mode: "sum" },
    HKQuantityTypeIdentifierBodyMass: { key: "weight", label: "Peso", unit: "kg", mode: "last", convert: (v,u) => u === "lb" ? v*0.45359237 : v },
    HKQuantityTypeIdentifierOxygenSaturation: { key: "oxygen", label: "Saturación de oxígeno", unit: "%", mode: "average", convert: v => v*100 },
    HKQuantityTypeIdentifierRespiratoryRate: { key: "respiratory", label: "Frecuencia respiratoria", unit: "resp/min", mode: "average" }
  };

  const MAX_RECORDS = 1000000;
  const MAX_METRICS = 100000;

  function decodeXml(value) {
    return String(value || "").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  }

  function attributes(tag) {
    const result = {};
    const pattern = /([A-Za-z_][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let match;
    while ((match = pattern.exec(tag))) result[match[1]] = decodeXml(match[2] ?? match[3] ?? "");
    return result;
  }

  function localDate(value) {
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return "";
    return date.getFullYear()+"-"+String(date.getMonth()+1).padStart(2,"0")+"-"+String(date.getDate()).padStart(2,"0");
  }

  function addRecord(tag, buckets) {
    const a = attributes(tag), type = a.type || "";
    if (type === "HKCategoryTypeIdentifierSleepAnalysis") {
      if (!/Asleep/.test(a.value || "")) return false;
      const start = Date.parse(a.startDate || ""), end = Date.parse(a.endDate || "");
      if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return false;
      const date = localDate(a.startDate), value = (end-start)/60000;
      if (!date) return false;
      const key = date+"|sleep";
      const bucket = buckets.get(key) || { date, key:"sleep", label:"Sueño", unit:"min", mode:"sum", total:0, count:0, lastAt:0 };
      bucket.total += value; bucket.count++; buckets.set(key,bucket); return true;
    }
    const map = mappings[type];
    if (!map || !a.startDate) return false;
    let value = Number(a.value);
    if (!Number.isFinite(value)) return false;
    if (map.convert) value = map.convert(value, a.unit || "");
    if (!Number.isFinite(value) || value < 0) return false;
    const date = localDate(a.startDate);
    if (!date) return false;
    const key = date+"|"+map.key;
    const bucket = buckets.get(key) || { date, key:map.key, label:map.label, unit:map.unit, mode:map.mode, total:0, count:0, lastAt:0, lastValue:0 };
    if (map.mode === "last") {
      const timestamp = Date.parse(a.startDate) || 0;
      if (timestamp >= bucket.lastAt) { bucket.lastAt = timestamp; bucket.lastValue = value; }
    } else { bucket.total += value; bucket.count++; }
    buckets.set(key,bucket);
    return true;
  }

  async function parseAppleHealthExport(file) {
    if (!file || typeof file.stream !== "function" || !Number.isFinite(file.size)) throw new Error("Selecciona un archivo XML exportado desde Apple Salud.");
    if (file.size > 200*1024*1024) throw new Error("El archivo supera el límite de 200 MB para importación local.");
    const reader = file.stream().getReader(), decoder = new TextDecoder(), buckets = new Map();
    let buffer = "", processed = 0, finished = false;
    const consume = () => {
      const pattern = /<Record\b[^>]*\/>/g;
      let match, lastEnd = 0;
      while ((match = pattern.exec(buffer))) {
        if (addRecord(match[0], buckets)) { processed++; if (processed > MAX_RECORDS) throw new Error("El archivo contiene demasiados registros para importarlo con seguridad."); if (buckets.size > MAX_METRICS) throw new Error("El archivo genera demasiados resúmenes diarios para importarlo con seguridad."); }
        lastEnd = pattern.lastIndex;
      }
      if (lastEnd) buffer = buffer.slice(lastEnd);
      if (buffer.length > 2*1024*1024) throw new Error("El XML no tiene el formato esperado de Apple Salud.");
    };
    try {
      while (!finished) {
        const part = await reader.read();
        finished = part.done;
        if (part.value) buffer += decoder.decode(part.value, { stream: !finished });
        if (finished) buffer += decoder.decode();
        consume();
      }
    } finally {
      try { reader.releaseLock?.(); } catch {}
    }
    const metrics = [...buckets.values()].map(bucket => ({
      date: bucket.date,
      type: bucket.key,
      title: bucket.label,
      value: bucket.mode === "last" ? bucket.lastValue : bucket.mode === "average" ? bucket.total/bucket.count : bucket.total,
      unit: bucket.unit,
      samples: bucket.count
    })).filter(x => Number.isFinite(x.value)).sort((a,b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title,"es"));
    return { metrics, recordsProcessed: processed };
  }

  window.MiDiaHealthImport = Object.freeze({ parseAppleHealthExport });
})();
