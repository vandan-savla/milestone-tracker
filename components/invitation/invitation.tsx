"use client"
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"
import { TextField } from "@/components/form_fields/form_fields"
import { FormError } from "@/components/feedback/feedback"
import { workspace_api } from "@/lib/workspace/api"
import { useWorkspaceAction } from "@/hooks/use_workspace_action"

export function Invitation({
  projectId,
  recipient,
}: {
  projectId: string
  recipient: "client" | "freelancer"
}) {
  const [link, set_link] = useState("")
  const [copied, set_copied] = useState(false)
  const { run, pending, error } = useWorkspaceAction()
  return (
    <details className="disclosure">
      <summary>Invite the {recipient}</summary>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const email = new FormData(event.currentTarget).get("email")
          run(async () => {
            const invite = await workspace_api<{ url: string }>(
              "/projects/" + projectId + "/invites",
              "POST",
              { email }
            )
            set_link(invite.url)
            set_copied(false)
          })
        }}
      >
        <FieldGroup>
          <TextField
            label={
              recipient === "client"
                ? "Client email address"
                : "Freelancer email address"
            }
            id="email"
            type="email"
            required
            autoComplete="off"
          />
          <Button className="w-fit" disabled={pending} type="submit">
            Generate invitation link
          </Button>
        </FieldGroup>
      </form>
      {link && (
        <div className="grid gap-3">
          <TextField
            id="invite-url"
            label="Share this link with the invited person"
            value={link}
            readOnly
            onFocus={(event) => event.target.select()}
          />
          <Button
            className="w-fit"
            variant="outline"
            disabled={pending}
            onClick={() =>
              run(async () => {
                await navigator.clipboard.writeText(link)
                set_copied(true)
              })
            }
          >
            {copied ? "Copied" : "Copy link"}
          </Button>
        </div>
      )}
      <FormError message={error} />
    </details>
  )
}
