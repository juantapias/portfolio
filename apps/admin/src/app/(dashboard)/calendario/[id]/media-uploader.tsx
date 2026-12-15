"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, FileVideo, ImageIcon, Loader2, Play, Trash2, Upload } from "lucide-react";
import { buttonClass } from "@/components/ui/form";
import { useConfirm } from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { finishUploads, startUploads, trashMedia } from "./media-actions";

export interface MediaFile {
  id: string;
  name: string;
  mimeType: string;
  webViewLink: string;
  hasThumb: boolean;
}

type Progress = { name: string; pct: number; error?: string };

const PARALLEL = 3;

/** Sube un archivo a la URL reanudable de Drive, con progreso */
function put(url: string, file: File, onProgress: (pct: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Drive respondió ${xhr.status}`)));
    xhr.onerror = () => reject(new Error("Se cortó la conexión"));
    xhr.send(file);
  });
}

/**
 * Imágenes y videos de la publicación, guardados en tu Google Drive.
 * Arrastra o elige archivos: suben directo del navegador a Drive (sin pasar por el servidor).
 */
export function MediaUploader({ postId, files, folderUrl }: { postId: string; files: MediaFile[]; folderUrl: string | null }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<Progress[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const [confirm, confirmDialog] = useConfirm();

  async function upload(list: FileList | File[] | null) {
    const chosen = [...(list ?? [])].filter((f) => /^(image|video)\//.test(f.type));
    if (!chosen.length) return setError("Elige imágenes o videos.");
    setError(null);
    setBusy(true);
    setProgress(chosen.map((f) => ({ name: f.name, pct: 0 })));

    const res = await startUploads(
      postId,
      chosen.map((f) => ({ name: f.name, type: f.type, size: f.size })),
    );
    if (res.error !== undefined) {
      setBusy(false);
      setProgress([]);
      return setError(res.error);
    }

    // Sube de a 3 a la vez
    let next = 0;
    const set = (i: number, patch: Partial<Progress>) => setProgress((p) => p.map((x, j) => (j === i ? { ...x, ...patch } : x)));
    await Promise.all(
      Array.from({ length: Math.min(PARALLEL, chosen.length) }, async () => {
        while (next < chosen.length) {
          const i = next++;
          try {
            await put(res.uploads[i], chosen[i], (pct) => set(i, { pct }));
            set(i, { pct: 100 });
          } catch (e) {
            set(i, { error: (e as Error).message });
          }
        }
      }),
    );

    await finishUploads(postId);
    setBusy(false);
    setProgress((p) => p.filter((x) => x.error));
    startTransition(() => router.refresh());
  }

  async function remove(file: MediaFile) {
    const ok = await confirm({
      title: "¿Mandar este archivo a la papelera?",
      description: `«${file.name}» se mueve a la papelera de tu Google Drive. Puedes recuperarlo desde ahí durante 30 días.`,
      confirmLabel: "Mandar a la papelera",
      tone: "danger",
    });
    if (!ok) return;
    setDeleting(file.id);
    const res = await trashMedia(postId, file.id);
    setDeleting(null);
    if (res.error !== undefined) return setError(res.error);
    startTransition(() => router.refresh());
  }

  return (
    <div
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        if (!busy) upload(e.dataTransfer.files);
      }}
      className={cn("relative rounded-xl", dragging && "ring-3 ring-primary/40")}
    >
      {files.length > 0 && (
        <ul className="mb-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
          {files.map((f) => {
            const video = f.mimeType.startsWith("video/");
            return (
              <li key={f.id} className={cn("group relative", deleting === f.id && "opacity-40")}>
                <a
                  href={f.webViewLink}
                  target="_blank"
                  rel="noreferrer"
                  title={`${f.name} · abrir en Drive`}
                  className="relative block aspect-[9/16] overflow-hidden rounded-lg border border-border bg-muted"
                >
                  {f.hasThumb ? (
                    // eslint-disable-next-line @next/next/no-img-element -- miniatura privada servida por el admin
                    <img src={`/calendario/archivo/${f.id}?s=480`} alt={f.name} loading="lazy" className="size-full object-cover" />
                  ) : (
                    <span className="flex size-full flex-col items-center justify-center gap-1 p-2 text-center text-[11px] text-muted-foreground">
                      {video ? <FileVideo aria-hidden className="size-6" /> : <ImageIcon aria-hidden className="size-6" />}
                      <span className="line-clamp-2 break-all">{f.name}</span>
                    </span>
                  )}
                  {video && f.hasThumb && (
                    <span className="absolute inset-0 flex items-center justify-center">
                      <span className="flex size-8 items-center justify-center rounded-full bg-black/55 text-white">
                        <Play aria-hidden className="size-4 fill-current" />
                      </span>
                    </span>
                  )}
                </a>
                <button
                  type="button"
                  onClick={() => remove(f)}
                  disabled={!!deleting}
                  aria-label={`Mandar ${f.name} a la papelera`}
                  className="absolute top-1 right-1 flex size-8 items-center justify-center rounded-full bg-black/55 text-white opacity-100 transition-opacity hover:bg-destructive focus-visible:opacity-100 md:size-7 md:opacity-0 md:group-hover:opacity-100"
                >
                  <Trash2 aria-hidden className="size-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {progress.length > 0 && (
        <ul className="mb-4 space-y-2" aria-live="polite">
          {progress.map((p, i) => (
            <li key={i} className="text-xs">
              <div className="mb-1 flex justify-between gap-2">
                <span className="truncate">{p.name}</span>
                <span className={cn("shrink-0 tabular-nums", p.error ? "text-destructive" : "text-muted-foreground")}>
                  {p.error ?? `${p.pct}%`}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div className={cn("h-full rounded-full transition-[width]", p.error ? "bg-destructive" : "bg-primary")} style={{ width: `${p.error ? 100 : p.pct}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}

      {error && <p role="alert" className="mb-3 text-sm text-destructive">{error}</p>}

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => input.current?.click()} disabled={busy} className={buttonClass(files.length ? "secondary" : "primary", "h-11 md:h-9")}>
          {busy ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Upload aria-hidden className="size-4" />}
          {busy ? "Subiendo…" : "Subir imágenes o videos"}
        </button>
        {folderUrl && (
          <a href={folderUrl} target="_blank" rel="noreferrer" className={buttonClass("ghost", "h-11 md:h-9")}>
            <ExternalLink aria-hidden className="size-4" />
            Abrir en Drive
          </a>
        )}
        <input
          ref={input}
          type="file"
          accept="image/*,video/*"
          multiple
          className="sr-only"
          tabIndex={-1}
          onChange={(e) => {
            upload(e.target.files);
            e.target.value = "";
          }}
        />
      </div>
      <p className="mt-2 hidden text-xs text-muted-foreground md:block">
        También puedes arrastrar los archivos aquí. Se guardan en tu Google Drive, en la carpeta de esta publicación.
      </p>

      {confirmDialog}

      {dragging && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-xl bg-background/85 text-sm font-medium">
          Suelta para subir a Drive
        </div>
      )}
    </div>
  );
}
