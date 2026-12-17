"use client"

import { useRef, useState } from "react"
import { useRouter } from "next/navigation"
import { Trash2 } from "lucide-react"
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

export function ProjectDelete({
  project,
}: {
  project: Pick<Project, "id" | "title" | "updated_at">
}) {
  const router = useRouter()
  const { run, pending, error } = useWorkspaceAction()
  const [open, set_open] = useState(false)
  const cancel_button = useRef<HTMLButtonElement>(null)

  return (
    <AlertDialog
      open={open}
      onOpenChange={(next_open) => {
        if (!pending) set_open(next_open)
      }}
    >
      <AlertDialogTrigger render={<Button variant="destructive" />}>
        <Trash2 data-icon="inline-start" />
        Delete test project
      </AlertDialogTrigger>
      <AlertDialogContent initialFocus={cancel_button}>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this test project?</AlertDialogTitle>
          <AlertDialogDescription>
            {project.title} and its agreements, milestones, deliveries, and
            notifications will be permanently removed from the database.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FormError message={error} />
        <AlertDialogFooter>
          <AlertDialogCancel ref={cancel_button} disabled={pending}>
            Cancel
          </AlertDialogCancel>
          <AlertDialogAction
            type="button"
            variant="destructive"
            disabled={pending}
            onClick={() =>
              run(async () => {
                await workspace_api("/projects/" + project.id, "DELETE", {
                  updatedAt: project.updated_at,
                })
                set_open(false)
                router.replace("/projects")
                router.refresh()
              })
            }
          >
            {pending ? "Deleting…" : "Delete project"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
