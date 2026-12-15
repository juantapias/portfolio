/**
 * Importar un plan de contenido pegado como texto. Entiende tres formas:
 *
 * 1. El plan semanal (como el de /ig-plan):
 *      MAR 24  7:00pm  REEL      ENSEÑAR   #7  Wrong Way, Right Way
 *              "Tu botón de WhatsApp está mal puesto, y no es tu culpa."
 *              Misma estructura del reel del formulario…
 * 2. Una tabla copiada de Excel / Google Sheets o un CSV con encabezados
 *    (Fecha, Hora, Red, Formato, Pilar, Título, Gancho, Guion, Caption, Estado).
 * 3. Líneas sueltas que empiezan por fecha: «16/12 7pm Reel: Título».
 *
 * Es puro (sin servidor): la vista previa se calcula en el navegador.
 */
import { formatLabel, isoDate, type ContentFormat, type ContentNetwork, type ContentPillar, type ContentStatus } from "./content";

export interface ImportRow {
  include: boolean;
  date: string | null;
  time: string | null; // HH:MM
  title: string;
  network: ContentNetwork;
  format: ContentFormat;
  pillar: ContentPillar | null;
  status: ContentStatus;
  hook: string | null;
  script: string | null;
  caption: string | null;
  warnings: string[];
}

const strip = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const WEEKDAYS = ["lun", "mar", "mie", "jue", "vie", "sab", "dom"];

// ─── Palabras clave ────────────────────────────────────────────────

const FORMAT_WORDS: [RegExp, ContentFormat][] = [
  [/^(reels?|videos?|tiktoks?)$/, "reel"],
  [/^(carrusel(es)?|carousel|slides)$/, "carrusel"],
  [/^(historias?|stories|story)$/, "historia"],
  [/^(post|posts|foto|fotos|imagen)$/, "post"],
  [/^(live|directo|vivo)$/, "live"],
];
const PILLAR_WORDS: [RegExp, ContentPillar][] = [
  [/^(ensenar|educar|educativo|tutorial)$/, "ensenar"],
  [/^(prueba|resultados?|caso)$/, "prueba"],
  [/^(oferta|venta|vender)$/, "oferta"],
  [/^(opinion|postura)$/, "opinion"],
  [/^(historia|storytelling)$/, "historia"],
];
const STATUS_WORDS: [RegExp, ContentStatus][] = [
  [/^idea/, "idea"],
  [/^gui[oó]n|^escrito/, "guion"],
  [/^(produc|grab|edit)/, "produccion"],
  [/^program/, "programado"],
  [/^publicad/, "publicado"],
];

const matchWord = <T,>(list: [RegExp, T][], word: string) => list.find(([re]) => re.test(strip(word)))?.[1];

export function parseNetwork(value: string, fallback: ContentNetwork): ContentNetwork {
  const v = strip(value);
  if (!v) return fallback;
  const ig = /\b(ig|instagram|insta)\b/.test(v);
  const tt = /\b(tt|tiktok|tik tok)\b/.test(v);
  if ((ig && tt) || /\b(ambas|ambos|both|todas)\b/.test(v)) return "ambas";
  if (ig) return "instagram";
  if (tt) return "tiktok";
  return fallback;
}

/** «7:00pm», «7pm», «19:00», «7:00 p. m.» → "19:00" */
const TIME_RE = /\b(\d{1,2})(?::(\d{2}))?\s*(a\.?\s?m\.?|p\.?\s?m\.?)(?=\s|$|[^a-z])|\b([01]?\d|2[0-3]):([0-5]\d)\b/i;
export function parseTime(value: string): string | null {
  const m = value.match(TIME_RE);
  if (!m) return null;
  let h: number, min: number;
  if (m[3]) {
    h = Number(m[1]) % 12;
    min = Number(m[2] ?? 0);
    if (/p/i.test(m[3])) h += 12;
  } else {
    h = Number(m[4]);
    min = Number(m[5]);
  }
  if (h > 23 || min > 59) return null;
  return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

// ─── Fechas ────────────────────────────────────────────────────────

const validDate = (y: number, m: number, d: number) => {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};
const weekdayOf = (iso: string) => (new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7;

/** Año más cercano a hoy para un día/mes sin año (un plan es casi siempre de este mes o el siguiente) */
function nearestYear(month: number, day: number, today: string) {
  const ty = Number(today.slice(0, 4));
  const candidates = [ty - 1, ty, ty + 1].filter((y) => validDate(y, month, day));
  const t = Date.parse(`${today}T12:00:00Z`);
  // Preferimos fechas de los últimos 60 días en adelante
  return candidates.sort((a, b) => {
    const da = Date.parse(`${isoDate(a, month, day)}T12:00:00Z`) - t;
    const db = Date.parse(`${isoDate(b, month, day)}T12:00:00Z`) - t;
    const score = (x: number) => (x < -60 * 864e5 ? Math.abs(x) * 3 : Math.abs(x));
    return score(da) - score(db);
  })[0];
}

/** «2026-12-16», «16/12/2026», «16/12», «16 dic», «16 de diciembre de 2026» */
export function parseDate(value: string, today: string): string | null {
  const v = strip(value);
  let m = v.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (m) return validDate(+m[1], +m[2], +m[3]) ? isoDate(+m[1], +m[2], +m[3]) : null;
  m = v.match(/\b(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{2,4}))?\b/);
  if (m) {
    const d = +m[1], mo = +m[2];
    const y = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : nearestYear(mo, d, today);
    return y && validDate(y, mo, d) ? isoDate(y, mo, d) : null;
  }
  m = v.match(/\b(\d{1,2})\s+(?:de\s+)?([a-z]{3})[a-z]*\.?(?:\s+(?:de\s+)?(\d{4}))?/);
  if (m && MONTHS.includes(m[2])) {
    const d = +m[1], mo = MONTHS.indexOf(m[2]) + 1;
    const y = m[3] ? +m[3] : nearestYear(mo, d, today);
    return y && validDate(y, mo, d) ? isoDate(y, mo, d) : null;
  }
  return null;
}

/** Mes y año de referencia de un plan: «Plan semanal · 23 al 29 de noviembre de 2026», «SEMANA DEL 23 NOV» */
function contextMonth(text: string, today: string) {
  const v = strip(text);
  const m = v.match(/\b(\d{1,2})\s+(?:al\s+\d{1,2}\s+)?(?:de\s+)?(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)[a-z]*\.?(?:\s+(?:de\s+)?(\d{4}))?/);
  if (!m) return null;
  const month = MONTHS.indexOf(m[2]) + 1;
  const year = m[3] ? +m[3] : nearestYear(month, +m[1], today);
  return year ? { year, month } : null;
}

// ─── Formato 1 y 3: texto libre ────────────────────────────────────

const DAY_LINE = /^\s*(lun|mar|mie|jue|vie|sab|dom)[a-z]*\.?\s+(\d{1,2})\b\s*(.*)$/i;
const DATE_LINE = /^\s*(\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/.]\d{1,2}(?:[/.]\d{2,4})?)\b\s*[-–·:]?\s*(.*)$/;
/** Encabezado de otra sección del plan («HISTORIAS  todos los días», «INTERACCIÓN …»): cierra el bloque */
const SECTION_LINE = /^[A-ZÁÉÍÓÚÑ]{4,}(\s|$)/;
const QUOTED = /^\s*["“«](.+?)["”»]\s*$/;

/** Separa hora, formato, pilar, fórmula (#7 …) y título del resto de la línea */
function parseHead(rest: string) {
  let text = rest;
  const time = parseTime(text);
  if (time) text = text.replace(TIME_RE, " ");
  let format: ContentFormat | undefined;
  let pillar: ContentPillar | undefined;
  // «solo interacción + historias», «descanso»: días sin publicación en el feed
  const restDay = /^\s*(solo|sin publicaci|descanso|libre)/i.test(text);
  const words = text.split(/(\s+)/);
  const kept: string[] = [];
  let position = 0;
  for (const w of words) {
    if (w.trim()) position++;
    const clean = w.replace(/[(),:;]/g, "");
    // El formato va al principio de la línea («7pm REEL …»), no en medio de una frase
    if (!format && !restDay && position <= 3) {
      const f = matchWord(FORMAT_WORDS, clean);
      if (f) { format = f; continue; }
    }
    if (!pillar && format) {
      // El pilar se busca después del formato: «HISTORIA» antes del formato sería otra cosa
      const p = matchWord(PILLAR_WORDS, clean);
      if (p) { pillar = p; continue; }
    }
    kept.push(w);
  }
  const remaining = kept.join("").replace(/\s+/g, " ").replace(/^[\s:·–-]+|[\s:·–-]+$/g, "");
  // «#7 Wrong Way, Right Way» (fórmula del gancho) o «(nota)»: van a las notas, no al título
  const note = /^#\d+\s+.+/.test(remaining) || /^\(.*\)$/.test(remaining) ? remaining : null;
  return { time, format, pillar: pillar ?? null, title: note ? null : remaining || null, formula: note };
}

function parseFreeText(text: string, today: string, network: ContentNetwork): ImportRow[] {
  const ctx = contextMonth(text, today);
  const rows: ImportRow[] = [];
  let current: (ImportRow & { _lines: string[] }) | null = null;
  let prevDay = 0;
  let month = ctx?.month ?? Number(today.slice(5, 7));
  let year = ctx?.year ?? Number(today.slice(0, 4));

  const close = () => {
    if (!current) return;
    const hookLine = current._lines.find((l) => QUOTED.test(l));
    const hook = current.hook ?? (hookLine ? hookLine.match(QUOTED)![1].trim() : null);
    const body = current._lines.filter((l) => l !== hookLine).map((l) => l.trim()).filter(Boolean);
    const script = [current.script, ...body].filter(Boolean).join("\n") || null;
    if (!current.title) current.title = hook ? (hook.length > 90 ? `${hook.slice(0, 87)}…` : hook) : `${formatLabel(current.format)} sin título`;
    rows.push({ ...current, hook, script, status: hook || script ? "guion" : "idea", _lines: undefined } as unknown as ImportRow);
    current = null;
  };

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\t/g, "  ");
    if (/^\s*```/.test(line)) continue;
    const day = line.match(DAY_LINE);
    const dated = day ? null : line.match(DATE_LINE);

    if (day || dated) {
      close();
      let date: string | null = null;
      const warnings: string[] = [];
      let rest: string;
      if (day) {
        const d = Number(day[2]);
        if (prevDay && d < prevDay) { // pasó al mes siguiente (p. ej. 30 → 1)
          month = month === 12 ? 1 : month + 1;
          if (month === 1) year++;
        }
        prevDay = d;
        if (!ctx && rows.length === 0 && d < Number(today.slice(8, 10)) - 15) { // sin mes: el próximo
          month = month === 12 ? 1 : month + 1;
          if (month === 1) year++;
        }
        date = validDate(year, month, d) ? isoDate(year, month, d) : null;
        const wd = WEEKDAYS.indexOf(strip(day[1]).slice(0, 3));
        if (date && wd >= 0 && weekdayOf(date) !== wd) warnings.push(`El ${day[1]} ${d} no cae ese día de la semana: revisa la fecha`);
        rest = day[3];
      } else {
        date = parseDate(dated![1], today);
        rest = dated![2];
      }
      const head = parseHead(rest);
      if (!date) warnings.push("No se entendió la fecha");
      const isPost = Boolean(head.format);
      if (!isPost) warnings.push("No parece una publicación (sin formato: reel, carrusel…)");
      if (date && date < today) warnings.push("La fecha ya pasó");
      current = {
        include: isPost,
        date,
        time: head.time,
        title: head.title ?? "",
        network,
        format: head.format ?? "reel",
        pillar: head.pillar,
        status: "idea",
        hook: null,
        script: head.formula ? (head.formula.startsWith("#") ? `Fórmula: ${head.formula}` : head.formula.slice(1, -1)) : null,
        caption: null,
        warnings,
        _lines: [],
      };
      continue;
    }

    if (!current) continue;
    if (line.trim() === "" || (SECTION_LINE.test(line) && !/^\s/.test(line))) {
      close();
      continue;
    }
    current._lines.push(line);
  }
  close();
  return rows;
}

// ─── Formato 2: tabla (Excel, Sheets, CSV) ─────────────────────────

function splitRow(line: string, sep: string) {
  const out: string[] = [];
  let cur = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"' && cur.trim() === "") quoted = true;
    else if (c === sep) { out.push(cur.trim()); cur = ""; }
    else cur += c;
  }
  out.push(cur.trim());
  return out;
}

const COLUMNS: [RegExp, keyof ImportRow | "raw_date"][] = [
  [/^(fecha|dia|date)$/, "raw_date"],
  [/^(hora|time)$/, "time"],
  [/^(red|redes|network|plataforma|canal)$/, "network"],
  [/^(formato|format|tipo)$/, "format"],
  [/^(pilar|pillar|categoria|objetivo)$/, "pillar"],
  [/^(titulo|title|tema|idea|nombre)$/, "title"],
  [/^(gancho|hook)$/, "hook"],
  [/^(guion|script|slides|notas|descripcion)$/, "script"],
  [/^(caption|copy|texto|copy del post)$/, "caption"],
  [/^(estado|status)$/, "status"],
];

function looksLikeTable(text: string) {
  const first = text.split(/\r?\n/).find((l) => l.trim());
  if (!first) return null;
  const sep = first.includes("\t") ? "\t" : first.split(";").length > 2 ? ";" : first.split(",").length > 2 ? "," : null;
  if (!sep) return null;
  const headers = splitRow(first, sep).map(strip);
  const known = headers.filter((h) => COLUMNS.some(([re]) => re.test(h)));
  return known.length >= 2 && headers.some((h) => /^(fecha|dia|date|titulo|title|tema|idea)$/.test(h)) ? sep : null;
}

function parseTable(text: string, sep: string, today: string, network: ContentNetwork): ImportRow[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const headers = splitRow(lines[0], sep).map((h) => COLUMNS.find(([re]) => re.test(strip(h)))?.[1] ?? null);
  return lines.slice(1).map((line) => {
    const cells = splitRow(line, sep);
    const get = (key: string) => cells[headers.indexOf(key as never)] ?? "";
    const warnings: string[] = [];
    const rawDate = get("raw_date");
    const date = rawDate ? parseDate(rawDate, today) : null;
    if (rawDate && !date) warnings.push(`No se entendió la fecha «${rawDate}»`);
    if (date && date < today) warnings.push("La fecha ya pasó");
    const format = matchWord(FORMAT_WORDS, get("format").split(/\s+/)[0] ?? "");
    if (get("format") && !format) warnings.push(`Formato «${get("format")}» desconocido: queda como reel`);
    const hook = get("hook") || null;
    const script = get("script") || null;
    const title = get("title") || hook || "";
    const status = matchWord(STATUS_WORDS, get("status")) ?? (hook || script ? "guion" : "idea");
    if ((status === "programado" || status === "publicado") && !date) warnings.push("Sin fecha: se importará como idea");
    if (!title) warnings.push("Sin título");
    return {
      include: Boolean(title),
      date,
      time: parseTime(get("time")),
      title: title.length > 120 ? `${title.slice(0, 117)}…` : title,
      network: parseNetwork(get("network"), network),
      format: format ?? "reel",
      pillar: matchWord(PILLAR_WORDS, get("pillar")) ?? null,
      status: !date && (status === "programado" || status === "publicado") ? "idea" : status,
      hook,
      script,
      caption: get("caption") || null,
      warnings,
    };
  });
}

export function parseContentPlan(text: string, opts: { today: string; network: ContentNetwork }): ImportRow[] {
  if (!text.trim()) return [];
  const sep = looksLikeTable(text);
  return sep ? parseTable(text, sep, opts.today, opts.network) : parseFreeText(text, opts.today, opts.network);
}

