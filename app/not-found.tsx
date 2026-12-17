import Link from "next/link"
import { buttonVariants } from "@/components/ui/button"
export default function NotFound() {
  return (
    <main className="workspace-main page-stack">
      <h1>Page unavailable</h1>
      <p>This item may have moved or may belong to a different workspace.</p>
      <Link
        className={buttonVariants({ className: "w-fit" })}
        href="/workspace"
      >
        Back to overview
      </Link>
    </main>
  )
}
