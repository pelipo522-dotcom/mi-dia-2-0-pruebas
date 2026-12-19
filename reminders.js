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
      if (!item || !isDateKey(item.date)) return;
      if (item.date < from || item.date > to) return;
      if (seen[item.uid]) return;
      seen[item.uid] = true;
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
        utcStart: "",
        durationMinutes: 0
      };
    }

    if (o.tasks !== false) {
      arr(data && data.tasks).forEach(function (x) {
        if (!x || x.done || !isDateKey(x.date)) return;
        var item = base("task", x);
        item.notes = [x.category ? "Categoría: " + x.category : "", x.priority ? "Prioridad: " + x.priority : "", x.notes || ""].filter(Boolean).join(" · ");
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

  // items: salida de collectItems. opts: {alarmMinutes} (0 = sin aviso).
  // Si el elemento tiene reminderAt, el aviso usa esa fecha y hora
  // exactas; si no, usa la antelación elegida.
  function buildIcs(items, opts) {
    var alarmMinutes = Number((opts || {}).alarmMinutes) || 0;
    var stamp = icsDateTimeUtc(new Date());
    var lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Mi Todo//ES",
      "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:Mi Todo"];
    arr(items).forEach(function (x) {
      if (!x || !isDateKey(x.date)) return;
      var timed = Boolean(x.utcStart || x.startTime);
      lines.push("BEGIN:VEVENT");
      lines.push("UID:" + escapeIcs(x.uid));
      lines.push("DTSTAMP:" + stamp);
      if (x.utcStart) {
        var start = new Date(x.utcStart);
        var end = new Date(start.getTime() + (Number(x.durationMinutes) || 120) * 60000);
        lines.push("DTSTART:" + icsDateTimeUtc(start));
        lines.push("DTEND:" + icsDateTimeUtc(end));
      } else if (x.startTime) {
        var endDate = x.endDate || x.date;
        if (!x.endDate && x.endTime && x.endTime <= x.startTime) endDate = addDays(x.date, 1);
        lines.push("DTSTART;TZID=" + TZID + ":" + icsDateTimeLocal(x.date, x.startTime));
        lines.push("DTEND;TZID=" + TZID + ":" + icsDateTimeLocal(endDate, x.endTime || x.startTime));
      } else {
        lines.push("DTSTART;VALUE=DATE:" + x.date.replace(/-/g, ""));
        var inclusive = x.endDate || x.date;
        lines.push("DTEND;VALUE=DATE:" + addDays(inclusive, 1).replace(/-/g, ""));
      }
      lines.push("SUMMARY:" + escapeIcs(x.title));
      var desc = ["Mi Todo · " + kindLabel(x.kind), x.notes || ""].filter(Boolean).join(" — ");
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
      var end = x.endDate || x.date;
      if (x.date === today || (x.date < today && end >= today)) todayItems.push(row("event", x, x.date, x.time || "", x.title, x.place || "Evento"));
      else if (x.date > today && x.date <= addDays(today, 2)) {
        (next[x.date] = next[x.date] || []).push(row("event", x, x.date, x.time || "", x.title, x.place || "Evento"));
      }
    });
    arr(data && data.shifts).forEach(function (x) {
      if (!x || !isDateKey(x.date)) return;
      if (x.date === today) todayItems.push(row("shift", x, x.date, x.startTime || "", x.title || ("Turno · " + (x.kind || "")), x.kind || "Turno"));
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
      return '<div class="reminder-row' + (linkAttr ? " reminder-row--link" : "") + '"' + linkAttr + '><span class="reminder-time">' + escHtml(r.time || "Todo el día") + '</span>' +
        '<div><b>' + escHtml(r.title) + '</b><small>' + escHtml([kindLabel(r.kind), r.detail].filter(Boolean).join(" · ")) + '</small></div></div>';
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
    if (more > 10) html += '<small class="muted">Y ' + (more - 10) + ' más en tu agenda.</small>';
    html += '<small class="muted">Los avisos con la app cerrada llegan por Apple Calendar, una vez importado el archivo .ics. Dentro de Mi Todo, los recordatorios con fecha y hora suenan mientras la app está abierta.</small></section>';
    return html;
  }

  // Clases y turnos que empiezan pronto (para notificar mientras la app
  // está abierta). nowMs en milisegundos; leadMinutes, antelación.
  function startingSoon(data, nowMs, leadMinutes) {
    var now = new Date(nowMs);
    var today = keyDate(now);
    var lead = (Number(leadMinutes) || 60) * 60000;
    var out = [];
    function check(kind, list, timeField) {
      arr(list).forEach(function (x) {
        if (!x || !isDateKey(x.date) || x.date !== today) return;
        if (kind === "lesson" && x.status === "Cancelada") return;
        var t = String(x[timeField] || "");
        var m = t.match(/^(\d{1,2}):(\d{2})$/);
        if (!m) return;
        var start = new Date(today + "T" + pad(Number(m[1])) + ":" + m[2] + ":00");
        if (!Number.isFinite(start.getTime())) return;
        if (start.getTime() > nowMs && start.getTime() <= nowMs + lead) {
          out.push({ kind: kind, id: x.id, date: today, time: t, title: String(x.title || (kind === "lesson" ? "Clase particular" : "Turno")) });
        }
      });
    }
    check("lesson", data && data.lessons, "time");
    check("shift", data && data.shifts, "startTime");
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
      '<p class="muted" data-sync-count>Se exportarán ' + items.length + ' elemento(s) en el periodo elegido.</p>' +
      '<div class="toolbar"><button class="btn primary" data-sync-download>Descargar archivo .ics</button>' +
      '<button class="btn secondary" data-sync-open-calendar>Ir a la agenda</button></div>' +
      (lastExport ? '<small class="muted">Última exportación: ' + escHtml(lastExport) + '.</small>' : '') +
      '<p class="muted"><b>En tu iPhone:</b> pulsa «Descargar archivo .ics», abre Archivos → Descargas → mi-todo-calendario.ics, pulsa «Añadir todos» y elige el calendario. A partir de ahí los avisos suenan en Apple Calendar aunque Mi Todo esté cerrada.</p>' +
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
        api.toast("Calendario exportado (" + items.length + " elemento(s)). Ábrelo con Apple Calendar.");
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
    planNotifications: planNotifications,
    hideNotificationContent: hideNotificationContent,
    version: "1",
    _test: {
      collectItems: collectItems,
      buildIcs: buildIcs,
      upcomingItems: upcomingItems,
      startingSoon: startingSoon,
      planNotifications: planNotifications,
      hideNotificationContent: hideNotificationContent,
      foldIcsLine: foldIcsLine,
      escapeIcs: escapeIcs,
      icsDateTimeUtc: icsDateTimeUtc
    }
  };

  if (typeof window !== "undefined") window.MiDiaReminders = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
