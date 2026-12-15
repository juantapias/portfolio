import { FormSkeleton, LoadingRegion, PageHeaderSkeleton } from "@/components/skeletons";

/** Editar publicación: el formulario (sin esto se vería el esqueleto de la ficha) */
export default function Loading() {
  return (
    <LoadingRegion label="Cargando el formulario">
      <PageHeaderSkeleton back />
      <FormSkeleton fields={10} textareas={2} />
    </LoadingRegion>
  );
}
