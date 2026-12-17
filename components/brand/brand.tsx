import Link from "next/link"
import { Layers2 } from "lucide-react"

export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link
      href={href}
      className="inline-flex w-fit items-center gap-2.5 text-2xl font-extrabold tracking-[-.06em]"
      aria-label="Milestone home"
    >
      <span className="grid size-9 place-items-center rounded-xl bg-primary text-primary-foreground">
        <Layers2 className="size-6" strokeWidth={2.6} />
      </span>
      Milestone
    </Link>
  )
}
