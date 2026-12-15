import { LoadingRegion, PageHeaderSkeleton, TableSkeleton } from "@/components/skeletons";

export default function Loading() {
  return (
    <LoadingRegion label="Cargando el calendario">
      <PageHeaderSkeleton actions={2} />
      <TableSkeleton rows={5} cols={7} />
    </LoadingRegion>
  );
}
