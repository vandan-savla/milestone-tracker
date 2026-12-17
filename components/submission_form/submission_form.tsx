"use client"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { FieldGroup, FieldSet, FieldLegend } from "@/components/ui/field"
import {
  CheckField,
  TextField,
  ChoiceField,
  LongField,
} from "@/components/form_fields/form_fields"
import { FormError } from "@/components/feedback/feedback"
import { workspace_api } from "@/lib/workspace/api"
import { useWorkspaceAction } from "@/hooks/use_workspace_action"
import type { Milestone } from "@/lib/workspace/types"

export function SubmissionForm({ milestone }: { milestone: Milestone }) {
  const [rows, set_rows] = useState<
    { id: string; kind: string; required_name?: string }[]
  >(() =>
    milestone.required_artifacts.length
      ? milestone.required_artifacts.map((name, index) => ({
          id: "required-" + index,
          kind: "link",
          required_name: name,
        }))
      : [{ id: "first", kind: "link" }]
  )
  const { pending, error, run } = useWorkspaceAction()
  const router = useRouter()
  const base =
    "/projects/" + milestone.project_id + "/milestones/" + milestone.id
  return (
    <form
      id="send-delivery"
      aria-labelledby="send-delivery-heading"
      className="editor detail-section"
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        run(async () => {
          const artifacts = []
          for (const row of rows) {
            const name = String(data.get(row.id + "-name")).trim()
            const criterion_keys = data.getAll(row.id + "-criteria").map(String)
            if (row.kind === "link") {
              const url = new URL(String(data.get(row.id + "-link")))
              if (!["https:", "http:"].includes(url.protocol))
                throw new Error("Use an HTTP or HTTPS link.")
              artifacts.push({ name, criterion_keys, external_url: url.href })
            } else {
              const file = data.get(row.id + "-file")
              if (!(file instanceof File) || !file.size || file.size > 4194304)
                throw new Error("Choose a non-empty file up to 4 MiB.")
              const upload = new FormData()
              upload.set("file", file)
              const result = await workspace_api<{ upload_id: string }>(
                base + "/uploads",
                "POST",
                upload
              )
              artifacts.push({
                name,
                criterion_keys,
                upload_id: result.upload_id,
              })
            }
          }
          await workspace_api(base + "/submissions", "POST", {
            note: data.get("note"),
            artifacts,
          })
          router.refresh()
        })
      }}
    >
      <div>
        <h2 id="send-delivery-heading">
          {milestone.state === "revision_requested"
            ? "Send revised delivery"
            : "Send delivery"}
        </h2>
        <p className="text-muted-foreground">
          Attach the finished work as a link or file. Sending it opens the
          client’s review window.
        </p>
      </div>
      <FieldGroup>
        <LongField label="Delivery notes" id="note" maxLength={10000} />
        {rows.map((row, index) => (
          <FieldSet key={row.id} className="disclosure">
            <FieldLegend>
              {row.required_name
                ? "Required · " + row.required_name
                : "Deliverable " + (index + 1)}
            </FieldLegend>
            <FieldGroup>
              <TextField
                id={row.id + "-name"}
                label="Deliverable name"
                defaultValue={row.required_name}
                readOnly={Boolean(row.required_name)}
                required
                maxLength={200}
              />
              <ChoiceField
                label="Delivery format"
                id={row.id + "-type"}
                value={row.kind}
                onChange={(event) =>
                  set_rows(
                    rows.map((item) =>
                      item.id === row.id
                        ? { ...item, kind: event.target.value }
                        : item
                    )
                  )
                }
                options={[
                  ["link", "Web link"],
                  ["file", "File upload"],
                ]}
              />
              {row.kind === "link" ? (
                <TextField
                  id={row.id + "-link"}
                  label="Delivery URL"
                  type="url"
                  placeholder="https://"
                  required
                />
              ) : (
                <TextField
                  id={row.id + "-file"}
                  label="File (up to 4 MiB)"
                  type="file"
                  required
                />
              )}
              {!!milestone.criteria.length && (
                <FieldSet>
                  <FieldLegend>Criteria this artifact addresses</FieldLegend>
                  {milestone.criteria.map((item) => (
                    <CheckField
                      key={item.key}
                      id={row.id + "-" + item.key}
                      name={row.id + "-criteria"}
                      value={item.key}
                      label={item.description}
                    />
                  ))}
                </FieldSet>
              )}
              {rows.length > 1 && !row.required_name && (
                <Button
                  variant="ghost"
                  type="button"
                  onClick={() =>
                    set_rows(rows.filter((item) => item.id !== row.id))
                  }
                >
                  Remove deliverable
                </Button>
              )}
            </FieldGroup>
          </FieldSet>
        ))}
        <Button
          type="button"
          variant="outline"
          disabled={rows.length >= 50}
          className="w-fit"
          onClick={() =>
            set_rows([...rows, { id: crypto.randomUUID(), kind: "link" }])
          }
        >
          Add a link or file
        </Button>
        <FormError message={error} />
        <Button disabled={pending} type="submit">
          {pending ? "Sending…" : "Send to client for review"}
        </Button>
      </FieldGroup>
    </form>
  )
}
