import { Skeleton } from "@/components/ui/skeleton";

export default function AdminLoading() {
  return (
    <div role="status" aria-label="Loading" className="space-y-6">
      <div className="space-y-3 border-b border-navy-950/10 pb-6">
        <Skeleton className="h-8 w-64 bg-navy-950/8" />
        <Skeleton className="h-4 w-96 max-w-full bg-navy-950/6" />
      </div>
      <Skeleton className="h-11 w-full bg-navy-950/6" />
      <div className="space-y-2">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-12 w-full bg-navy-950/5" />
        ))}
      </div>
    </div>
  );
}
