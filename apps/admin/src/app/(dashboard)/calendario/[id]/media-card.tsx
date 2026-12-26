import Link from "next/link";
import { Images } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { GoogleAuthError } from "@/lib/google/oauth";
import { folderUrl, getDriveConnection, isDriveConfigured, listFolder, type DriveFile } from "@/lib/google/drive";
import { MediaUploader } from "./media-uploader";

const TITLE = "Imágenes y videos";
const INFO = "Se guardan en tu Google Drive («tapias.dev», separadas en Historias y Posts), así los tienes en el celular para publicar.";

/** Archivos de la publicación en Google Drive (se carga aparte para no frenar la ficha) */
export async function MediaCard({ post }: { post: { id: string; drive_folder_id: string | null } }) {
  if (!isDriveConfigured() || !(await getDriveConnection())) {
    return (
      <Card title={TITLE} icon={Images} info={INFO}>
        <p className="text-sm text-muted-foreground">
          Conecta Google Drive para guardar aquí las imágenes y videos, y abrirlos desde el celular.{" "}
          <Link href="/ajustes#integraciones" className="text-brand hover:underline">Conectar en Ajustes</Link>
        </p>
      </Card>
    );
  }

  let files: DriveFile[] = [];
  let error: string | null = null;
  if (post.drive_folder_id) {
    try {
      files = await listFolder(post.drive_folder_id);
    } catch (e) {
      error = e instanceof GoogleAuthError ? e.message : `No se pudo leer la carpeta de Drive: ${(e as Error).message}`;
    }
  }

  return (
    <Card title={files.length ? `${TITLE} · ${files.length}` : TITLE} icon={Images} info={INFO}>
      {error ? (
        <p className="text-sm text-destructive">
          {error} <Link href="/ajustes#integraciones" className="underline">Ir a Ajustes</Link>
        </p>
      ) : (
        <MediaUploader
          postId={post.id}
          folderUrl={post.drive_folder_id ? folderUrl(post.drive_folder_id) : null}
          files={files.map((f) => ({
            id: f.id,
            name: f.name,
            mimeType: f.mimeType,
            webViewLink: f.webViewLink,
            hasThumb: Boolean(f.thumbnailLink),
          }))}
        />
      )}
    </Card>
  );
}

export function MediaCardSkeleton() {
  return (
    <Card title={TITLE} icon={Images}>
      <div className="mb-4 grid grid-cols-3 gap-2 sm:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="aspect-[9/16] rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-9 w-52 rounded-full" />
    </Card>
  );
}
