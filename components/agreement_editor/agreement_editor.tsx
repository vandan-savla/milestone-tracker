"use client"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"
import {
  TextField,
  LongField,
  ChoiceField,
  CheckField,
} from "@/components/form_fields/form_fields"
import { FormError } from "@/components/feedback/feedback"
import { MilestoneTermsEditor } from "./milestone_terms_editor"
import { useWorkspaceAction } from "@/hooks/use_workspace_action"
import { workspace_api } from "@/lib/workspace/api"
import { currency_scale } from "@/lib/workspace/format"
import type { Agreement, AgreementTerms, Project } from "@/lib/workspace/types"

export function AgreementEditor({
  project,
  source,
  edit = false,
  defaultStart,
  defaultExpiry,
}: {
  project: Project
  source?: Agreement
  edit?: boolean
  defaultStart: string
  defaultExpiry: string
}) {
  const router = useRouter()
  const { run, pending, error } = useWorkspaceAction()
  const terms = source?.terms as AgreementTerms | undefined
  const [rows, set_rows] = useState<
    { key: string; initial?: AgreementTerms["milestones"][number] }[]
  >(
    () =>
      terms?.milestones.map((initial, index) => ({
        key: "m" + index,
        initial,
      })) ?? [{ key: "m0" }]
  )
  return (
    <form
      className="editor"
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        function value(name: string) {
          return String(data.get(name) ?? "").trim()
        }
        function lines(name: string) {
          return value(name)
            .split(/\r?\n/)
            .map((item) => item.trim())
            .filter(Boolean)
        }
        run(async () => {
          const milestones = rows.map(({ key, initial }) => ({
            ...initial,
            title: value(key + "-title"),
            deliverables: value(key + "-deliverables"),
            amount_minor: Math.round(
              Number(value(key + "-price")) * currency_scale(project.currency)
            ),
            duration_days: Number(value(key + "-days")),
            revision_allowance: Number(value(key + "-revisions")),
            required_artifacts: lines(key + "-artifacts"),
            details: initial?.details ?? {},
            criteria: data.getAll(key + "-keys").map((identifier) => {
              const field = key + "-criterion-" + identifier
              return {
                key: String(identifier),
                description: value(field),
                mandatory: data.has(field + "-required"),
              }
            }),
          }))
          const payload = {
            terms: {
              ...terms,
              scope: value("scope"),
              exclusions: lines("exclusions"),
              milestones,
            },
            earliestStartDate: value("start"),
            expiresAt: new Date(value("expiry") + "Z").toISOString(),
            scheduleMode: value("mode"),
            reviewDays: Number(value("reviewDays")),
            revisionDays: Number(value("revisionDays")),
            autoAccept: data.has("autoAccept"),
          }
          const base = "/projects/" + project.id + "/agreements"
          const result = await workspace_api<{ id: string }>(
            edit && source ? base + "/" + source.id : base,
            edit ? "PUT" : "POST",
            payload
          )
          router.push(base + "/" + result.id)
          router.refresh()
        })
      }}
    >
      <FieldGroup>
        <LongField
          id="scope"
          label="Scope of work"
          required
          maxLength={50000}
          defaultValue={terms?.scope}
        />
        <LongField
          id="exclusions"
          label="Scope exclusions (one per line)"
          defaultValue={terms?.exclusions?.join("\n")}
        />
        <div className="field-pair">
          <TextField
            id="start"
            label={"Earliest start (" + project.timezone + ")"}
            type="date"
            required
            defaultValue={source?.earliest_start_date ?? defaultStart}
          />
          <TextField
            id="expiry"
            label="Approval deadline (UTC)"
            type="datetime-local"
            required
            step="any"
            defaultValue={
              edit && source
                ? new Date(source.expires_at).toISOString().slice(0, 23)
                : defaultExpiry
            }
          />
        </div>
        <ChoiceField
          label="Schedule mode"
          id="mode"
          defaultValue={source?.schedule_mode ?? "relative"}
          options={[
            ["relative", "Relative to execution"],
            ["fixed", "Fixed start"],
          ]}
        />
        <div className="field-pair">
          <TextField
            id="reviewDays"
            label="Review window (days)"
            type="number"
            min="1"
            max="365"
            required
            defaultValue={source?.review_days ?? 7}
          />
          <TextField
            id="revisionDays"
            label="Revision window (days)"
            type="number"
            min="1"
            max="365"
            required
            defaultValue={source?.revision_days ?? 3}
          />
        </div>
        <CheckField
          id="autoAccept"
          label="Automatically accept eligible work when the review window expires"
          defaultChecked={source?.auto_accept}
        />
        {rows.map((row, index) => (
          <MilestoneTermsEditor
            key={row.key}
            prefix={row.key}
            index={index}
            initial={row.initial}
            currency={project.currency}
            remove={
              rows.length > 1
                ? () => set_rows(rows.filter((item) => item.key !== row.key))
                : undefined
            }
          />
        ))}
        <Button
          type="button"
          variant="outline"
          disabled={rows.length >= 100}
          className="w-fit"
          onClick={() => set_rows([...rows, { key: crypto.randomUUID() }])}
        >
          Add milestone
        </Button>
        <FormError message={error} />
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save draft"}
        </Button>
      </FieldGroup>
    </form>
  )
}
