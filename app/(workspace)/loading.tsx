import { Skeleton } from "@/components/ui/skeleton"
export default function Loading() {
  return (
    <section
      aria-busy="true"
      aria-label="Loading workspace"
      className="page-stack"
    >
      <Skeleton className="h-12 w-56" />
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-20 w-full" />
    </section>
  )
}
