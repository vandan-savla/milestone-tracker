"use client"

import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { FormError } from "@/components/feedback/feedback"
import { workspace_api } from "@/lib/workspace/api"
import { useWorkspaceAction } from "@/hooks/use_workspace_action"
import { MilestoneOffer } from "./milestone_offer"
import { OfferEditor } from "./offer_editor"
import type { PlanTerms } from "./plan_fields"
import type { PlanOffer, Project } from "@/lib/workspace/types"

export function ProjectPlan({
  project,
  offers,
  userId,
  asOf,
  canAppend,
}: {
  project: Project
  offers: PlanOffer[]
  userId: string
  asOf: number
  canAppend: boolean
}) {
  const { run, error, pending } = useWorkspaceAction()
  const router = useRouter()
  const editable = project.state !== "closed"
  const incoming = (offer: PlanOffer) =>
    offer.state === "published" &&
    offer.authored_by !== userId &&
    Date.parse(offer.expires_at) > asOf
  const ready = editable ? offers.filter(incoming) : []
  const drafts = editable
    ? offers.filter(
        (offer) => offer.state === "draft" && offer.authored_by === userId
      )
    : []
  const ordered = [
    ...ready,
    ...offers.filter((offer) => !ready.includes(offer)),
  ]
  function change(
    action: "send" | "approve" | "counter" | "propose",
    versions: string[],
    terms?: PlanTerms
  ) {
    run(async () => {
      await workspace_api("/projects/" + project.id + "/plan", "POST", {
        action,
        versions,
        terms,
      })
      router.refresh()
    })
  }
  return (
    <section
      id="offers"
      aria-labelledby="offers-heading"
      className="detail-section"
    >
      <div className="heading-row">
        <h2 id="offers-heading">
          {ready.length ? "Offers to review" : "Milestone offers"}
        </h2>
        <div className="flex flex-wrap gap-2">
          {drafts.length > 1 && (
            <Button
              variant="outline"
              disabled={pending}
              onClick={() =>
                change(
                  "send",
                  drafts.map((offer) => offer.id)
                )
              }
            >
              Send all drafts ({drafts.length})
            </Button>
          )}
          {ready.length > 1 && (
            <Button
              disabled={pending}
              onClick={() =>
                change(
                  "approve",
                  ready.map((offer) => offer.id)
                )
              }
            >
              Accept all {ready.length} offers
            </Button>
          )}
        </div>
      </div>
      <FormError message={error} />
      {ordered.map((offer) => (
        <MilestoneOffer
          key={offer.id}
          offer={offer}
          project={project}
          userId={userId}
          asOf={asOf}
          pending={pending}
          accept={() => change("approve", [offer.id])}
          send={() => change("send", [offer.id])}
          counter={(terms) => change("counter", [offer.id], terms)}
        />
      ))}
      {editable && canAppend && offers.length < 100 && (
        <OfferEditor
          key={offers.length}
          label="Add milestone"
          currency={project.currency}
          pending={pending}
          send={(terms) => change("propose", project.plan_versions, terms)}
        />
      )}
    </section>
  )
}
