"use client";

import { useActionState, useOptimistic, useRef, useState, useTransition } from "react";
import { Check, Copy } from "lucide-react";
import { Select } from "@/components/ui/form";
import { CONTENT_STATUSES, type ChecklistItem, type ContentStatus } from "@/lib/content";
import { cn } from "@/lib/utils";
import { changeStatus, toggleChecklist, type FormState } from "../actions";

/** Cambio rápido de estado desde la ficha. Programar con variables {{…}} sin llenar devuelve un aviso. */
export function StatusControl({ id, status }: { id: string; status: ContentStatus }) {
  const [state, action, pending] = useActionState<FormState, FormData>(changeStatus, {});
  const formRef = useRef<HTMLFormElement>(null);
  return (
    <form ref={formRef} action={action} className="space-y-1">
      <input type="hidden" name="id" value={id} />
      <label className="sr-only" htmlFor="status-quick">Estado</label>
      <Select
        id="status-quick"
        name="status"
        defaultValue={status}
        key={status}
        disabled={pending}
        onChange={() => formRef.current?.requestSubmit()}
        className="w-auto min-w-40"
      >
        {CONTENT_STATUSES.map((s) => (
          <option key={s.value} value={s.value}>{s.label}</option>
        ))}
      </Select>
      {state.error && <p role="alert" className="max-w-xs text-xs text-destructive">{state.error}</p>}
    </form>
  );
}

/** Checklist «Antes de publicar»: se marca al instante y se guarda en segundo plano */
export function Checklist({ id, items }: { id: string; items: ChecklistItem[] }) {
  const [optimistic, setOptimistic] = useOptimistic(items, (list, change: { i: number; hecho: boolean }) =>
    list.map((it, i) => (i === change.i ? { ...it, hecho: change.hecho } : it)),
  );
  const [, startTransition] = useTransition();
  const done = optimistic.filter((x) => x.hecho).length;

  return (
    <div>
      <p className="mb-3 text-xs text-muted-foreground">
        {done} de {optimistic.length} hecha{optimistic.length === 1 ? "" : "s"}
      </p>
      <ul className="space-y-2.5">
        {optimistic.map((it, i) => (
          <li key={i}>
            <label className="flex cursor-pointer items-start gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={it.hecho}
                onChange={(e) => {
                  const hecho = e.target.checked;
                  startTransition(async () => {
                    setOptimistic({ i, hecho });
                    await toggleChecklist(id, i, hecho);
                  });
                }}
                className="mt-0.5 size-4 shrink-0 accent-primary"
              />
              <span className={cn(it.hecho && "text-muted-foreground line-through")}>{it.tarea}</span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Botón para copiar el caption (con hashtags) y pegarlo en Instagram o TikTok */
export function CopyButton({ text, label = "Copiar" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }}
      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border px-3 text-xs font-medium transition-colors hover:bg-accent"
    >
      {copied ? <Check aria-hidden className="size-3.5 text-success" /> : <Copy aria-hidden className="size-3.5" />}
      <span aria-live="polite">{copied ? "Copiado" : label}</span>
    </button>
  );
}
