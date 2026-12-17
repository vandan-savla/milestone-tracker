"use client"

import { useState } from "react"
import { FieldGroup, FieldSet, FieldLegend } from "@/components/ui/field"
import { TextField, LongField } from "@/components/form_fields/form_fields"
import { currency_scale } from "@/lib/workspace/format"
import type { z } from "zod"
import type { plan_terms } from "@/server/schemas/requests"
import type { PlanOffer } from "@/lib/workspace/types"

export type PlanTerms = z.infer<typeof plan_terms>
const day_ms = 86_400_000

export function target_date(start: string, duration: number) {
  return new Date(Date.parse(start) + (duration - 1) * day_ms)
    .toISOString()
    .slice(0, 10)
}

export function editable_terms(offer: PlanOffer): PlanTerms {
  const milestone = offer.terms.milestones[0]
  return {
    ...milestone,
    start_date: offer.earliest_start_date,
    acceptance_criteria: milestone.criteria
      .filter(
        (criterion) =>
          criterion.key !== "delivery" ||
          criterion.description !== milestone.deliverables
      )
      .map((criterion) => String(criterion.description)),
    exclusions: offer.terms.exclusions,
    proposal_note: offer.terms.proposal_note,
    review_days: offer.review_days,
  }
}

export function PlanFields({
  prefix,
  initial,
  currency,
}: {
  prefix: string
  initial?: PlanTerms
  currency: string
}) {
  const scale = currency_scale(currency)
  const [start, set_start] = useState(initial?.start_date ?? "")
  return (
    <FieldGroup>
      <TextField
        label="Milestone title"
        id={prefix + "title"}
        defaultValue={initial?.title}
        placeholder="e.g. Checkout prototype"
        required
        maxLength={200}
      />
      <LongField
        label="Deliverables"
        id={prefix + "deliverables"}
        defaultValue={initial?.deliverables}
        placeholder="Describe what the freelancer will hand over."
        required
        maxLength={10000}
      />
      <div className="field-pair">
        <TextField
          id={prefix + "amount"}
          label={"Fixed price (" + currency + ")"}
          type="number"
          min="0"
          step={1 / scale}
          defaultValue={initial && initial.amount_minor / scale}
          required
        />
        <TextField
          id={prefix + "start"}
          label="Earliest start"
          type="date"
          value={start}
          onChange={(event) => set_start(event.target.value)}
          required
        />
        <TextField
          id={prefix + "due"}
          label="Target delivery date"
          type="date"
          min={start || undefined}
          max={start ? target_date(start, 3660) : undefined}
          defaultValue={
            initial && target_date(initial.start_date, initial.duration_days)
          }
          required
        />
      </div>
      <FieldSet>
        <FieldLegend variant="label">Review terms</FieldLegend>
        <FieldGroup>
          <LongField
            id={prefix + "criteria"}
            label="Acceptance criteria (one per line)"
            defaultValue={initial?.acceptance_criteria?.join("\n")}
            placeholder="e.g. Checkout works on mobile and desktop"
          />
          <div className="field-pair">
            <TextField
              id={prefix + "review"}
              label="Client review window (days)"
              type="number"
              min="1"
              max="30"
              defaultValue={initial?.review_days ?? 7}
              required
            />
            <TextField
              id={prefix + "revisions"}
              label="Included revisions"
              type="number"
              min="0"
              max="20"
              defaultValue={initial?.revision_allowance ?? 0}
              required
            />
          </div>
          <LongField
            id={prefix + "exclusions"}
            label="Out of scope (one per line)"
            defaultValue={initial?.exclusions?.join("\n")}
          />
          <LongField
            id={prefix + "note"}
            label="Note to the other party"
            maxLength={3000}
            defaultValue={initial?.proposal_note}
          />
        </FieldGroup>
      </FieldSet>
    </FieldGroup>
  )
}

export function read_plan_fields(
  data: FormData,
  prefix: string,
  currency: string
): PlanTerms {
  const value = (name: string) => String(data.get(prefix + name) ?? "").trim()
  const lines = (name: string) =>
    value(name)
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
  const acceptance_criteria = lines("criteria")
  return {
    title: value("title"),
    deliverables: value("deliverables"),
    amount_minor: Math.round(
      Number(value("amount")) * currency_scale(currency)
    ),
    start_date: value("start"),
    duration_days:
      (Date.parse(value("due")) - Date.parse(value("start"))) / day_ms + 1,
    review_days: Number(value("review")),
    revision_allowance: Number(value("revisions")),
    ...(acceptance_criteria.length ? { acceptance_criteria } : {}),
    exclusions: lines("exclusions"),
    proposal_note: value("note"),
  }
}
