import { LoadingRegion, PageHeaderSkeleton, SegmentedSkeleton, TableSkeleton } from "@/components/skeletons";

export default function Loading() {
  return (
    <LoadingRegion label="Cargando leads">
      <PageHeaderSkeleton actions={2} />
      <SegmentedSkeleton items={2} className="mb-6" />
      <SegmentedSkeleton items={6} small className="mb-4" />
      <TableSkeleton rows={8} cols={7} />
    </LoadingRegion>
  );
}
