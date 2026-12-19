function plural(n,sing,plur){return Number(n)===1?sing:plur}
// Mi Todo · Calendario y recordatorios (reminders.js v2)
// Llevar eventos deportivos, tareas, avisos y turnos a Apple Calendar
// mediante un archivo .ics generado en el dispositivo, y avisos dentro
// de la propia app (tarjeta «Hoy y próximos avisos» + notificaciones
// locales mientras la app está abierta).
//
// HONESTIDAD: una PWA sin servidor NO puede avisar por sí sola con la
// app cerrada ni ofrecer una suscripción en vivo (webcal). Por eso el
// archivo .ics es una foto de los datos en el momento de exportarlo y
// los avisos con la app cerrada llegan a través de Apple Calendar, una
// vez importado el archivo. Al volver a exportar e importar, Apple
// Calendar actualiza los eventos existentes porque cada uno conserva
// su identificador único (UID); no se duplican.
//
// Todo es local y privado (LOPD): nada sale de este dispositivo.

(function () {
  "use strict";

  var TZID = "Europe/Madrid";
  var FILENAME = "mi-todo-calendario.ics";
  var DEFAULT_PREFS = { tasks: true, events: true, shifts: true, lessons: true, sports: true, alarmMinutes: 60, days: 30 };

  function isObject(x) { return x !== null && typeof x === "object"; }
  function arr(x) { return Array.isArray(x) ? x : []; }
  function escHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function pad(n) { return String(n).padStart(2, "0"); }
  function keyDate(d) {
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }
  function todayKey() { return keyDate(new Date()); }
  function addDays(key, days) {
    var d = new Date(key + "T12:00:00");
    d.setDate(d.getDate() + days);
    return keyDate(d);
  }
  function isDateKey(v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")); }
  // Fecha real del calendario (rechaza «2026-02-30»): un .ics con una
  // fecha imposible lo rechaza Apple Calendar entero, sin decir cuál.
  function isRealDateKey(v) {
    if (!isDateKey(v)) return false;
    var p = String(v).split("-").map(Number);
    var d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    return d.getUTCFullYear() === p[0] && d.getUTCMonth() === p[1] - 1 && d.getUTCDate() === p[2];
  }
  // Hora «HH:MM» válida o "" (acepta «9:05» y segundos, que se recortan).
  function normTime(v) {
    var m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(String(v || "").trim());
    if (!m) return "";
    var hh = Number(m[1]), mm = Number(m[2]);
    if (hh > 23 || mm > 59) return "";
    return pad(hh) + ":" + pad(mm);
  }
  function fmtDay(key) {
    var d = new Date(key + "T12:00:00");
    if (Number.isNaN(d.getTime())) return String(key || "");
    return d.toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" });
  }
  function uidFor(kind, id) {
    var raw = String(id || "").trim();
    if (!raw) raw = kind + "-" + Math.random().toString(36).slice(2);
    return kind + "-" + raw.replace(/[^A-Za-z0-9._-]/g, "-") + "@mi-dia";
  }

  // ---------- Recogida de elementos ----------
  // data: objeto de datos de la app (tasks, events, shifts, lessons,
  // sports, settings.sportsHub.cache con los partidos consultados).
  // opts: {tasks, events, shifts, lessons, sports, from, to} con
  // from/to como fechas AAAA-MM-DD inclusivas.
  function collectItems(data, opts) {
    var o = opts || {};
    var from = isDateKey(o.from) ? o.from : todayKey();
    var to = isDateKey(o.to) ? o.to : addDays(from, 30);
    var out = [];
    var seen = {};
    function push(item) {
      if (!item || !isRealDateKey(item.date)) return;
      if (item.date > to) return;
      if (item.date < from) {
        // Un elemento que se repite y empezó antes del periodo sigue
        // teniendo ocurrencias dentro: se exporta con su RRULE (o con
        // ocurrencias acotadas) en vez de desaparecer de Apple
        // Calendar. Solo se excluye si su repetición ya terminó.
        var repeating = Boolean(repeatKindOf(item)) ||
          (item.repeat && String(item.repeat) !== "No se repite");
        if (!repeating) return;
        if (isRealDateKey(item.repeatUntil) && item.repeatUntil < from) return;
      }
      if (seen[item.uid]) return;
      seen[item.uid] = true;
      item.exportFrom = from;
      out.push(item);
    }
    function base(kind, x, title) {
      return {
        uid: uidFor(kind, x.id),
        kind: kind,
        title: String(title || x.title || "").trim() || "Elemento de Mi Todo",
        date: x.date,
        endDate: x.endDate || "",
        startTime: x.startTime || x.time || "",
        endTime: x.endTime || "",
        place: x.place || x.venue || "",
        notes: x.notes || "",
        reminderAt: x.reminderAt || "",
        // Repetición (tasks/events): viaja al .ics como RRULE; ver
        // recurrenceLines. repeatUntil no existe hoy en el formulario,
        // pero si un dato importado lo trae, se respeta como UNTIL.
        repeat: x.repeat || "",
        repeatUntil: x.repeatUntil || x.repeatEnd || "",
        repeatAnchorDay: x.repeatAnchorDay || "",
        utcStart: "",
        durationMinutes: 0
      };
    }

    if (o.tasks !== false) {
      var taskItems = [];
      arr(data && data.tasks).forEach(function (x) {
        if (!x || x.done || !isDateKey(x.date)) return;
        var item = base("task", x);
        item.notes = [x.category ? "Categoría: " + x.category : "", x.priority ? "Prioridad: " + x.priority : "", x.notes || ""].filter(Boolean).join(" · ");
        taskItems.push(item);
      });
      // Una tarea repetida puede existir dos veces: la origen (vencida,
      // sin completar) y la ocurrencia vigente que genera scheduling.js
      // (id «rec-<origen>-<fecha>»). Exportar ambas con RRULE duplicaría
      // la serie en Apple Calendar: se queda la ocurrencia vigente (la
      // de fecha más tardía de cada origen) y la origen se omite.
      var originOf = function (item) {
        var m = /^task-rec-(.+)-\d{4}-\d{2}-\d{2}@mi-dia$/.exec(item.uid);
        return m ? "task-" + m[1] + "@mi-dia" : "";
      };
      var latestRecByOrigin = {};
      taskItems.forEach(function (item) {
        var origin = originOf(item);
        if (!origin) return;
        if (!latestRecByOrigin[origin] || item.date > latestRecByOrigin[origin].date) {
          latestRecByOrigin[origin] = item;
        }
      });
      taskItems.forEach(function (item) {
        var origin = originOf(item);
        if (origin && latestRecByOrigin[origin] !== item) return;
        if (!origin && latestRecByOrigin[item.uid]) return;
        push(item);
      });
    }
    if (o.events !== false) {
      arr(data && data.events).forEach(function (x) {
        if (!x || !isDateKey(x.date)) return;
        var item = base("event", x);
        item.notes = [x.category ? "Categoría: " + x.category : "", x.notes || ""].filter(Boolean).join(" · ");
        push(item);
      });
    }
    if (o.shifts !== false) {
      arr(data && data.shifts).forEach(function (x) {
        if (!x || !isDateKey(x.date)) return;
        var item = base("shift", x);
        item.title = String(x.title || "").trim() || ("Turno · " + (x.kind || "Trabajo"));
        item.notes = [x.kind ? "Tipo: " + x.kind : "", x.notes || ""].filter(Boolean).join(" · ");
        push(item);
      });
    }
    if (o.lessons !== false) {
      arr(data && data.lessons).forEach(function (x) {
        if (!x || !isDateKey(x.date) || x.status === "Cancelada") return;
        var item = base("lesson", x);
        var mins = Number(x.duration) || 60;
        item.durationMinutes = mins;
        if (item.startTime && !item.endTime) {
          var parts = item.startTime.split(":").map(Number);
          if (parts.length === 2 && parts.every(Number.isFinite)) {
            var total = parts[0] * 60 + parts[1] + mins;
            item.endTime = pad(Math.floor(total / 60) % 24) + ":" + pad(total % 60);
          }
        }
        item.notes = [x.subject ? "Asignatura: " + x.subject : "", x.topic ? "Contenido: " + x.topic : "", x.notes || ""].filter(Boolean).join(" · ");
        push(item);
      });
    }
    if (o.sports !== false) {
      // Partidos y eventos guardados a mano en Deportes.
      arr(data && data.sports).forEach(function (x) {
        if (!x || !isDateKey(x.date) || x.status === "Cancelado") return;
        if (x.status === "Finalizado") return;
        var item = base("sport", x);
        var teams = [x.homeTeam, x.awayTeam].filter(Boolean).join(" vs ");
        item.title = String(x.title || "").trim() || teams || "Partido";
        item.notes = [x.competition || "", x.result ? "Resultado: " + x.result : "", x.notes || ""].filter(Boolean).join(" · ");
        push(item);
      });
      // Partidos consultados en Deportes (caché en settings.sportsHub).
      // Solo futuros y programados: la caché no guarda importes ni
      // resultados definitivos, solo el calendario consultado.
      var cache = (data && data.settings && data.settings.sportsHub && data.settings.sportsHub.cache) || {};
      Object.keys(cache).forEach(function (key) {
        arr(cache[key] && cache[key].events).forEach(function (e) {
          if (!e || e.error || !e.date) return;
          var d = new Date(e.date);
          if (!Number.isFinite(d.getTime())) return;
          var status = String(e.status || "");
          if (/final|fini|complet|cancel|aplaz|postpon|suspend|ended/i.test(status)) return;
          var day = keyDate(d);
          if (day < from || day > to) return;
          var item = {
            uid: uidFor("sport", e.id || (e.title + "|" + e.date)),
            kind: "sport",
            title: String(e.title || "Partido").trim(),
            date: day,
            endDate: "",
            startTime: "",
            endTime: "",
            place: [e.venue, e.city].filter(Boolean).join(" · "),
            notes: [e.competition || "", e.source ? "Fuente: " + e.source : ""].filter(Boolean).join(" · "),
            reminderAt: "",
            utcStart: d.toISOString(),
            durationMinutes: 120
          };
          push(item);
        });
      });
    }

    out.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      var ta = a.startTime || "99:99", tb = b.startTime || "99:99";
      if (ta !== tb) return ta < tb ? -1 : 1;
      return a.title.localeCompare(b.title, "es-ES");
    });
    return out;
  }

  // ---------- Construcción del .ics ----------
  function escapeIcs(value) {
    return String(value == null ? "" : value)
      .replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,")
      .replace(/\r?\n/g, "\\n");
  }
  function byteLength(s) {
    if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(s).length;
    return String(s).length;
  }
  function foldIcsLine(line) {
    // RFC 5545: líneas de máximo 75 octetos, continuación con CRLF + espacio.
    if (byteLength(line) <= 75) return line;
    var out = "", current = "";
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (byteLength(current + ch) > 75) { out += current + "\r\n "; current = ch; }
      else current += ch;
    }
    return out + current;
  }
  function icsDateTimeLocal(dateKey, time) {
    return dateKey.replace(/-/g, "") + "T" + String(time || "00:00").replace(":", "") + "00";
  }
  function icsDateTimeUtc(date) {
    return date.getUTCFullYear() + pad(date.getUTCMonth() + 1) + pad(date.getUTCDate()) +
      "T" + pad(date.getUTCHours()) + pad(date.getUTCMinutes()) + pad(date.getUTCSeconds()) + "Z";
  }
  function kindLabel(kind) {
    return { task: "Tarea", event: "Evento", shift: "Turno", lesson: "Clase particular", sport: "Deporte" }[kind] || "Mi Todo";
  }

  // ---------- Repetición en el .ics (RRULE) ----------
  // Modelo existente (scheduling.js / formulario): repeat es
  // «No se repite» | «Diaria» | «Semanal» | «Mensual», sin fecha de
  // fin; la mensual conserva el día ancla recortando en meses cortos
  // (31 ene -> 28 feb -> 31 mar). Se acepta además «Anual» y un
  // repeatUntil importado, aunque el formulario no los ofrezca hoy.
  var REPEAT_FREQ = { "Diaria": "DAILY", "Semanal": "WEEKLY", "Mensual": "MONTHLY", "Anual": "YEARLY",
    "daily": "DAILY", "weekly": "WEEKLY", "monthly": "MONTHLY", "yearly": "YEARLY" };
  var REPEAT_LABEL = { DAILY: "cada día", WEEKLY: "cada semana", MONTHLY: "cada mes", YEARLY: "cada año" };
  function repeatKindOf(item) {
    return REPEAT_FREQ[String((item && item.repeat) || "").trim()] || "";
  }
  function monthlyAnchorOf(item) {
    var n = Number(item && item.repeatAnchorDay) || Number(String((item && item.date) || "").slice(8, 10));
    return Number.isInteger(n) && n >= 1 && n <= 31 ? n : 0;
  }
  // Desfase de Europe/Madrid (ms) en un instante, para expresar el
  // UNTIL en UTC como exige RFC 5545 cuando DTSTART lleva TZID.
  function madridOffsetMs(utcMs) {
    try {
      var parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: TZID, year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false
      }).formatToParts(new Date(utcMs));
      var get = function (type) {
        var p = parts.filter(function (x) { return x.type === type; })[0];
        return Number(p && p.value);
      };
      var asUtc = Date.UTC(get("year"), get("month") - 1, get("day"),
        get("hour") % 24, get("minute"), get("second"));
      return asUtc - Math.floor(utcMs / 1000) * 1000;
    } catch (e) { return 3600000; }
  }
  // UNTIL inclusivo del día repeatUntil: para todo el día, la fecha;
  // con hora, el fin de ese día en Madrid expresado en UTC.
  function untilValue(item, allDay) {
    if (!isRealDateKey(item.repeatUntil)) return "";
    if (allDay) return item.repeatUntil.replace(/-/g, "");
    var p = item.repeatUntil.split("-").map(Number);
    var guess = Date.UTC(p[0], p[1] - 1, p[2], 23, 59, 59);
    return icsDateTimeUtc(new Date(guess - madridOffsetMs(guess)));
  }
  // Ocurrencias mensuales con recorte al último día (semántica de la
  // app) desde `fromKey` (o la fecha del elemento) durante un año o
  // hasta repeatUntil. Solo para anclas 29/30, que RRULE no puede
  // expresar: BYMONTHDAY=30 se saltaría febrero en Apple Calendar y
  // BYMONTHDAY=-1 daría el 31 en meses largos; ninguna coincide con
  // «30 ene -> 28 feb -> 30 mar». Con ancla 31 sí hay equivalencia
  // exacta: BYMONTHDAY=-1 (último día) es justo lo que hace la app.
  function boundedMonthlyDates(item) {
    var anchor = monthlyAnchorOf(item);
    var startKey = item.date;
    var fromKey = isRealDateKey(item.exportFrom) && item.exportFrom > startKey
      ? item.exportFrom : startKey;
    var limitKey = addDays(fromKey, 366);
    if (isRealDateKey(item.repeatUntil) && item.repeatUntil < limitKey) {
      limitKey = item.repeatUntil;
    }
    var y = Number(startKey.slice(0, 4)), m = Number(startKey.slice(5, 7));
    var dates = [];
    for (var i = 0; i < 240 && dates.length < 14; i++) {
      var occ = monthlyOccurrenceKey(anchor, y, m);
      if (occ > limitKey) break;
      if (occ >= fromKey && occ >= startKey) dates.push(occ);
      m++; if (m > 12) { m = 1; y++; }
    }
    return dates;
  }
  // Líneas de repetición + nota para DESCRIPTION (nada silencioso:
  // lo que no se puede expresar se declara en el propio evento).
  // Devuelve {lines, note, firstDate} — firstDate solo cambia en el
  // caso acotado, donde DTSTART es la primera ocurrencia exportada.
  function recurrenceLines(item, allDay) {
    var raw = String(item.repeat || "").trim();
    if (!raw || raw === "No se repite") return { lines: [], note: "", firstDate: item.date };
    if (isRealDateKey(item.repeatUntil) && item.repeatUntil < item.date) {
      return { lines: [], firstDate: item.date,
        note: "La repetición guardada terminaba el " + fmtDay(item.repeatUntil) +
          ", antes de esta fecha: se ha exportado solo esta ocurrencia." };
    }
    var freq = repeatKindOf(item);
    if (!freq) {
      return { lines: [], firstDate: item.date,
        note: "Repetición «" + raw + "» no exportable a Apple Calendar: se ha exportado solo esta ocurrencia. La repetición sigue activa dentro de Mi Todo." };
    }
    var until = untilValue(item, allDay);
    var untilNote = until ? " hasta el " + fmtDay(item.repeatUntil) : "";
    if (freq === "MONTHLY") {
      var anchor = monthlyAnchorOf(item);
      if (anchor === 29 || anchor === 30) {
        var dates = boundedMonthlyDates(item);
        if (dates.length) {
          var value = function (key) {
            return allDay ? key.replace(/-/g, "")
              : icsDateTimeLocal(key, normTime(item.startTime) || "00:00");
          };
          var param = allDay ? ";VALUE=DATE" : ";TZID=" + TZID;
          return {
            lines: ["RDATE" + param + ":" + dates.slice(1).map(value).join(",")].filter(function (l) {
              return dates.length > 1;
            }),
            firstDate: dates[0],
            note: "Se repite cada mes el día " + anchor + " (en meses cortos, el último día). " +
              "Apple Calendar no puede expresar ese recorte con una regla, así que se han exportado las ocurrencias hasta el " +
              fmtDay(dates[dates.length - 1]) + "; vuelve a exportar desde Mi Todo para extenderlas."
          };
        }
      }
      var byDay = anchor === 31 ? ";BYMONTHDAY=-1" : (anchor ? ";BYMONTHDAY=" + anchor : "");
      return {
        lines: ["RRULE:FREQ=MONTHLY" + byDay + (until ? ";UNTIL=" + until : "")],
        firstDate: item.date,
        note: "Se repite cada mes" + (anchor === 31 ? " el último día" : anchor ? " el día " + anchor : "") + untilNote + "."
      };
    }
    return {
      lines: ["RRULE:FREQ=" + freq + (until ? ";UNTIL=" + until : "")],
      firstDate: item.date,
      note: "Se repite " + REPEAT_LABEL[freq] + untilNote + "."
    };
  }

  // Fin defensivo de un elemento con hora: DTEND siempre posterior a
  // DTSTART. Una endDate anterior a la fecha (el formulario la
  // precargaba con hoy al crear un evento futuro) se ignora; si la
  // hora de fin no supera la de inicio el mismo día, termina de
  // madrugada del día siguiente; sin hora de fin, una hora (o la
  // duración guardada). Devuelve {date, time}.
  function timedEnd(item, startDate, startTime) {
    var endTime = normTime(item.endTime);
    // Duración en días guardada (endDate respecto a la fecha original);
    // se traslada a la ocurrencia exportada si DTSTART se ha movido
    // (ocurrencias acotadas). Una endDate anterior a la fecha se ignora.
    var spanDays = isRealDateKey(item.endDate) && item.endDate > item.date
      ? daysBetweenKeys(item.date, item.endDate) : 0;
    var endDate = spanDays ? addDays(startDate, spanDays) : "";
    if (endTime) {
      if (endDate) return { date: endDate, time: endTime };
      return { date: endTime > startTime ? startDate : addDays(startDate, 1), time: endTime };
    }
    if (endDate) return { date: endDate, time: startTime };
    var mins = Number(item.durationMinutes) > 0 ? Number(item.durationMinutes) : 60;
    var total = Number(startTime.slice(0, 2)) * 60 + Number(startTime.slice(3, 5)) + mins;
    return {
      date: addDays(startDate, Math.floor(total / 1440)),
      time: pad(Math.floor(total / 60) % 24) + ":" + pad(total % 60)
    };
  }

  // items: salida de collectItems. opts: {alarmMinutes} (0 = sin aviso).
  // Si el elemento tiene reminderAt, el aviso usa esa fecha y hora
  // exactas; si no, usa la antelación elegida.
  function buildIcs(items, opts) {
    var alarmMinutes = Number((opts || {}).alarmMinutes) || 0;
    var stamp = icsDateTimeUtc(new Date());
    var lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Mi Todo//ES",
      "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:Mi Todo"];
    arr(items).forEach(function (x) {
      if (!x || !isRealDateKey(x.date)) return;
      var utcStart = x.utcStart ? new Date(x.utcStart) : null;
      if (utcStart && !Number.isFinite(utcStart.getTime())) utcStart = null;
      var startTime = normTime(x.startTime);
      var allDay = !utcStart && !startTime;
      var recurrence = recurrenceLines(x, allDay);
      var firstDate = isRealDateKey(recurrence.firstDate) ? recurrence.firstDate : x.date;
      lines.push("BEGIN:VEVENT");
      lines.push("UID:" + escapeIcs(x.uid));
      lines.push("DTSTAMP:" + stamp);
      if (utcStart) {
        var dur = Number(x.durationMinutes) > 0 ? Number(x.durationMinutes) : 120;
        var end = new Date(utcStart.getTime() + dur * 60000);
        lines.push("DTSTART:" + icsDateTimeUtc(utcStart));
        lines.push("DTEND:" + icsDateTimeUtc(end));
      } else if (startTime) {
        var fin = timedEnd(x, firstDate, startTime);
        lines.push("DTSTART;TZID=" + TZID + ":" + icsDateTimeLocal(firstDate, startTime));
        lines.push("DTEND;TZID=" + TZID + ":" + icsDateTimeLocal(fin.date, fin.time));
      } else {
        lines.push("DTSTART;VALUE=DATE:" + firstDate.replace(/-/g, ""));
        var span = isRealDateKey(x.endDate) && x.endDate > x.date
          ? daysBetweenKeys(x.date, x.endDate) : 0;
        lines.push("DTEND;VALUE=DATE:" + addDays(firstDate, span + 1).replace(/-/g, ""));
      }
      recurrence.lines.forEach(function (line) { lines.push(line); });
      lines.push("SUMMARY:" + escapeIcs(x.title));
      var desc = ["Mi Todo · " + kindLabel(x.kind), x.notes || "", recurrence.note || ""]
        .filter(Boolean).join(" — ");
      lines.push("DESCRIPTION:" + escapeIcs(desc));
      if (x.place) lines.push("LOCATION:" + escapeIcs(x.place));
      lines.push("CATEGORIES:Mi Todo");
      if (alarmMinutes > 0 || x.reminderAt) {
        lines.push("BEGIN:VALARM");
        if (x.reminderAt && Number.isFinite(Date.parse(x.reminderAt))) {
          lines.push("TRIGGER;VALUE=DATE-TIME:" + icsDateTimeUtc(new Date(x.reminderAt)));
        } else if (alarmMinutes >= 1440) {
          lines.push("TRIGGER:-P1D");
        } else {
          lines.push("TRIGGER:-PT" + alarmMinutes + "M");
        }
        lines.push("ACTION:DISPLAY");
        lines.push("DESCRIPTION:" + escapeIcs(x.title));
        lines.push("END:VALARM");
      }
      lines.push("END:VEVENT");
    });
    lines.push("END:VCALENDAR");
    return lines.map(foldIcsLine).join("\r\n") + "\r\n";
  }

  function downloadIcs(text) {
    var blob = new Blob([text], { type: "text/calendar;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = FILENAME;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 30000);
  }

  // ---------- Avisos dentro de la app ----------
  // ¿Cruza medianoche? Hora de fin anterior o igual que la de inicio y
  // sin fecha de fin: termina de madrugada del día siguiente (misma
  // regla que ya usa buildIcs para el .ics).
  function crossesMidnight(x) {
    if (!x || x.endDate) return false;
    var start = String(x.time || x.startTime || "").slice(0, 5);
    var end = String(x.endTime || "").slice(0, 5);
    return /^\d{2}:\d{2}$/.test(start) && /^\d{2}:\d{2}$/.test(end) && end <= start;
  }
  function daysBetweenKeys(a, b) {
    var pa = String(a).split("-").map(Number), pb = String(b).split("-").map(Number);
    return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 86400000);
  }
  function monthlyOccurrenceKey(anchorDay, y, m) {
    var last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return y + "-" + pad(m) + "-" + pad(Math.min(anchorDay, last));
  }
  // eventCoversDate(event, dateKey): ¿el evento cubre ese día? Tiene en
  // cuenta duración (endDate), repetición (diaria/semanal/mensual con
  // día ancla: 31 ene -> 28 feb -> 31 mar) y cruce de medianoche
  // (23:00-01:00 sin endDate también cubre el día siguiente, que es
  // donde antes desaparecía de la agenda y de «Hoy y próximos avisos»).
  function eventCoversDate(event, dateKey) {
    if (!event || !isDateKey(event.date) || !isDateKey(dateKey)) return false;
    if (event.date > dateKey) return false;
    var span = event.endDate && event.endDate > event.date
      ? daysBetweenKeys(event.date, event.endDate) : 0;
    if (crossesMidnight(event)) span += 1;
    var repeat = String(event.repeat || "No se repite");
    if (repeat === "Diaria") return true;
    if (repeat === "Semanal") return daysBetweenKeys(event.date, dateKey) % 7 <= span;
    if (repeat === "Mensual") {
      var anchor = Number(event.repeatAnchorDay) || Number(event.date.slice(8, 10));
      var y = Number(dateKey.slice(0, 4)), m = Number(dateKey.slice(5, 7));
      var occ = monthlyOccurrenceKey(anchor, y, m);
      if (occ > dateKey) {
        var prev = new Date(Date.UTC(y, m - 2, 1));
        occ = monthlyOccurrenceKey(anchor, prev.getUTCFullYear(), prev.getUTCMonth() + 1);
      }
      var guard = 0;
      while (daysBetweenKeys(occ, dateKey) > span && occ > event.date && guard++ < 120) {
        var pp = new Date(Date.UTC(Number(occ.slice(0, 4)), Number(occ.slice(5, 7)) - 2, 1));
        occ = monthlyOccurrenceKey(anchor, pp.getUTCFullYear(), pp.getUTCMonth() + 1);
      }
      return occ >= event.date && daysBetweenKeys(occ, dateKey) <= span;
    }
    return daysBetweenKeys(event.date, dateKey) <= span;
  }

  // pruneNotified(notified, todayKey): limpia el registro de avisos
  // «empieza pronto» ya enviados sin borrar los de mañana. Antes se
  // borraba todo lo que no acabara en hoy, así que un aviso de mañana
  // 00:30 enviado hoy a las 23:45 se olvidaba y podía repetirse.
  // Se conserva hoy y cualquier fecha futura; se borra lo pasado.
  function pruneNotified(notified, todayKey) {
    var out = {};
    var today = isDateKey(todayKey) ? todayKey : keyDate(new Date());
    Object.keys(isObject(notified) ? notified : {}).forEach(function (k) {
      var date = k.slice(-10);
      if (isDateKey(date) && date < today) return;
      out[k] = notified[k];
    });
    return out;
  }

  // Aviso visible si la migración del sobre de clave (envelope) falla.
  // El fallo vive en security.js y hoy solo va a la consola: si la
  // causa es falta de espacio, fallará en silencio para siempre. Este
  // mecanismo da el texto en español para toast y tarjeta; la
  // integración (security.js devuelve el error, app.js lo muestra al
  // desbloquear) va en el informe como parche exacto.
  function envelopeMigrationNotice(error) {
    var detail = error && error.message ? " (" + error.message + ")" : "";
    return {
      title: "No se ha podido reforzar la protección de tus datos",
      body: "Mi Todo ha desbloqueado tus datos, pero no ha podido actualizar el sobre de clave a los parámetros actuales de cifrado" +
        detail + ". Tus datos siguen cifrados como hasta ahora y no se ha perdido nada. " +
        "Se reintentará en el próximo desbloqueo; si vuelve a salir este aviso, puede que falte espacio en el dispositivo: libera espacio y vuelve a abrir Mi Todo.",
      toast: "No se ha podido actualizar la protección de tus datos. Se reintentará al desbloquear; si se repite, puede faltar espacio en el dispositivo."
    };
  }
  function envelopeMigrationCardHtml(error) {
    var notice = envelopeMigrationNotice(error);
    return '<section class="card" role="alert"><h3>⚠ ' + escHtml(notice.title) + "</h3><p>" +
      escHtml(notice.body) + "</p></section>";
  }

  // Elementos de hoy y de los próximos días, para la tarjeta de Inicio.
  function upcomingItems(data, now) {
    /* Duck-type en vez de `instanceof Date`: un Date de otro reino V8
       (p. ej. en los tests, que cargan las funciones con vm) no es
       `instanceof Date` aquí y caería a la hora real. */
    var ref = now && typeof now.getTime === "function" ? new Date(now.getTime()) : new Date();
    var today = keyDate(ref);
    var overdue = [], todayItems = [], next = {};
    function row(kind, x, date, time, title, detail) {
      return { kind: kind, id: x.id, date: date, time: time || "", title: title, detail: detail || "" };
    }
    arr(data && data.tasks).forEach(function (x) {
      if (!x || x.done || !isDateKey(x.date)) return;
      if (x.date < today) overdue.push(row("task", x, x.date, "", x.title, "Vencida"));
      else if (x.date === today) todayItems.push(row("task", x, x.date, "", x.title, "Tarea pendiente"));
    });
    arr(data && data.events).forEach(function (x) {
      if (!x || !isDateKey(x.date)) return;
      /* Cubre hoy y los 2 días siguientes teniendo en cuenta duración,
         repetición y cruce de medianoche: una cena de ayer 23:00-01:00
         aparece hoy como que continúa, no desaparece. */
      for (var offset = 0; offset <= 2; offset++) {
        var day = addDays(today, offset);
        if (!eventCoversDate(x, day)) continue;
        var detail = x.place || "Evento";
        if (crossesMidnight(x) && day > x.date) {
          detail += " · continúa de madrugada (empezó el día anterior a las " +
            String(x.time || "").slice(0, 5) + ")";
        }
        var r = row("event", x, day, x.time || "", x.title, detail);
        if (offset === 0) todayItems.push(r);
        else (next[day] = next[day] || []).push(r);
      }
    });
    arr(data && data.shifts).forEach(function (x) {
      if (!x || !isDateKey(x.date)) return;
      if (x.date === addDays(today, -1) && crossesMidnight(x)) {
        todayItems.push(row("shift", x, today, x.startTime || "",
          x.title || ("Turno · " + (x.kind || "")),
          (x.kind || "Turno") + " · continúa de madrugada (empezó ayer a las " +
            String(x.startTime || "").slice(0, 5) + ")"));
      } else if (x.date === today) todayItems.push(row("shift", x, x.date, x.startTime || "", x.title || ("Turno · " + (x.kind || "")), x.kind || "Turno"));
      else if (x.date > today && x.date <= addDays(today, 2)) {
        (next[x.date] = next[x.date] || []).push(row("shift", x, x.date, x.startTime || "", x.title || ("Turno · " + (x.kind || "")), x.kind || "Turno"));
      }
    });
    arr(data && data.lessons).forEach(function (x) {
      if (!x || !isDateKey(x.date) || x.status === "Cancelada") return;
      if (x.date === today) todayItems.push(row("lesson", x, x.date, x.time || "", x.title, x.subject || "Clase particular"));
      else if (x.date > today && x.date <= addDays(today, 2)) {
        (next[x.date] = next[x.date] || []).push(row("lesson", x, x.date, x.time || "", x.title, x.subject || "Clase particular"));
      }
    });
    // Partidos de hoy consultados en Deportes (caché).
    var cache = (data && data.settings && data.settings.sportsHub && data.settings.sportsHub.cache) || {};
    Object.keys(cache).forEach(function (key) {
      arr(cache[key] && cache[key].events).forEach(function (e) {
        if (!e || e.error || !e.date) return;
        var d = new Date(e.date);
        if (!Number.isFinite(d.getTime())) return;
        if (/final|fini|complet|cancel|aplaz|postpon|suspend|ended/i.test(String(e.status || ""))) return;
        if (keyDate(d) === today) {
          todayItems.push(row("sport", e, today,
            pad(d.getHours()) + ":" + pad(d.getMinutes()),
            e.title || "Partido", e.competition || "Deporte"));
        }
      });
    });
    // Partidos y eventos guardados a mano en Deportes (data.sports): no
    // están en la caché, así que sin este bloque nunca aparecían en los
    // avisos. Misma forma que los de la caché (equipos, liga, fecha/hora,
    // estadio) y misma ventana que eventos, turnos y clases: hoy y los
    // dos días siguientes. Se excluyen los finalizados, cancelados y
    // aplazados, y los que ya se añadieron a la Agenda (su evento con
    // matchId «manual-<id>» ya avisa por la vía de eventos, para no
    // mostrar el mismo partido dos veces).
    var linkedMatchIds = {};
    arr(data && data.events).forEach(function (ev) {
      if (ev && ev.matchId) linkedMatchIds[ev.matchId] = true;
    });
    arr(data && data.sports).forEach(function (x) {
      if (!x || !isDateKey(x.date)) return;
      if (/final|fini|complet|cancel|aplaz|postpon|suspend/i.test(String(x.status || ""))) return;
      if (linkedMatchIds["manual-" + x.id]) return;
      var teams = [x.homeTeam, x.awayTeam].filter(Boolean).join(" vs ");
      var manualTitle = String(x.title || "").trim() || teams || "Partido";
      var manualDetail = [x.competition || x.sport || "", x.venue || ""].filter(Boolean).join(" · ") || "Deporte";
      var manualTime = String(x.time || "").slice(0, 5);
      var manualRow = row("sport", { id: "manual-" + x.id }, x.date, manualTime, manualTitle, manualDetail);
      if (x.date === today) todayItems.push(manualRow);
      else if (x.date > today && x.date <= addDays(today, 2)) {
        (next[x.date] = next[x.date] || []).push(manualRow);
      }
    });
    function byTime(a, b) {
      var ta = a.time || "99:99", tb = b.time || "99:99";
      if (ta !== tb) return ta < tb ? -1 : 1;
      return a.title.localeCompare(b.title, "es-ES");
    }
    todayItems.sort(byTime);
    overdue.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
    var nextDays = Object.keys(next).sort().map(function (date) {
      return { date: date, items: next[date].sort(byTime) };
    });
    return { overdue: overdue, today: todayItems, next: nextDays };
  }

  function homeCard(data) {
    var up = upcomingItems(data, new Date());
    if (!up.overdue.length && !up.today.length && !up.next.length) return "";
    function rowHtml(r) {
      var linkAttr = "";
      if (r.kind === "sport" && r.id) linkAttr = ' data-match-detail="' + escHtml(r.id) + '"';
      else if (r.kind === "event" && r.id) linkAttr = ' data-event-detail="' + escHtml(r.id) + '"';
      var goTarget = { task: "calendar", shift: "shifts", lesson: "classes" }[r.kind] || "";
      /* El enlace va en el texto, no en toda la fila: así el botón
         «Finalizar» de las tareas es hermano del enlace y al pulsarlo
         no se dispara también la navegación (data-go). */
      var textAttr = goTarget
        ? ' class="reminder-text home-link" data-go="' + goTarget + '" title="Toca para verlo en su apartado"'
        : ' class="reminder-text"';
      var finishBtn = r.kind === "task" && r.id
        ? '<button type="button" class="btn secondary reminder-finish" data-finish-task="' + escHtml(r.id) +
          '" aria-label="Finalizar tarea ' + escHtml(r.title) + '">✓ Finalizar</button>'
        : "";
      return '<div class="reminder-row' + (linkAttr ? " reminder-row--link" : "") + '"' + linkAttr + '><span class="reminder-time">' + escHtml(r.time || "Todo el día") + '</span>' +
        '<div' + textAttr + '><b>' + escHtml(r.title) + '</b><small>' + escHtml([kindLabel(r.kind), r.detail].filter(Boolean).join(" · ")) + '</small></div>' + finishBtn + '</div>';
    }
    var html = '<section class="card reminders-card"><div class="section-head"><div><h3>Hoy y próximos avisos</h3>' +
      '<p>Lo que tienes por delante, sin abrir cada módulo</p></div>' +
      '<button class="btn secondary" data-go="calendar">Ir a la agenda</button></div>';
    if (up.overdue.length) {
      html += '<p class="muted">Vencidas (' + up.overdue.length + ')</p><div class="reminders-list">' +
        up.overdue.slice(0, 3).map(rowHtml).join("") + '</div>';
    }
    if (up.today.length) {
      html += '<p class="muted">Hoy</p><div class="reminders-list">' +
        up.today.slice(0, 6).map(rowHtml).join("") + '</div>';
    }
    up.next.slice(0, 2).forEach(function (day) {
      html += '<p class="muted">' + escHtml(fmtDay(day.date)) + '</p><div class="reminders-list">' +
        day.items.slice(0, 4).map(rowHtml).join("") + '</div>';
    });
    var more = up.overdue.length + up.today.length + up.next.reduce(function (s, d) { return s + d.items.length; }, 0);
    if (more > 10) html += '<small class="muted home-link" data-go="calendar" title="Toca para verlos en la Agenda">Y ' + (more - 10) + ' más en tu agenda ›</small>';
    html += '<small class="muted">Los avisos con la app cerrada llegan por Apple Calendar, una vez importado el archivo .ics. Dentro de Mi Todo, los recordatorios con fecha y hora suenan mientras la app está abierta.</small></section>';
    return html;
  }

  // Clases y turnos que empiezan pronto (para notificar mientras la app
  // está abierta). nowMs en milisegundos; leadMinutes, antelación.
  // Cruza medianoche: hoy a las 23:45 con antelación de 60 min también
  // avisa de lo de mañana a las 00:30 (antes solo miraba hoy y el aviso
  // llegaba ya empezado el día, con menos de 30 min). La fecha que
  // devuelve cada aviso es la suya (hoy o mañana), para que el registro
  // de notificados distinga días: ver pruneNotified.
  function startingSoon(data, nowMs, leadMinutes) {
    var now = new Date(nowMs);
    if (!Number.isFinite(now.getTime())) return [];
    var today = keyDate(now);
    var tomorrow = addDays(today, 1);
    var lead = (Number(leadMinutes) || 60) * 60000;
    var out = [];
    function check(kind, list, timeField) {
      arr(list).forEach(function (x) {
        if (!x || !isDateKey(x.date) || (x.date !== today && x.date !== tomorrow)) return;
        if (kind === "lesson" && x.status === "Cancelada") return;
        var t = String(x[timeField] || "");
        var m = t.match(/^(\d{1,2}):(\d{2})$/);
        if (!m) return;
        var start = new Date(x.date + "T" + pad(Number(m[1])) + ":" + m[2] + ":00");
        if (!Number.isFinite(start.getTime())) return;
        if (start.getTime() > nowMs && start.getTime() <= nowMs + lead) {
          out.push({ kind: kind, id: x.id, date: x.date, time: t, title: String(x.title || (kind === "lesson" ? "Clase particular" : "Turno")) });
        }
      });
    }
    check("lesson", data && data.lessons, "time");
    check("shift", data && data.shifts, "startTime");
    out.sort(function (a, b) {
      var ka = a.date + "T" + a.time, kb = b.date + "T" + b.time;
      return ka < kb ? -1 : ka > kb ? 1 : 0;
    });
    return out;
  }


  // ---------- Plan de notificaciones (B-16 y B-38, test.105) ----------
  // B-16: al reabrir la app, los recordatorios vencidos mientras estaba
  // cerrada no deben disparar todos a la vez. Si hay 2 o más vencidos
  // se agrupan en UNA sola notificación resumen (y app.js muestra
  // además un aviso visible dentro de la app con el recuento). El
  // resto de avisos (hábitos, «empieza pronto») se agrupan igual si
  // son más de 3. Nada se pierde: cada elemento sigue marcado como
  // avisado y visible en Inicio/Agenda.
  // B-38: con hideContent, ninguna notificación lleva títulos
  // personales (pantalla bloqueada): solo texto genérico y recuentos.
  // El ajuste vive en settings.hideNotificationContent y por defecto
  // está activado (ver app.js, Ajustes).
  function planNotifications(items, opts) {
    var hide = !!(opts && opts.hideContent);
    var list = arr(items).filter(function (x) { return x && (x.body || x.title); });
    var overdue = list.filter(function (x) { return x.overdue; });
    var rest = list.filter(function (x) { return !x.overdue; });
    var out = [];
    function genericBody(item) {
      if (item.kind === "habit") return "Tienes un recordatorio de hábito. Abre Mi Todo para verlo.";
      if (item.kind === "soon") return "Algo empieza pronto. Abre Mi Todo para verlo.";
      return "Tienes un recordatorio pendiente. Abre Mi Todo para verlo.";
    }
    function individual(item) {
      return {
        title: item.title || "Mi Todo · Recordatorio",
        body: hide ? genericBody(item) : String(item.body || ""),
        tag: item.tag || "midia-recordatorio",
        grouped: false, count: 1, overdue: !!item.overdue
      };
    }
    function grouped(group, isOverdue) {
      var n = group.length;
      var body;
      if (hide) {
        body = isOverdue
          ? "Tienes " + n + " recordatorios vencidos. Abre Mi Todo para revisarlos."
          : "Tienes " + n + " avisos pendientes. Abre Mi Todo para revisarlos.";
      } else {
        var names = group.slice(0, 3).map(function (x) { return String(x.body || x.title || ""); }).filter(Boolean);
        body = (isOverdue ? "Recordatorios vencidos (" + n + "): " : "Avisos (" + n + "): ") +
          names.join(" · ") + (n > names.length ? " · y " + (n - names.length) + " más en Mi Todo." : ".");
      }
      return {
        title: isOverdue ? "Mi Todo · Recordatorios vencidos" : "Mi Todo · Avisos",
        body: body,
        tag: isOverdue ? "midia-vencidos" : "midia-avisos",
        grouped: true, count: n, overdue: !!isOverdue
      };
    }
    if (overdue.length >= 2) out.push(grouped(overdue, true));
    else overdue.forEach(function (x) { out.push(individual(x)); });
    if (rest.length > 3) out.push(grouped(rest, false));
    else rest.forEach(function (x) { out.push(individual(x)); });
    return out;
  }

  // ¿Está activado ocultar el contenido? Por defecto SÍ (privacidad en
  // pantalla bloqueada); solo se muestran títulos si la persona lo
  // desactiva expresamente en Ajustes (false guardado).
  function hideNotificationContent(settings) {
    return !(settings && settings.hideNotificationContent === false);
  }

  // ---------- Panel de exportación (dentro de Agenda) ----------
  var mountedApi = null;

  function getPrefs(data) {
    var saved = (data && data.settings && data.settings.calendarSync) || {};
    var prefs = {};
    Object.keys(DEFAULT_PREFS).forEach(function (k) { prefs[k] = saved[k] !== undefined ? saved[k] : DEFAULT_PREFS[k]; });
    prefs.notified = isObject(saved.notified) ? saved.notified : {};
    prefs.lastExportAt = saved.lastExportAt || "";
    return prefs;
  }

  function renderPanel(root, api) {
    var data = api.getData();
    var prefs = getPrefs(data);
    var from = todayKey();
    var items = collectItems(data, {
      tasks: prefs.tasks, events: prefs.events, shifts: prefs.shifts,
      lessons: prefs.lessons, sports: prefs.sports,
      from: from, to: addDays(from, Number(prefs.days) || 30)
    });
    var sig = JSON.stringify(prefs) + "|" + items.length;
    if (root.dataset.syncSig === sig && root.querySelector(".calendar-sync-panel")) return;
    root.dataset.syncSig = sig;
    var alarmLabel = { 0: "Sin aviso", 15: "15 minutos antes", 30: "30 minutos antes", 60: "1 hora antes", 1440: "1 día antes" };
    var check = function (key, label, hint) {
      return '<label class="calendar-sync-check"><input type="checkbox" data-sync-check="' + key + '"' + (prefs[key] ? " checked" : "") + '><span>' + label + '<small>' + hint + '</small></span></label>';
    };
    var lastExport = prefs.lastExportAt
      ? new Date(prefs.lastExportAt).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" })
      : "";
    root.innerHTML =
      '<section class="card calendar-sync-panel"><h3>Llevar a Apple Calendar</h3>' +
      '<p class="muted">Elige qué llevar a tu calendario y con qué antelación quieres el aviso. La app genera un archivo .ics en este dispositivo, sin enviar tus datos a ningún servidor. Ojo: el archivo .ics va en claro, sin cifrar: quien lo tenga podrá leer los títulos y notas que incluya.</p>' +
      '<div class="calendar-sync-checks">' +
      check("tasks", "Tareas pendientes", "Con fecha límite, sin las completadas.") +
      check("events", "Eventos", "Con su hora y lugar, si los tienen.") +
      check("shifts", "Turnos", "Jornadas, descansos y vacaciones.") +
      check("lessons", "Clases particulares", "Con hora y duración.") +
      check("sports", "Partidos y eventos deportivos", "Guardados en Deportes y los consultados en el módulo.") +
      '</div>' +
      '<div class="form-grid">' +
      '<div class="field"><label for="syncAlarm">Aviso antes de cada evento</label><select id="syncAlarm" data-sync-alarm>' +
      [0, 15, 30, 60, 1440].map(function (v) {
        return '<option value="' + v + '"' + (Number(prefs.alarmMinutes) === v ? " selected" : "") + '>' + alarmLabel[v] + '</option>';
      }).join("") + '</select></div>' +
      '<div class="field"><label for="syncDays">Periodo a exportar</label><select id="syncDays" data-sync-days>' +
      [30, 90, 180, 365].map(function (v) {
        return '<option value="' + v + '"' + (Number(prefs.days) === v ? " selected" : "") + '>' + (v === 365 ? "Todo el año" : "Próximos " + v + " días") + '</option>';
      }).join("") + '</select></div>' +
      '</div>' +
      '<p class="muted" data-sync-count>Se exportarán ' + items.length+' '+plural(items.length,"elemento","elementos")+' en el periodo elegido.</p>' +
      '<div class="toolbar"><button class="btn primary" data-sync-download>Descargar archivo .ics</button>' +
      '<button class="btn secondary" data-sync-open-calendar>Ir a la agenda</button></div>' +
      (lastExport ? '<small class="muted">Última exportación: ' + escHtml(lastExport) + '.</small>' : '') +
      '<p class="muted"><b>En tu iPhone:</b> pulsa «Descargar archivo .ics», abre Archivos → Descargas → mi-todo-calendario.ics, pulsa «Añadir todos» y elige el calendario. A partir de ahí los avisos suenan en Apple Calendar aunque Mi Todo esté cerrada.</p>' +
      '<p class="muted"><b>Repeticiones:</b> las tareas y eventos que se repiten (diaria, semanal o mensual) viajan con su regla de repetición, así que en Apple Calendar se repiten igual que en Mi Todo, también más allá del periodo elegido. Excepción declarada en el propio evento: la repetición mensual de los días 29 y 30 se exporta como ocurrencias de un año, porque Apple Calendar no puede expresar «el 30, o el último día en meses cortos»; al reexportar se extienden.</p>' +
      '<p class="muted"><b>Cuando cambien tus datos:</b> vuelve aquí, descarga el archivo de nuevo y vuelve a importarlo. Apple Calendar actualiza los eventos existentes porque cada uno conserva su identificador; no se duplican.</p>' +
      '<p class="muted"><b>Importante:</b> no hay suscripción en vivo (webcal): sin servidor no es posible mantener el calendario actualizado solo. El archivo es una foto de tus datos en este momento. Dentro de Mi Todo, los recordatorios con fecha y hora solo suenan mientras la app está abierta.</p>' +
      '</section>';
  }

  function mount(root, api) {
    if (!root || !api) return;
    mountedApi = api;
    renderPanel(root, api);
    if (root.dataset.syncBound) return;
    root.dataset.syncBound = "1";
    root.addEventListener("change", async function (e) {
      var data = api.getData();
      var prefs = getPrefs(data);
      var checkEl = e.target.closest("[data-sync-check]");
      var alarmEl = e.target.closest("[data-sync-alarm]");
      var daysEl = e.target.closest("[data-sync-days]");
      var changed = false;
      if (checkEl) { prefs[checkEl.dataset.syncCheck] = checkEl.checked; changed = true; }
      if (alarmEl) { prefs.alarmMinutes = Number(alarmEl.value) || 0; changed = true; }
      if (daysEl) { prefs.days = Number(daysEl.value) || 30; changed = true; }
      if (!changed) return;
      data.settings.calendarSync = prefs;
      try { await api.save(); } catch (err) { api.toast("No se pudo guardar la selección."); return; }
      renderPanel(root, api);
    });
    root.addEventListener("click", async function (e) {
      var dl = e.target.closest("[data-sync-download]");
      var go = e.target.closest("[data-sync-open-calendar]");
      if (go) {
        var view = document.getElementById("view");
        if (view) view.scrollIntoView();
        return;
      }
      if (!dl) return;
      var data = api.getData();
      var prefs = getPrefs(data);
      var from = todayKey();
      var items = collectItems(data, {
        tasks: prefs.tasks, events: prefs.events, shifts: prefs.shifts,
        lessons: prefs.lessons, sports: prefs.sports,
        from: from, to: addDays(from, Number(prefs.days) || 30)
      });
      if (!items.length) { api.toast("No hay elementos en el periodo elegido con esta selección."); return; }
      // B-28: el .ics va en claro; aviso previo con diálogo propio.
      if (typeof api.confirmPlainExport === "function" &&
          !(await api.confirmPlainExport("el archivo .ics de calendario"))) {
        api.toast("Exportación cancelada. No se ha generado ningún archivo.");
        return;
      }
      try {
        downloadIcs(buildIcs(items, { alarmMinutes: prefs.alarmMinutes }));
        prefs.lastExportAt = new Date().toISOString();
        data.settings.calendarSync = prefs;
        try { await api.save(); } catch (err) { /* la descarga ya se hizo; el aviso de fecha es secundario */ }
        renderPanel(root, api);
        api.toast("Calendario exportado (" + items.length+" "+plural(items.length,"elemento","elementos")+"). Ábrelo con Apple Calendar.");
      } catch (err) {
        api.toast("No se pudo generar el archivo .ics.");
      }
    });
  }

  var api = {
    mount: mount,
    homeCard: homeCard,
    collectItems: collectItems,
    buildIcs: buildIcs,
    upcomingItems: upcomingItems,
    startingSoon: startingSoon,
    eventCoversDate: eventCoversDate,
    crossesMidnight: crossesMidnight,
    pruneNotified: pruneNotified,
    envelopeMigrationNotice: envelopeMigrationNotice,
    envelopeMigrationCardHtml: envelopeMigrationCardHtml,
    planNotifications: planNotifications,
    hideNotificationContent: hideNotificationContent,
    version: "1",
    _test: {
      collectItems: collectItems,
      buildIcs: buildIcs,
      upcomingItems: upcomingItems,
      startingSoon: startingSoon,
      eventCoversDate: eventCoversDate,
      crossesMidnight: crossesMidnight,
      pruneNotified: pruneNotified,
      envelopeMigrationNotice: envelopeMigrationNotice,
      envelopeMigrationCardHtml: envelopeMigrationCardHtml,
      planNotifications: planNotifications,
      hideNotificationContent: hideNotificationContent,
      foldIcsLine: foldIcsLine,
      escapeIcs: escapeIcs,
      icsDateTimeUtc: icsDateTimeUtc,
      recurrenceLines: recurrenceLines,
      timedEnd: timedEnd,
      boundedMonthlyDates: boundedMonthlyDates,
      isRealDateKey: isRealDateKey,
      normTime: normTime
    }
  };

  if (typeof window !== "undefined") window.MiDiaReminders = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
