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
 * 4. El esquema de publicaciones (exportar-calendario.py): el .json o el CSV
 *    «completo» con los 33 campos. El `id` sirve para actualizar al reimportar.
 *
 * Es puro (sin servidor): la vista previa se calcula en el navegador.
 */
import {
  formatLabel,
  isoDate,
  pendingVariables,
  type ChecklistItem,
  type ContentFormat,
  type ContentNetwork,
  type ContentPillar,
  type ContentPost,
  type ContentStatus,
  type HookVariant,
} from "./content";

/** Campos extra del esquema de publicaciones (solo los trae el formato 4) */
export type SchemaFields = Pick<
  ContentPost,
  | "external_id"
  | "source_file"
  | "timezone"
  | "series"
  | "episode"
  | "format_detail"
  | "formula"
  | "duration"
  | "duration_sec"
  | "cta"
  | "measure"
  | "audience"
  | "reference"
  | "notes"
  | "hook_variants"
  | "hook_notes"
  | "beats"
  | "script_notes"
  | "shots"
  | "other_sections"
  | "hashtags"
  | "checklist"
  | "raw"
>;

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
  extra?: SchemaFields;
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

// ─── CSV (con saltos de línea dentro de las celdas entre comillas) ─

export function parseCsv(text: string, sep: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') quoted = false;
      else cur += c;
    } else if (c === '"' && cur.trim() === "") { cur = ""; quoted = true; }
    else if (c === sep) { row.push(cur.trim()); cur = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i++;
      row.push(cur.trim());
      if (row.some((x) => x !== "")) rows.push(row);
      row = [];
      cur = "";
    } else cur += c;
  }
  row.push(cur.trim());
  if (row.some((x) => x !== "")) rows.push(row);
  return rows;
}

function detectSeparator(text: string) {
  const first = text.replace(/^\uFEFF/, "").split(/\r?\n/).find((l) => l.trim());
  if (!first) return null;
  return first.includes("\t") ? "\t" : first.split(";").length > 2 ? ";" : first.split(",").length > 2 ? "," : null;
}

// ─── Formato 2: tabla (Excel, Sheets, CSV) ─────────────────────────

const COLUMNS: [RegExp, keyof ImportRow | "raw_date"][] = [
  [/^(fecha|dia|date)$/, "raw_date"],
  [/^(hora|time)$/, "time"],
  [/^(red|redes|network|plataforma|canal)$/, "network"],
  [/^(formato|format|tipo)$/, "format"],
  [/^(pilar|pillar|categoria|objetivo)$/, "pillar"],
  [/^(titulo|title|tema|idea|nombre)$/, "title"],
  [/^(gancho|hook)$/, "hook"],
  [/^(guion|guion_completo|script|slides|notas|descripcion)$/, "script"],
  [/^(caption|copy|texto|copy del post)$/, "caption"],
  [/^(estado|status)$/, "status"],
];

function isTable(headers: string[]) {
  const h = headers.map(strip);
  const known = h.filter((x) => COLUMNS.some(([re]) => re.test(x)));
  return known.length >= 2 && h.some((x) => /^(fecha|dia|date|titulo|title|tema|idea)$/.test(x));
}

function parseTable(table: string[][], today: string, network: ContentNetwork): ImportRow[] {
  const headers = table[0].map((h) => COLUMNS.find(([re]) => re.test(strip(h)))?.[1] ?? null);
  return table.slice(1).map((cells) => {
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
    const row = {
      include: Boolean(title),
      date,
      time: parseTime(get("time")),
      title: title.length > 120 ? `${title.slice(0, 117)}…` : title,
      network: parseNetwork(get("network"), network),
      format: format ?? "reel",
      pillar: matchWord(PILLAR_WORDS, get("pillar")) ?? null,
      status: !date && (status === "programado" || status === "publicado") ? ("idea" as const) : status,
      hook,
      script,
      caption: get("caption") || null,
      warnings,
    };
    const vars = pendingVariables(row);
    if (vars.length) warnings.push(variablesWarning(vars));
    return row;
  });
}

// ─── Formato 4: esquema de publicaciones (JSON o CSV completo) ─────

const variablesWarning = (vars: string[]) =>
  `${vars.length} variable${vars.length === 1 ? "" : "s"} sin llenar: ${vars.slice(0, 3).join(", ")}${vars.length > 3 ? "…" : ""}`;

const str = (v: unknown) => (typeof v === "string" ? v.trim() || null : typeof v === "number" ? String(v) : null);
const num = (v: unknown) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
};
/** Lista: arreglo, o en el CSV completo una entrada por línea */
const lines = (v: unknown): string[] =>
  Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean) : typeof v === "string" ? v.split(/\r?\n/).map((x) => x.trim()).filter(Boolean) : [];

function variants(v: unknown): HookVariant[] {
  if (Array.isArray(v)) {
    return v
      .filter((x) => x && typeof x === "object" && typeof (x as HookVariant).texto === "string")
      .map((x) => ({ etiqueta: String((x as HookVariant).etiqueta ?? ""), principal: Boolean((x as HookVariant).principal), texto: (x as HookVariant).texto }));
  }
  // CSV: «Principal (dicho y en pantalla): texto»
  return lines(v).map((l, i) => {
    const m = l.match(/^([^:]{1,60}):\s*(.+)$/);
    const etiqueta = m ? m[1].trim() : i === 0 ? "Principal" : `Variante ${i}`;
    return { etiqueta, principal: /principal/i.test(etiqueta) || (!m && i === 0), texto: m ? m[2].trim() : l };
  });
}

function beats(v: unknown): Record<string, string>[] {
  if (Array.isArray(v)) {
    return v
      .filter((x) => x && typeof x === "object")
      .map((x) => Object.fromEntries(Object.entries(x as object).map(([k, val]) => [k, String(val ?? "")])));
  }
  // CSV: «tiempo: 0:00 | en_pantalla: … | voz: …»
  return lines(v).map((l) =>
    Object.fromEntries(
      l.split(/\s+\|\s+/).map((part) => {
        const m = part.match(/^([a-z_]+):\s*([\s\S]*)$/i);
        return m ? [m[1], m[2].trim()] : ["texto", part.trim()];
      }),
    ),
  );
}

function checklist(v: unknown): ChecklistItem[] {
  if (Array.isArray(v)) {
    return v
      .map((x) => (typeof x === "string" ? { tarea: x, hecho: false } : { tarea: String((x as ChecklistItem)?.tarea ?? ""), hecho: Boolean((x as ChecklistItem)?.hecho) }))
      .filter((x) => x.tarea.trim());
  }
  // CSV: «☐ tarea» / «☑ tarea»
  return lines(v).map((l) => ({ tarea: l.replace(/^[☐☑✓✔x\-*]\s*/i, "").trim(), hecho: /^[☑✓✔]/.test(l) }));
}

function sections(v: unknown): SchemaFields["other_sections"] {
  if (Array.isArray(v)) {
    return v
      .filter((x) => x && typeof x === "object")
      .map((x) => {
        const o = x as Record<string, unknown>;
        return { titulo: String(o.titulo ?? ""), markdown: String(o.markdown ?? ""), tabla: Array.isArray(o.tabla) ? (o.tabla as Record<string, string>[]) : [] };
      });
  }
  // CSV: markdown con «## Título» por sección
  const text = typeof v === "string" ? v.trim() : "";
  if (!text) return [];
  return text
    .split(/^##\s+/m)
    .filter((x) => x.trim())
    .map((chunk) => {
      const [first, ...rest] = chunk.split(/\r?\n/);
      return { titulo: first.trim(), markdown: rest.join("\n").trim(), tabla: [] };
    });
}

function hashtags(v: unknown) {
  const list = Array.isArray(v) ? v.map(String) : typeof v === "string" ? v.split(/\s+/) : [];
  return list.map((h) => h.trim()).filter((h) => /^#\S+/.test(h));
}

function fromSchema(o: Record<string, unknown>, today: string, network: ContentNetwork): ImportRow {
  const warnings: string[] = [];
  const date = str(o.fecha) && /^\d{4}-\d{2}-\d{2}$/.test(String(o.fecha)) ? String(o.fecha) : str(o.fecha) ? parseDate(String(o.fecha), today) : null;
  if (o.fecha && !date) warnings.push(`No se entendió la fecha «${o.fecha}»`);
  if (date && date < today) warnings.push("La fecha ya pasó");
  const tz = str(o.zona_horaria);
  if (tz && tz !== "America/Bogota") warnings.push(`Zona horaria ${tz}: la hora se guarda tal cual, como hora de Colombia`);

  const redes = lines(o.redes).join(" ");
  const format = matchWord(FORMAT_WORDS, str(o.formato)?.split(/\s+/)[0] ?? "") ?? "reel";
  const hook = str(o.gancho);
  const script = str(o.guion_completo);
  const title = str(o.titulo) ?? hook ?? "";
  let status = matchWord(STATUS_WORDS, str(o.estado) ?? "") ?? (hook || script ? "guion" : "idea");
  if (!date && (status === "programado" || status === "publicado")) {
    warnings.push("Sin fecha: se importará como idea");
    status = "idea";
  }
  const extra: SchemaFields = {
    external_id: str(o.id),
    source_file: str(o.archivo),
    timezone: tz ?? "America/Bogota",
    series: str(o.serie),
    episode: num(o.episodio),
    format_detail: str(o.formato_detalle),
    formula: str(o.formula),
    duration: str(o.duracion),
    duration_sec: num(o.duracion_seg),
    cta: str(o.pedido),
    measure: str(o.se_mide_por),
    audience: str(o.para_quien),
    reference: str(o.referencia),
    notes: str(o.notas),
    hook_variants: variants(o.gancho_variantes),
    hook_notes: str(o.gancho_notas),
    beats: beats(o.guion_beats),
    script_notes: str(o.guion_notas),
    shots: lines(o.que_grabar),
    other_sections: sections(o.otras_secciones),
    hashtags: hashtags(o.hashtags),
    checklist: checklist(o.antes_de_publicar),
    raw: o,
  };
  if (!extra.external_id) warnings.push("Sin id: al reimportar se compara por fecha y título");
  const row: ImportRow = {
    include: Boolean(title),
    date,
    time: parseTime(str(o.hora) ?? ""),
    title,
    network: parseNetwork(redes, network),
    format,
    pillar: matchWord(PILLAR_WORDS, str(o.pilar) ?? "") ?? null,
    status,
    hook,
    script,
    caption: str(o.caption),
    warnings,
    extra,
  };
  const vars = pendingVariables({ ...row, beats: extra.beats, hook_variants: extra.hook_variants });
  if (vars.length) warnings.push(variablesWarning(vars));
  if (!title) warnings.push("Sin título");
  return row;
}

/** ¿El texto es el .json del esquema? (objeto con `publicaciones` o un arreglo de publicaciones) */
function parseSchemaJson(text: string): Record<string, unknown>[] | null {
  const t = text.trim();
  if (!t.startsWith("{") && !t.startsWith("[")) return null;
  try {
    const data = JSON.parse(t);
    const list = Array.isArray(data) ? data : Array.isArray(data?.publicaciones) ? data.publicaciones : null;
    return list ? list.filter((x: unknown) => x && typeof x === "object") : null;
  } catch {
    throw new Error("El JSON no es válido: revisa que esté completo (empieza con { y termina con }).");
  }
}

const isSchemaCsv = (headers: string[]) => {
  const h = headers.map((x) => x.trim().toLowerCase());
  return h.includes("id") && h.includes("fecha") && (h.includes("guion_completo") || h.includes("gancho_variantes"));
};

export function parseContentPlan(text: string, opts: { today: string; network: ContentNetwork }): ImportRow[] {
  if (!text.trim()) return [];
  const json = parseSchemaJson(text);
  if (json) return json.map((o) => fromSchema(o, opts.today, opts.network));

  const sep = detectSeparator(text);
  if (sep) {
    const table = parseCsv(text, sep);
    if (table.length && isSchemaCsv(table[0])) {
      const headers = table[0].map((h) => h.trim().toLowerCase());
      return table.slice(1).map((cells) => fromSchema(Object.fromEntries(headers.map((h, i) => [h, cells[i] ?? ""])), opts.today, opts.network));
    }
    if (table.length && isTable(table[0])) return parseTable(table, opts.today, opts.network);
  }
  return parseFreeText(text, opts.today, opts.network);
}
