"use client";

import { useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Button } from "./form";
import { ConfirmDialog } from "./alert-dialog";

/**
 * Botón de submit que pide confirmación en un modal antes de enviar su formulario.
 * `message` es la pregunta; `description`, lo que pasa si confirmas.
 */
export function ConfirmButton({
  message,
  description,
  confirmLabel,
  variant,
  ...props
}: ComponentProps<typeof Button> & { message: string; description?: ReactNode; confirmLabel?: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        {...props}
        ref={ref}
        variant={variant}
        onClick={(e) => {
          e.preventDefault();
          setOpen(true);
        }}
      />
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={message}
        description={description}
        confirmLabel={confirmLabel ?? (typeof props.children === "string" ? props.children : undefined)}
        tone={variant === "danger" ? "danger" : "default"}
        // Envía el formulario como si se hubiera pulsado este botón (respeta formAction, name/value)
        onConfirm={() => ref.current?.form?.requestSubmit(ref.current)}
      />
    </>
  );
}
