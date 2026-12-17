"use client"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"
import {
  ChoiceField,
  LongField,
  TextField,
} from "@/components/form_fields/form_fields"
import { FormError } from "@/components/feedback/feedback"
import { workspace_api } from "@/lib/workspace/api"
import { useWorkspaceAction } from "@/hooks/use_workspace_action"
import { currency_scale } from "@/lib/workspace/format"
import type { Milestone } from "@/lib/workspace/types"

export function ReviewForm({
  milestone,
  currency,
}: {
  milestone: Milestone
  currency: string
}) {
  const [action, set_action] = useState("accept")
  const { run, pending, error } = useWorkspaceAction()
  const router = useRouter()
  const submission = milestone.submissions.at(-1)
  if (!submission) return null
  return (
    <form
      className="editor detail-section"
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        run(async () => {
          const decisions = Object.fromEntries(
            milestone.criteria
              .map((c) => [c.key, data.get("decision-" + c.key)])
              .filter(([, value]) => value)
          )
          if (
            action === "defect" &&
            !Object.values(decisions).includes("defect")
          )
            throw new Error(
              "Select a defect against at least one acceptance criterion."
            )
          const feedback = String(data.get("feedback") ?? "").trim()
          await workspace_api(
            "/projects/" +
              milestone.project_id +
              "/milestones/" +
              milestone.id +
              "/submissions/" +
              submission.id +
              "/review",
            "POST",
            {
              action,
              decisions,
              ...(feedback && { feedback }),
              ...(action === "partial_proposal" && {
                partialAmountMinor: Math.round(
                  Number(data.get("partial")) * currency_scale(currency)
                ),
              }),
            }
          )
          router.refresh()
        })
      }}
    >
      <h2>Review delivery v{submission.version}</h2>
      <FieldGroup>
        <ChoiceField
          id="review-action"
          label="Review outcome"
          value={action}
          onChange={(event) => set_action(event.target.value)}
          options={[
            ["accept", "Accept delivery"],
            ...(milestone.criteria.length
              ? [["defect", "Request a defect correction"] as const]
              : []),
            ...(milestone.revisions_used < milestone.revision_allowance
              ? [["discretionary", "Request an included revision"] as const]
              : []),
            ...(!submission.review?.partial_proposal &&
            milestone.amount_minor > 0
              ? [["partial_proposal", "Propose partial acceptance"] as const]
              : []),
          ]}
        />
        {milestone.criteria.map((c) => (
          <ChoiceField
            key={c.key}
            id={"decision-" + c.key}
            label={c.description}
            required={action === "accept" && c.mandatory !== false}
            options={[
              ["", "Choose a decision"],
              ["satisfied", "Satisfied"],
              ...(action !== "accept" ? [["defect", "Defect"] as const] : []),
            ]}
          />
        ))}
        {action === "partial_proposal" && (
          <TextField
            id="partial"
            label={"Proposed amount (" + currency + ")"}
            type="number"
            required
            min="0"
            step={1 / currency_scale(currency)}
            max={(milestone.amount_minor - 1) / currency_scale(currency)}
          />
        )}
        <LongField
          id="feedback"
          label="Feedback"
          required={action !== "accept"}
          maxLength={10000}
        />
        <FormError message={error} />
        <Button disabled={pending} type="submit">
          {pending
            ? "Sending?"
            : action === "accept"
              ? "Accept delivery"
              : action === "partial_proposal"
                ? "Send partial acceptance proposal"
                : "Request changes"}
        </Button>
      </FieldGroup>
    </form>
  )
}
