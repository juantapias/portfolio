"use client";

import * as React from "react";
import { AlertDialog as Primitive } from "radix-ui";
import { AlertTriangle, HelpCircle } from "lucide-react";
import { buttonClass } from "./form";
import { cn } from "@/lib/utils";

export type ConfirmTone = "danger" | "default";

export interface ConfirmOptions {
  /** La pregunta: «¿Eliminar este lead?» */
  title: string;
  /** Qué pasa si confirmas (consecuencias, si se puede deshacer) */
  description?: React.ReactNode;
  /** Texto del botón que confirma. Por defecto «Eliminar» (danger) o «Continuar» */
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmTone;
}

/**
 * Modal de confirmación del admin (reemplaza a window.confirm).
 * Accesible: atrapa el foco, Esc cancela y el foco inicial va a «Cancelar» en las acciones
 * destructivas, para que un Enter apresurado no borre nada.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  onConfirm,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancelar",
  tone = "default",
}: ConfirmOptions & { open: boolean; onOpenChange: (open: boolean) => void; onConfirm: () => void }) {
  const danger = tone === "danger";
  const Icon = danger ? AlertTriangle : HelpCircle;
  return (
    <Primitive.Root open={open} onOpenChange={onOpenChange}>
      <Primitive.Portal>
        <Primitive.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Primitive.Content
          onOpenAutoFocus={(e) => {
            if (!danger) return;
            // En acciones destructivas el foco arranca en «Cancelar»
            e.preventDefault();
            (e.currentTarget as HTMLElement).querySelector<HTMLElement>("[data-cancel]")?.focus();
          }}
          className={cn(
            "fixed z-50 w-full bg-card text-card-foreground shadow-xl ring-1 ring-foreground/10 outline-none",
            // Móvil: hoja inferior; escritorio: modal centrado
            "inset-x-0 bottom-0 rounded-t-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]",
            "sm:inset-x-auto sm:bottom-auto sm:top-1/2 sm:left-1/2 sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:p-6",
            "duration-150 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0",
            "max-sm:data-[state=closed]:slide-out-to-bottom max-sm:data-[state=open]:slide-in-from-bottom sm:data-[state=closed]:zoom-out-95 sm:data-[state=open]:zoom-in-95",
          )}
        >
          <div className="flex gap-4">
            <span
              aria-hidden
              className={cn(
                "flex size-10 shrink-0 items-center justify-center rounded-full",
                danger ? "bg-destructive/12 text-destructive" : "bg-primary/12 text-brand",
              )}
            >
              <Icon className="size-5" />
            </span>
            <div className="min-w-0 space-y-1.5 pt-1">
              <Primitive.Title className="font-heading text-lg leading-snug">{title}</Primitive.Title>
              {description ? (
                <Primitive.Description className="text-sm text-muted-foreground">{description}</Primitive.Description>
              ) : (
                <Primitive.Description className="sr-only">{title}</Primitive.Description>
              )}
            </div>
          </div>
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Primitive.Cancel data-cancel className={buttonClass("secondary", "h-11 sm:h-9")}>
              {cancelLabel}
            </Primitive.Cancel>
            <Primitive.Action onClick={onConfirm} className={buttonClass(danger ? "danger" : "primary", "h-11 sm:h-9")}>
              {confirmLabel ?? (danger ? "Eliminar" : "Continuar")}
            </Primitive.Action>
          </div>
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );
}

/**
 * Confirmación desde código: `if (!(await confirm({ title: "¿Borrar?" }))) return;`
 * Devuelve la función y el modal que hay que renderizar en el componente.
 */
export function useConfirm() {
  const [state, setState] = React.useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null);
  const [open, setOpen] = React.useState(false);

  const confirm = React.useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        setState({ ...options, resolve });
        setOpen(true);
      }),
    [],
  );

  const dialog = state ? (
    <ConfirmDialog
      {...state}
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) state.resolve(false); // Cancelar, Esc o clic afuera (resolver dos veces no hace nada)
      }}
      onConfirm={() => state.resolve(true)}
    />
  ) : null;

  return [confirm, dialog] as const;
}
