"use client"
import { useState } from "react"
import { Plus, Trash2 } from "lucide-react"
import { FieldGroup, FieldSet, FieldLegend } from "@/components/ui/field"
import { Button } from "@/components/ui/button"
import {
  TextField,
  LongField,
  CheckField,
} from "@/components/form_fields/form_fields"
import type { AgreementTerms } from "@/lib/workspace/types"
import { currency_scale } from "@/lib/workspace/format"

type TermsRow = AgreementTerms["milestones"][number]
export function MilestoneTermsEditor({
  prefix,
  index,
  initial,
  currency,
  remove,
}: {
  prefix: string
  index: number
  initial?: TermsRow
  currency: string
  remove?: () => void
}) {
  const [criteria, set_criteria] = useState(
    () =>
      initial?.criteria.map((item) => ({ ...item })) ?? [
        { key: "criterion_1", description: "", mandatory: true },
      ]
  )
  const scale = currency_scale(currency)
  return (
    <FieldSet className="disclosure">
      <FieldLegend>Milestone {index + 1}</FieldLegend>
      <FieldGroup>
        <TextField
          id={prefix + "-title"}
          label="Milestone title"
          required
          maxLength={200}
          defaultValue={initial?.title}
        />
        <LongField
          id={prefix + "-deliverables"}
          label="Deliverables"
          required
          defaultValue={initial?.deliverables}
          maxLength={10000}
        />
        <div className="field-pair">
          <TextField
            id={prefix + "-price"}
            label={"Amount (" + currency + ")"}
            type="number"
            min="0"
            step={1 / scale}
            defaultValue={initial ? initial.amount_minor / scale : undefined}
            required
          />
          <TextField
            id={prefix + "-days"}
            label="Duration in days"
            type="number"
            min="1"
            max="3660"
            required
            defaultValue={initial?.duration_days ?? 1}
          />
        </div>
        <TextField
          id={prefix + "-revisions"}
          label="Included discretionary revisions"
          type="number"
          min="0"
          defaultValue={initial?.revision_allowance ?? 0}
          required
        />
        <LongField
          id={prefix + "-artifacts"}
          label="Required artifacts (one per line)"
          defaultValue={initial?.required_artifacts?.join("\n")}
        />
        <FieldSet>
          <FieldLegend>Acceptance criteria</FieldLegend>
          <FieldGroup>
            {criteria.map((item, position) => {
              const field = prefix + "-criterion-" + item.key
              return (
                <div key={item.key} className="grid gap-2">
                  <input
                    type="hidden"
                    name={prefix + "-keys"}
                    value={item.key}
                  />
                  <TextField
                    id={field}
                    label={"Criterion " + (position + 1)}
                    required
                    maxLength={1000}
                    defaultValue={item.description}
                  />
                  <div className="flex flex-wrap items-center gap-3">
                    <CheckField
                      id={field + "-required"}
                      label="Mandatory"
                      defaultChecked={item.mandatory !== false}
                    />
                    <Button
                      variant="ghost"
                      type="button"
                      size="sm"
                      onClick={() =>
                        set_criteria(
                          criteria.filter((other) => other.key !== item.key)
                        )
                      }
                    >
                      Remove criterion
                    </Button>
                  </div>
                </div>
              )
            })}
            <Button
              variant="outline"
              type="button"
              size="sm"
              className="w-fit"
              disabled={criteria.length >= 100}
              onClick={() =>
                set_criteria([
                  ...criteria,
                  {
                    key: crypto.randomUUID(),
                    description: "",
                    mandatory: true,
                  },
                ])
              }
            >
              <Plus data-icon="inline-start" />
              Add criterion
            </Button>
          </FieldGroup>
        </FieldSet>
        {remove && (
          <Button
            className="w-fit"
            type="button"
            variant="destructive"
            size="sm"
            onClick={remove}
          >
            <Trash2 data-icon="inline-start" />
            Remove milestone
          </Button>
        )}
      </FieldGroup>
    </FieldSet>
  )
}
