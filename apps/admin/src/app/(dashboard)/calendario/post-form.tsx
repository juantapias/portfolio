"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Camera, Music2 } from "lucide-react";
import { Button, Field, FormError, Input, Select, Textarea, buttonClass } from "@/components/ui/form";
import { DatePicker } from "@/components/ui/date-picker";
import { FormActions } from "@/components/ui/mobile";
import {
  CONTENT_FORMATS,
  CONTENT_NETWORKS,
  CONTENT_PILLARS,
  CONTENT_STATUSES,
  DEFAULT_TIME,
  TIME_PRESETS,
  type ContentPost,
} from "@/lib/content";
import { cn } from "@/lib/utils";
import { savePost, type FormState } from "./actions";

const NETWORK_ICONS = { ambas: [Camera, Music2], instagram: [Camera], tiktok: [Music2] } as const;

export function PostForm({ post, defaultDate }: { post?: ContentPost; defaultDate?: string | null }) {
  const [state, action, pending] = useActionState<FormState, FormData>(savePost, {});
  const [network, setNetwork] = useState<string>(post?.network ?? "ambas");
  const [status, setStatus] = useState<string>(post?.status ?? (defaultDate ? "guion" : "idea"));
  const [time, setTime] = useState(post?.scheduled_time?.slice(0, 5) ?? (post ? "" : DEFAULT_TIME));
  const [pillar, setPillar] = useState(post?.pillar ?? "");
  const pillarHint = CONTENT_PILLARS.find((p) => p.value === pillar)?.hint;
  const cancelHref = post ? `/calendario/${post.id}` : defaultDate ? `/calendario?mes=${defaultDate.slice(0, 7)}` : "/calendario";

  return (
    <form action={action} className="space-y-8">
      {post && <input type="hidden" name="id" value={post.id} />}

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 text-sm font-semibold">La pieza</legend>
        <Field label="Título *" hint="Para ti: de qué va, en pocas palabras" className="sm:col-span-2">
          <Input name="title" required defaultValue={post?.title} autoFocus={!post} placeholder="Tu botón de WhatsApp está mal puesto" />
        </Field>

        <div className="space-y-1.5 sm:col-span-2">
          <span className="text-sm font-medium" id="network-label">Red</span>
          <div role="radiogroup" aria-labelledby="network-label" className="flex flex-wrap gap-2">
            {CONTENT_NETWORKS.map((n) => {
              const Icons = NETWORK_ICONS[n.value];
              const on = network === n.value;
              return (
                <label
                  key={n.value}
                  className={cn(
                    "pressable inline-flex h-11 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm transition-colors md:h-9",
                    "has-focus-visible:ring-3 has-focus-visible:ring-ring/25",
                    on ? "border-primary bg-primary/10 font-medium text-foreground" : "border-border bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  <input type="radio" name="network" value={n.value} checked={on} onChange={() => setNetwork(n.value)} className="sr-only" />
                  <span aria-hidden className="flex gap-0.5">
                    {Icons.map((Icon, i) => (
                      <Icon key={i} className="size-4" />
                    ))}
                  </span>
                  {n.label}
                </label>
              );
            })}
          </div>
        </div>

        <Field label="Formato">
          <Select name="format" defaultValue={post?.format ?? "reel"}>
            {CONTENT_FORMATS.map((f) => (
              <option key={f.value} value={f.value}>{f.label}</option>
            ))}
          </Select>
        </Field>
        <Field label="Pilar" hint={pillarHint ?? "Qué trabajo hace esta pieza en tu estrategia"}>
          <Select name="pillar" value={pillar} onChange={(e) => setPillar(e.target.value)}>
            <option value="">Sin pilar</option>
            {CONTENT_PILLARS.map((p) => (
              <option key={p.value} value={p.value}>{p.label}</option>
            ))}
          </Select>
        </Field>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 text-sm font-semibold">Cuándo</legend>
        <Field label="Fecha" hint="Déjala vacía para guardarla en el banco de ideas">
          <DatePicker name="scheduled_date" defaultValue={post ? post.scheduled_date : defaultDate} placeholder="Sin fecha (idea)" presets />
        </Field>
        <div className="space-y-1.5">
          <label htmlFor="scheduled_time" className="text-sm font-medium">Hora</label>
          <Input id="scheduled_time" name="scheduled_time" type="time" value={time} onChange={(e) => setTime(e.target.value)} step={900} />
          <div className="flex flex-wrap gap-1.5">
            {TIME_PRESETS.map((t) => (
              <button
                key={t.value}
                type="button"
                onClick={() => setTime(t.value)}
                className={cn(
                  "rounded-full px-2.5 py-1 text-xs transition-colors",
                  time === t.value ? "bg-primary/15 font-medium text-foreground" : "bg-muted text-muted-foreground hover:text-foreground",
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
          <span className="block text-xs text-muted-foreground">
            Hora de Colombia. Revisa tus{" "}
            <Link href="/redes?red=horarios" className="text-brand hover:underline">mejores horarios</Link>.
          </span>
        </div>
        <Field label="Estado">
          <Select name="status" value={status} onChange={(e) => setStatus(e.target.value)}>
            {CONTENT_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </Select>
        </Field>
        {status === "publicado" && (
          <Field label="Enlace de la publicación" hint="Para volver a ella desde el calendario">
            <Input name="published_url" type="url" defaultValue={post?.published_url ?? ""} placeholder="https://www.instagram.com/reel/…" />
          </Field>
        )}
      </fieldset>

      <fieldset className="grid gap-4">
        <legend className="mb-3 text-sm font-semibold">Contenido</legend>
        <Field label="Gancho" hint="Lo que se dice o se lee en el primer segundo">
          <Input name="hook" defaultValue={post?.hook ?? ""} placeholder="«Tu botón de WhatsApp está mal puesto, y no es tu culpa.»" />
        </Field>
        <Field label="Guion o slides" hint="Una línea por toma o por slide">
          <Textarea name="script" rows={7} defaultValue={post?.script ?? ""} />
        </Field>
        <Field label="Caption">
          <Textarea name="caption" rows={4} defaultValue={post?.caption ?? ""} />
        </Field>
      </fieldset>

      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 text-sm font-semibold">Objetivo</legend>
        <Field label="Llamado a la acción (CTA)" hint="Lo único que le pides a quien lo ve">
          <Input name="cta" defaultValue={post?.cta ?? ""} placeholder="Comenta WEB y te mando la guía" />
        </Field>
        <Field label="Qué medir" hint="La métrica que dice si funcionó">
          <Input name="measure" defaultValue={post?.measure ?? ""} placeholder="Comentarios con la palabra clave" />
        </Field>
        <Field label="Serie">
          <Input name="series" defaultValue={post?.series ?? ""} placeholder="Errores de web" />
        </Field>
        <Field label="Episodio">
          <Input name="episode" type="number" min={1} inputMode="numeric" defaultValue={post?.episode ?? ""} />
        </Field>
      </fieldset>

      <FormError message={state.error} />

      <FormActions>
        <Button disabled={pending}>{pending ? "Guardando…" : post ? "Guardar cambios" : "Guardar publicación"}</Button>
        <Link href={cancelHref} className={buttonClass("ghost", "h-11 md:h-9")}>Cancelar</Link>
      </FormActions>
    </form>
  );
}
