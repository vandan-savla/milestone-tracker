"use client"
import { Button } from "@/components/ui/button"
export default function WorkspaceError({ reset }: { reset: () => void }) {
  return (
    <section className="page-stack">
      <h1>Workspace unavailable</h1>
      <p>We couldn’t load this page. Please try again.</p>
      <Button onClick={reset} className="w-fit">
        Try again
      </Button>
    </section>
  )
}
