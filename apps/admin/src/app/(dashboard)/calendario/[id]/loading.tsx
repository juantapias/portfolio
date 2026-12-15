import { CardSkeleton, LoadingRegion } from "@/components/skeletons";
import { Skeleton } from "@/components/ui/skeleton";

/** Ficha de una publicación: cabecera con estado, gancho, guion, qué grabar y la columna de objetivo, checklist y caption */
export default function Loading() {
  return (
    <LoadingRegion label="Cargando la publicación">
      <Skeleton className="h-4 w-28 rounded-full" />
      <div className="mt-3 mb-8 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 space-y-3">
          <Skeleton className="h-9 w-80 max-w-full rounded-lg md:h-10" />
          <Skeleton className="h-4 w-96 max-w-full rounded-full" />
        </div>
        <div className="flex gap-2">
          <Skeleton className="h-11 w-40 rounded-lg md:h-9" />
          <Skeleton className="h-11 w-24 rounded-full md:h-9" />
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          {/* Gancho */}
          <CardSkeleton>
            <Skeleton className="h-6 w-4/5 rounded-lg" />
            <div className="mt-4 space-y-2.5 border-t border-border pt-4">
              <Skeleton className="h-3.5 w-3/4 rounded-full" />
              <Skeleton className="h-3.5 w-2/3 rounded-full" />
            </div>
          </CardSkeleton>

          {/* Guion: tabla de tiempos */}
          <CardSkeleton>
            <div className="flex gap-4 border-b border-border pb-2.5">
              <Skeleton className="h-3 w-12 rounded-full" />
              <Skeleton className="h-3 w-24 rounded-full" />
              <Skeleton className="h-3 w-16 rounded-full" />
            </div>
            {[88, 72, 94, 64, 80, 70].map((w, i) => (
              <div key={i} className="flex gap-4 border-b border-border/60 py-2.5 last:border-0">
                <Skeleton className="h-3.5 w-10 shrink-0 rounded-full" />
                <Skeleton className="h-3.5 rounded-full" style={{ width: `${w}%` }} />
              </div>
            ))}
          </CardSkeleton>

          {/* Qué grabar */}
          <CardSkeleton>
            <div className="space-y-2.5">
              {[70, 55, 82].map((w, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Skeleton className="size-1.5 rounded-full" />
                  <Skeleton className="h-3.5 rounded-full" style={{ width: `${w}%` }} />
                </div>
              ))}
            </div>
          </CardSkeleton>

          <Skeleton className="h-14 rounded-xl" />
        </div>

        <div className="min-w-0 space-y-6">
          {/* Objetivo */}
          <CardSkeleton>
            <div className="space-y-4">
              {[60, 85, 45, 55, 70].map((w, i) => (
                <div key={i} className="space-y-1.5">
                  <Skeleton className="h-2.5 w-20 rounded-full" />
                  <Skeleton className="h-3.5 rounded-full" style={{ width: `${w}%` }} />
                </div>
              ))}
            </div>
          </CardSkeleton>

          {/* Antes de publicar */}
          <CardSkeleton>
            <Skeleton className="mb-4 h-3 w-24 rounded-full" />
            <div className="space-y-3">
              {[90, 65, 80, 50].map((w, i) => (
                <div key={i} className="flex items-center gap-2.5">
                  <Skeleton className="size-4 shrink-0 rounded" />
                  <Skeleton className="h-3.5 rounded-full" style={{ width: `${w}%` }} />
                </div>
              ))}
            </div>
          </CardSkeleton>

          {/* Caption */}
          <CardSkeleton action>
            <div className="space-y-2">
              {[100, 92, 96, 60].map((w, i) => (
                <Skeleton key={i} className="h-3.5 rounded-full" style={{ width: `${w}%` }} />
              ))}
            </div>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {[16, 12, 20, 14].map((w, i) => (
                <Skeleton key={i} className="h-5 rounded-full" style={{ width: `${w * 4}px` }} />
              ))}
            </div>
          </CardSkeleton>
        </div>
      </div>
    </LoadingRegion>
  );
}
