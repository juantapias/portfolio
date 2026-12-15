import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";

/**
 * Markdown de los guiones (notas, secciones, guion completo). Sin HTML crudo:
 * react-markdown lo ignora por defecto, así que el texto importado no puede inyectar nada.
 */
export function Markdown({ children, className }: { children: string | null | undefined; className?: string }) {
  if (!children?.trim()) return null;
  return (
    <div className={cn("space-y-3 text-sm leading-relaxed break-words", className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: (p) => <h3 className="font-heading text-lg" {...p} />,
          h2: (p) => <h3 className="pt-2 text-base font-semibold" {...p} />,
          h3: (p) => <h4 className="pt-1 font-semibold" {...p} />,
          h4: (p) => <h5 className="font-medium" {...p} />,
          p: (p) => <p {...p} />,
          ul: (p) => <ul className="list-disc space-y-1 pl-5" {...p} />,
          ol: (p) => <ol className="list-decimal space-y-1 pl-5" {...p} />,
          blockquote: (p) => <blockquote className="rounded-r-lg border-l-3 border-warning bg-warning/8 px-3 py-2" {...p} />,
          // Bloques ```texto```: conservan los saltos pero ajustan las líneas largas al ancho de la tarjeta
          pre: (p) => (
            <pre
              className="rounded-lg bg-muted p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words [&>code]:bg-transparent [&>code]:p-0"
              {...p}
            />
          ),
          code: (p) => <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]" {...p} />,
          a: ({ href, ...p }) => <a href={href} target="_blank" rel="noreferrer" className="text-brand underline-offset-2 hover:underline" {...p} />,
          hr: () => <hr className="border-border" />,
          table: (p) => (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-xs" {...p} />
            </div>
          ),
          thead: (p) => <thead className="bg-muted/60 text-left text-muted-foreground" {...p} />,
          th: (p) => <th className="px-2.5 py-1.5 font-medium whitespace-nowrap" {...p} />,
          td: (p) => <td className="min-w-24 border-t border-border px-2.5 py-1.5 align-top first:min-w-0" {...p} />,
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
