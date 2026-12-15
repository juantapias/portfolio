"use client";

import { useActionState, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, Camera, FileText, Music2, Upload } from "lucide-react";
import { Button, Field, FormError, Select, Textarea, buttonClass } from "@/components/ui/form";
import { Badge } from "@/components/ui/badge";
import { FormActions } from "@/components/ui/mobile";
import { CONTENT_NETWORKS, contentStatus, dayLabel, formatLabel, formatTime, pillarLabel, type ContentNetwork } from "@/lib/content";
import { parseContentPlan, type ImportRow } from "@/lib/content-import";
import { cn } from "@/lib/utils";
import { importPosts, type ImportState } from "../actions";

const EXAMPLE = `MAR 22  7:00pm  REEL      ENSEÑAR
        "Tu botón de WhatsApp está mal puesto, y no es tu culpa."
        3 arreglos en pantalla, antes/después. CTA: guárdalo.
VIE 25  7:00pm  CARRUSEL  OFERTA
        "Así es una web conmigo: 4 pasos y propuesta gratis."`;

export function ImportForm({ today, existingIds }: { today: string; existingIds: string[] }) {
  const existing = useMemo(() => new Set(existingIds), [existingIds]);
  const [state, action, pending] = useActionState<ImportState, FormData>(importPosts, {});
  const [text, setText] = useState("");
  const [network, setNetwork] = useState<ContentNetwork>("ambas");
  // Filas desmarcadas a mano (por índice); se reinicia al cambiar el texto
  const [toggled, setToggled] = useState<Record<number, boolean>>({});

  const [fileName, setFileName] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  /** Lee un .json/.csv/.tsv/.txt y lo pone en el cuadro (la vista previa se recalcula sola) */
  async function loadFile(file: File | undefined) {
    setFileError(null);
    if (!file) return;
    if (!/\.(json|csv|tsv|txt|md)$/i.test(file.name)) return setFileError("Sube un archivo .json, .csv, .tsv o .txt.");
    if (file.size > 3_000_000) return setFileError("El archivo pesa más de 3 MB: divídelo en partes.");
    const bytes = await file.arrayBuffer();
    // Excel en español a veces guarda en Windows-1252: si no es UTF-8 válido, se lee así (tildes y ñ intactas)
    let content: string;
    try {
      content = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      content = new TextDecoder("windows-1252").decode(bytes);
    }
    setText(content.replace(/^﻿/, ""));
    setToggled({});
    setFileName(file.name);
  }

  const rows = useMemo(() => parseContentPlan(text, { today, network }), [text, today, network]);
  const included = (r: ImportRow, i: number) => toggled[i] ?? r.include;
  const selected = rows.filter(included);

  return (
    <form action={action} className="space-y-6">
      <div className="grid gap-4 md:grid-cols-[1fr_14rem]">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="plan-text" className="text-sm font-medium">Pega tu plan o sube un archivo</label>
            <label className={buttonClass("secondary", "h-9 cursor-pointer has-focus-visible:ring-3 has-focus-visible:ring-ring/25")}>
              <Upload aria-hidden className="size-4" />
              Subir archivo
              <input
                type="file"
                accept=".json,.csv,.tsv,.txt,.md,application/json,text/csv,text/plain"
                className="sr-only"
                onChange={(e) => {
                  loadFile(e.target.files?.[0]);
                  e.target.value = ""; // permite volver a subir el mismo archivo
                }}
              />
            </label>
          </div>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              loadFile(e.dataTransfer.files?.[0]);
            }}
            className={cn("relative rounded-xl", dragging && "ring-3 ring-primary/40")}
          >
            <Textarea
              id="plan-text"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setToggled({});
                setFileName(null);
              }}
              rows={10}
              placeholder={EXAMPLE}
              className="font-mono text-sm md:text-xs"
              spellCheck={false}
            />
            {dragging && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl bg-background/85 text-sm font-medium">
                Suelta el archivo aquí
              </div>
            )}
          </div>
          {fileError ? (
            <p role="alert" className="text-xs text-destructive">{fileError}</p>
          ) : (
            <span className="block text-xs text-muted-foreground">
              {fileName ? (
                <>
                  <FileText aria-hidden className="mr-1 inline size-3.5" />
                  Cargado: <span className="font-medium text-foreground">{fileName}</span>. Revisa la vista previa.
                </>
              ) : (
                "El .json o .csv que exporta tu script del mes (se actualiza por id, sin duplicar), un CSV de Excel o Sheets con encabezados, el plan semanal o líneas como «16/12 7pm Reel: título». También puedes arrastrar el archivo al cuadro."
              )}
            </span>
          )}
        </div>
        <Field label="Red por defecto" hint="Para las filas que no dicen en qué red van">
          <Select value={network} onChange={(e) => setNetwork(e.target.value as ContentNetwork)}>
            {CONTENT_NETWORKS.map((n) => (
              <option key={n.value} value={n.value}>{n.label}</option>
            ))}
          </Select>
        </Field>
      </div>

      {text.trim() && (
        <section aria-labelledby="preview-title">
          <h2 id="preview-title" className="mb-3 text-sm font-semibold">
            Vista previa · {selected.length} de {rows.length} marcada{rows.length === 1 ? "" : "s"}
          </h2>
          {rows.length === 0 ? (
            <p className="rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">
              No encontré publicaciones. Cada una debe empezar con un día («MAR 22», «16/12», «2026-12-16») o venir en una tabla con columnas Fecha y Título.
            </p>
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
              {rows.map((r, i) => {
                const on = included(r, i);
                return (
                  <li key={i}>
                    <label className={cn("flex cursor-pointer items-start gap-3 px-4 py-3", !on && "opacity-55")}>
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={(e) => setToggled((t) => ({ ...t, [i]: e.target.checked }))}
                        className="mt-1 size-4 shrink-0 accent-primary"
                      />
                      <span className="min-w-0 flex-1 text-sm">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                          <span className="font-medium text-foreground">
                            {r.date ? dayLabel(r.date) : "Sin fecha (banco de ideas)"}
                          </span>
                          {r.time && <span className="tabular-nums">{formatTime(`${r.time}:00`)}</span>}
                          <span>{formatLabel(r.format)}</span>
                          <span className="inline-flex gap-0.5" title={CONTENT_NETWORKS.find((n) => n.value === r.network)?.label}>
                            {r.network !== "tiktok" && <Camera aria-hidden className="size-3.5" />}
                            {r.network !== "instagram" && <Music2 aria-hidden className="size-3.5" />}
                            <span className="sr-only">{CONTENT_NETWORKS.find((n) => n.value === r.network)?.label}</span>
                          </span>
                          {r.pillar && <span>{pillarLabel(r.pillar)}</span>}
                          <Badge tone={contentStatus(r.status).tone}>{contentStatus(r.status).label}</Badge>
                          {r.extra?.external_id && (
                            <Badge tone={existing.has(r.extra.external_id) ? "blue" : "green"}>
                              {existing.has(r.extra.external_id) ? "Actualiza" : "Nueva"}
                            </Badge>
                          )}
                        </span>
                        <span className="mt-1 block font-medium">{r.title || <em className="text-muted-foreground">Sin título</em>}</span>
                        {r.hook && r.hook !== r.title && <span className="block text-muted-foreground">«{r.hook}»</span>}
                        {r.script && <span className="mt-0.5 line-clamp-2 block text-xs whitespace-pre-line text-muted-foreground">{r.script}</span>}
                        {r.warnings.map((w) => (
                          <span key={w} className="mt-1 flex items-center gap-1 text-xs text-warning">
                            <AlertTriangle aria-hidden className="size-3.5 shrink-0" />
                            {w}
                          </span>
                        ))}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <input type="hidden" name="rows" value={JSON.stringify(selected)} />
      <FormError message={state.error} />

      <FormActions>
        <Button disabled={pending || selected.length === 0}>
          {pending ? "Importando…" : selected.length ? `Importar ${selected.length} publicaci${selected.length === 1 ? "ón" : "ones"}` : "Importar"}
        </Button>
        <Link href="/calendario" className={buttonClass("ghost", "h-11 md:h-9")}>Cancelar</Link>
      </FormActions>
      <p className="text-xs text-muted-foreground">
        Si una publicación ya existe (misma fecha y título), no se duplica. Después puedes editar cada una en el calendario.
      </p>
    </form>
  );
}
