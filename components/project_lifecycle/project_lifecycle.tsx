"use client"

import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { FormError } from "@/components/feedback/feedback"
import { useWorkspaceAction } from "@/hooks/use_workspace_action"
import { workspace_api } from "@/lib/workspace/api"
import type { Project } from "@/lib/workspace/types"

export function ProjectLifecycle({
  project,
  freelancer,
}: {
  project: Pick<Project, "id" | "state" | "updated_at">
  freelancer: boolean
}) {
  const router = useRouter()
  const { run, pending, error } = useWorkspaceAction()
  const [open, set_open] = useState(false)
  const cancel_button = useRef<HTMLButtonElement>(null)
  function change(action: "close" | "reopen") {
    run(async () => {
      await workspace_api("/projects/" + project.id + "/lifecycle", "POST", {
        action,
        updatedAt: project.updated_at,
      })
      set_open(false)
      router.refresh()
    })
  }

  if (project.state === "closed") {
    return (
      <div className="grid gap-3">
        <p>
          This project is closed. The freelancer can reopen it for additional
          work.
        </p>
        {freelancer && (
          <Button
            variant="outline"
            className="w-fit"
            disabled={pending}
            onClick={() => change("reopen")}
          >
            Reopen project
          </Button>
        )}
        <FormError message={error} />
      </div>
    )
  }
  if (project.state !== "completed") return null

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next_open) => {
        if (!pending) set_open(next_open)
      }}
    >
      <AlertDialogTrigger
        render={<Button variant="outline" className="w-fit" />}
      >
        Close project
      </AlertDialogTrigger>
      <AlertDialogContent initialFocus={cancel_button}>
        <AlertDialogHeader>
          <AlertDialogTitle>Close this project?</AlertDialogTitle>
          <AlertDialogDescription>
            Both parties will still have access to agreements and accepted
            deliveries. Only the freelancer can reopen the project for changes.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FormError message={error} />
        <AlertDialogFooter>
          <AlertDialogCancel ref={cancel_button} disabled={pending}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction disabled={pending} onClick={() => change("close")}>
            {pending ? "Closing…" : "Close project"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
