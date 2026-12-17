"use client"

import { Button } from "@/components/ui/button"
import {
  PlanFields,
  editable_terms,
  read_plan_fields,
  type PlanTerms,
} from "./plan_fields"
import type { PlanOffer } from "@/lib/workspace/types"

export function OfferEditor({
  offer,
  currency,
  label,
  pending,
  send,
}: {
  offer?: PlanOffer
  currency: string
  label: string
  pending: boolean
  send: (terms: PlanTerms) => void
}) {
  const prefix = offer?.id ?? "new-offer"
  return (
    <details className="disclosure">
      <summary>{label}</summary>
      <form
        className="grid gap-5"
        aria-label={label}
        onSubmit={(event) => {
          event.preventDefault()
          send(
            read_plan_fields(
              new FormData(event.currentTarget),
              prefix,
              currency
            )
          )
        }}
      >
        <PlanFields
          prefix={prefix}
          currency={currency}
          initial={offer && editable_terms(offer)}
        />
        <Button type="submit" disabled={pending} className="w-fit">
          {pending
            ? "Sending…"
            : offer
              ? "Send revised terms"
              : "Send milestone offer"}
        </Button>
      </form>
    </details>
  )
}
