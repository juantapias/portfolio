"use client";

import { useMemo, useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CalendarClock, ChevronDown, Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input, Select, buttonClass } from "@/components/ui/form";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { LEAD_STATUSES, isFollowUpDue, leadStatus, sourceLabel } from "@/lib/crm";
import { formatDate, formatMoney } from "@/lib/format";
import type { Lead, LeadStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { moveLead } from "./actions";

type Move = { id: string; status: LeadStatus };
type Notice = { text: string; undo?: Move };

const normalize = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const haystack = (l: Lead) =>
  normalize([l.name, l.company, l.email, l.phone, l.phone?.replace(/\D/g, ""), l.ref, l.form_data?.service].filter(Boolean).join(" "));

/**
 * Lista de leads con la etapa como chip. Los filtros se aplican en el navegador (son
 * inmediatos) y viven en la URL, para no perderlos al recargar o volver atrás.
 */
export function LeadList({ leads, today }: { leads: Lead[]; today: string }) {
  const params = useSearchParams();
  const status = LEAD_STATUSES.find((s) => s.value === params.get("estado"))?.value ?? null;
  const source = params.get("origen") ?? "";
  const dueOnly = params.get("seguimiento") === "1";

  // La URL se actualiza con retraso: el texto se escribe en estado local para no perder teclas
  const urlQuery = params.get("q") ?? "";
  const [query, setQuery] = useState(urlQuery);
  const [lastUrlQuery, setLastUrlQuery] = useState(urlQuery);
  if (urlQuery !== lastUrlQuery) {
    setLastUrlQuery(urlQuery);
    if (!urlQuery) setQuery("");
  }

  function setParams(changes: Record<string, string | null>) {
    const next = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    const qs = next.toString();
    window.history.replaceState(null, "", qs ? `/crm?${qs}` : "/crm");
  }

  const [optimistic, applyMove] = useOptimistic(leads, (state, { id, status }: Move) =>
    state.map((l) => (l.id === id ? { ...l, status } : l)),
  );
  const [, startTransition] = useTransition();
  const [notice, setNotice] = useState<Notice | null>(null);

  function move(lead: Lead, to: LeadStatus, isUndo = false) {
    if (lead.status === to) return;
    const from = lead.status;
    setNotice({
      text: `${lead.name} pasó a ${leadStatus(to).label}.`,
      undo: isUndo ? undefined : { id: lead.id, status: from },
    });
    startTransition(async () => {
      applyMove({ id: lead.id, status: to });
      const res = await moveLead(lead.id, to).catch(() => ({ error: "revisa tu conexión" }));
      if (res.error) setNotice({ text: `No se pudo cambiar la etapa de ${lead.name}: ${res.error}` });
    });
  }

  const sources = useMemo(
    () => [...new Set(leads.map((l) => l.source).filter((s): s is string => Boolean(s)))].sort(),
    [leads],
  );

  // Los números de los chips respetan la búsqueda y los demás filtros
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  const found = optimistic.filter((l) => {
    if (source && l.source !== source) return false;
    if (!terms.length) return true;
    const text = haystack(l);
    return terms.every((term) => text.includes(term));
  });
  const due = found.filter((l) => isFollowUpDue(l, today));
  const matching = dueOnly ? due : found;
  const visible = status ? matching.filter((l) => l.status === status) : matching;
  if (dueOnly) visible.sort((a, b) => a.next_follow_up!.localeCompare(b.next_follow_up!)); // el más atrasado primero

  const filtered = Boolean(status || source || dueOnly || query);
  const clear = () => {
    setQuery("");
    setParams({ estado: null, origen: null, seguimiento: null, q: null });
  };

  const emptyMessage = (
    <>
      <p>Ningún lead coincide con estos filtros.</p>
      <button type="button" onClick={clear} className={buttonClass("secondary", "mt-3")}>Quitar filtros</button>
    </>
  );

  return (
    <>
      <div className="mb-3 flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1 sm:max-w-sm">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Buscar leads"
            placeholder="Nombre, empresa, email o teléfono"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setParams({ q: e.target.value.trim() || null });
            }}
            className="pl-9"
          />
        </div>
        {sources.length > 1 && (
          <Select
            aria-label="Filtrar por origen"
            value={source}
            onChange={(e) => setParams({ origen: e.target.value || null })}
            className="sm:w-52"
          >
            <option value="">Todos los orígenes</option>
            {sources.map((s) => (
              <option key={s} value={s}>{sourceLabel(s)}</option>
            ))}
          </Select>
        )}
      </div>

      <div role="group" aria-label="Filtrar por etapa" className="scrollbar-none -mx-4 mb-4 flex gap-2 overflow-x-auto px-4 py-1 md:mx-0 md:flex-wrap md:px-0">
        <Chip on={!status} onClick={() => setParams({ estado: null })} label="Todos" count={matching.length} />
        {LEAD_STATUSES.map((s) => (
          <Chip
            key={s.value}
            on={status === s.value}
            onClick={() => setParams({ estado: status === s.value ? null : s.value })}
            label={s.label}
            count={matching.filter((l) => l.status === s.value).length}
          />
        ))}
        <span aria-hidden className="my-2 w-px shrink-0 bg-border" />
        <Chip
          on={dueOnly}
          onClick={() => setParams({ seguimiento: dueOnly ? null : "1" })}
          label="Por contactar"
          icon={<CalendarClock aria-hidden className="size-4" />}
          count={due.length}
        />
      </div>

      <div className="mb-3 flex min-h-6 flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
        <span>
          {visible.length} lead{visible.length === 1 ? "" : "s"}
        </span>
        {filtered && visible.length > 0 && (
          <button type="button" onClick={clear} className="underline underline-offset-4 hover:text-foreground">Quitar filtros</button>
        )}
        <span role="status" className="text-foreground">
          {notice?.text}{" "}
          {notice?.undo && (
            <button
              type="button"
              onClick={() => {
                const lead = optimistic.find((l) => l.id === notice.undo!.id);
                if (lead) move(lead, notice.undo!.status, true);
              }}
              className="font-medium text-brand underline underline-offset-4"
            >
              Deshacer
            </button>
          )}
        </span>
      </div>

      {/* Móvil: lista de tarjetas */}
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card md:hidden">
        {visible.map((lead) => (
          <li key={lead.id} className="relative px-4 py-3.5 active:bg-accent">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                {/* El enlace cubre toda la fila; el chip de etapa queda por encima */}
                <Link href={`/crm/${lead.id}`} className="block truncate font-medium after:absolute after:inset-0">{lead.name}</Link>
                {lead.company && <p className="truncate text-sm text-muted-foreground">{lead.company}</p>}
              </div>
              <StatusChip lead={lead} onMove={move} />
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              <Value lead={lead} />
              {lead.form_data?.service && <span>{lead.form_data.service}</span>}
              {lead.source && <span>{sourceLabel(lead.source)}</span>}
              {lead.next_follow_up && <FollowUp lead={lead} today={today} />}
            </div>
          </li>
        ))}
        {visible.length === 0 && <li className="px-4 py-8 text-center text-sm text-muted-foreground">{emptyMessage}</li>}
      </ul>

      <div className="hidden overflow-x-auto rounded-xl border border-border bg-card md:block">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="border-b border-border text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">Lead</th>
              <th className="px-4 py-3 font-medium">Etapa</th>
              <th className="px-4 py-3 font-medium">Necesita</th>
              <th className="px-4 py-3 font-medium">Seguimiento</th>
              <th className="px-4 py-3 font-medium">Origen</th>
              <th className="px-4 py-3 font-medium">Llegó</th>
              <th className="px-4 py-3 text-right font-medium">Valor</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {visible.map((lead) => (
              <tr key={lead.id} className="hover:bg-accent/40">
                <td className="max-w-64 px-4 py-3">
                  <Link href={`/crm/${lead.id}`} className="block truncate font-medium hover:text-brand">{lead.name}</Link>
                  {lead.company && <p className="truncate text-xs text-muted-foreground">{lead.company}</p>}
                </td>
                <td className="px-4 py-3"><StatusChip lead={lead} onMove={move} /></td>
                <td className="px-4 py-3 text-muted-foreground">{lead.form_data?.service ?? "—"}</td>
                <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                  {lead.next_follow_up ? <FollowUp lead={lead} today={today} /> : "—"}
                </td>
                <td className="px-4 py-3 text-muted-foreground">{sourceLabel(lead.source) ?? "—"}</td>
                <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">{formatDate(lead.created_at)}</td>
                <td className="px-4 py-3 text-right whitespace-nowrap"><Value lead={lead} fallback="—" /></td>
              </tr>
            ))}
            {visible.length === 0 && (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">{emptyMessage}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Chip({ on, onClick, label, count, icon }: { on: boolean; onClick: () => void; label: string; count: number; icon?: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:h-8 md:px-3",
        on ? "border-foreground bg-foreground text-background" : "border-border bg-card text-muted-foreground hover:text-foreground",
      )}
    >
      {icon}
      {label}
      <span className="tabular-nums opacity-70">{count}</span>
    </button>
  );
}

/** Chip de la etapa actual: al tocarlo se elige otra */
function StatusChip({ lead, onMove }: { lead: Lead; onMove: (lead: Lead, to: LeadStatus) => void }) {
  const current = leadStatus(lead.status);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Etapa de ${lead.name}: ${current.label}. Cambiar`}
        className="relative z-10 -m-2 shrink-0 rounded-full p-2 outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Badge tone={current.tone} className="py-1">
          {current.label}
          <ChevronDown aria-hidden className="size-3" />
        </Badge>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-44">
        <DropdownMenuLabel>Cambiar etapa</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={lead.status} onValueChange={(value) => onMove(lead, value as LeadStatus)}>
          {LEAD_STATUSES.map((s) => (
            <DropdownMenuRadioItem key={s.value} value={s.value} className="min-h-10 md:min-h-8">
              <Badge tone={s.tone}>{s.label}</Badge>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function FollowUp({ lead, today }: { lead: Lead; today: string }) {
  const due = isFollowUpDue(lead, today);
  return (
    <span className={cn("inline-flex items-center gap-1", due && "font-medium text-destructive")}>
      <CalendarClock aria-label={due ? "Seguimiento pendiente" : "Seguimiento"} className="size-3.5" />
      {formatDate(lead.next_follow_up)}
    </span>
  );
}

function Value({ lead, fallback = null }: { lead: Lead; fallback?: React.ReactNode }) {
  if (lead.estimated_value != null) {
    return <span className="font-medium text-foreground tabular-nums">{formatMoney(lead.estimated_value, lead.currency)}</span>;
  }
  // Rango que eligió la persona en el formulario
  if (lead.form_data?.budget) return <span className="text-foreground">{lead.form_data.budget}</span>;
  return <>{fallback}</>;
}
