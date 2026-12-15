import { CardSkeleton, LoadingRegion, PageHeaderSkeleton } from "@/components/skeletons";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Cuántos chips lleva cada día del esqueleto (fijo, para que no salte entre cargas) */
const CHIPS = [0, 1, 1, 0, 1, 0, 0, 0, 1, 2, 0, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 0, 1, 1, 0, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0];

/** Calendario: cabecera, selector de mes, cuadrícula (escritorio) o agenda (móvil), leyenda y banco de ideas */
export default function Loading() {
  return (
    <LoadingRegion label="Cargando el calendario">
      <PageHeaderSkeleton eyebrow actions={3} />

      <div className="mb-4 flex items-center gap-2">
        <Skeleton className="size-10 rounded-full md:size-9" />
        <Skeleton className="h-6 w-40 rounded-lg" />
        <Skeleton className="size-10 rounded-full md:size-9" />
      </div>

      {/* Escritorio: cuadrícula del mes */}
      <div className="hidden overflow-hidden rounded-2xl border border-border bg-card md:block">
        <div className="grid grid-cols-7 border-b border-border bg-muted/40">
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className="px-3 py-2.5">
              <Skeleton className="h-3 w-8 rounded-full" />
            </div>
          ))}
        </div>
        {Array.from({ length: 5 }, (_, w) => (
          <div key={w} className="grid grid-cols-7 divide-x divide-border border-b border-border last:border-b-0">
            {Array.from({ length: 7 }, (_, d) => {
              const i = w * 7 + d;
              return (
                <div key={d} className={cn("min-h-32 space-y-1 p-1.5", (i === 0 || i > 31) && "bg-muted/30")}>
                  <Skeleton className="mb-1.5 ml-1 size-6 rounded-full" />
                  {Array.from({ length: CHIPS[i] }, (_, c) => (
                    <div key={c} className="space-y-1.5 rounded-md border-l-[3px] border-l-muted-foreground/20 bg-muted/60 px-1.5 py-1.5">
                      <div className="flex items-center gap-1">
                        <Skeleton className="size-3 rounded-full bg-muted-foreground/15" />
                        <Skeleton className="h-2.5 w-12 rounded-full bg-muted-foreground/15" />
                        <Skeleton className="ml-auto h-2.5 w-6 rounded-full bg-muted-foreground/15" />
                      </div>
                      <Skeleton className="h-3 w-full rounded-full bg-muted-foreground/15" />
                      {(i + c) % 2 === 0 && <Skeleton className="h-3 w-2/3 rounded-full bg-muted-foreground/15" />}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      <Skeleton className="mt-2 hidden h-3 w-96 rounded-full md:block" />

      {/* Móvil: agenda */}
      <div className="space-y-5 md:hidden">
        {[2, 1, 1, 2].map((n, d) => (
          <div key={d}>
            <Skeleton className="mb-2 h-4 w-36 rounded-full" />
            <div className="space-y-2">
              {Array.from({ length: n }, (_, i) => (
                <div key={i} className="flex items-start gap-3 rounded-2xl border border-l-4 border-border border-l-muted-foreground/20 bg-card px-4 py-3">
                  <div className="w-16 shrink-0 space-y-1.5 pt-0.5">
                    <Skeleton className="size-3.5 rounded-full" />
                    <Skeleton className="h-3 w-12 rounded-full" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-2">
                    <Skeleton className="h-4 w-4/5 rounded-full" />
                    <div className="flex gap-2">
                      <Skeleton className="h-3.5 w-14 rounded-full" />
                      <Skeleton className="h-3.5 w-8 rounded-full" />
                      <Skeleton className="h-5 w-16 rounded-full" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Leyendas: formatos y estados */}
      <div className="mt-3 flex flex-wrap gap-x-8 gap-y-2">
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          {[10, 16, 14, 10, 14].map((w, i) => (
            <div key={i} className="flex items-center gap-1">
              <Skeleton className="size-3.5 rounded-full" />
              <Skeleton className="h-3 rounded-full" style={{ width: `${w * 4}px` }} />
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          {[8, 10, 16, 18, 16].map((w, i) => (
            <Skeleton key={i} className="h-3 rounded-full" style={{ width: `${w * 4}px` }} />
          ))}
        </div>
      </div>

      {/* Banco de ideas */}
      <CardSkeleton action className="mt-8">
        <div className="divide-y divide-border">
          {[72, 56, 64].map((w, i) => (
            <div key={i} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="h-4 rounded-full" style={{ width: `${w}%` }} />
                <Skeleton className="h-3 w-32 rounded-full" />
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Skeleton className="h-3.5 w-8 rounded-full" />
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </CardSkeleton>
    </LoadingRegion>
  );
}
