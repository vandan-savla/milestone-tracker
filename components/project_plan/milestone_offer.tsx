"use client"

import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { date_label, money } from "@/lib/workspace/format"
import type { PlanOffer, Project } from "@/lib/workspace/types"
import { target_date, type PlanTerms } from "./plan_fields"
import { OfferEditor } from "./offer_editor"

export function MilestoneOffer({
  offer,
  project,
  userId,
  asOf,
  pending,
  accept,
  send,
  counter,
}: {
  offer: PlanOffer
  project: Project
  userId: string
  asOf: number
  pending: boolean
  accept: () => void
  send: () => void
  counter: (terms: PlanTerms) => void
}) {
  const milestone = offer.terms.milestones[0]
  const own = offer.authored_by === userId
  const expired =
    offer.state === "expired" ||
    (offer.state === "published" && Date.parse(offer.expires_at) <= asOf)
  const incoming = offer.state === "published" && !expired && !own
  const approved = offer.state === "executed"
  const has_counterparty = Boolean(
    project.client_user_id && project.freelancer_user_id
  )
  const editable = project.state !== "closed" && !approved
  const status = approved
    ? "Terms accepted"
    : expired
      ? "Expired"
      : incoming
        ? "Your response needed"
        : offer.state === "published"
          ? has_counterparty
            ? "Awaiting response"
            : "Ready to share"
          : "Draft"
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <CardTitle>
            <h3>
              {offer.plan_position}. {milestone.title}
            </h3>
          </CardTitle>
          <Badge variant={incoming || approved ? "default" : "secondary"}>
            {status}
          </Badge>
        </div>
        <CardDescription>
          {own
            ? "Offered by you"
            : offer.authored_by === project.client_user_id
              ? "Offered by " + (project.participants.client ?? "the client")
              : "Offered by " +
                (project.participants.freelancer ?? "the freelancer")}{" "}
          · Version {offer.version}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <dl className="grid gap-3 sm:grid-cols-3">
          <div>
            <dt className="text-sm text-muted-foreground">Fixed price</dt>
            <dd className="font-semibold">
              {money(milestone.amount_minor, project.currency)}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Earliest start</dt>
            <dd>{date_label(offer.earliest_start_date)}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted-foreground">Target delivery</dt>
            <dd>
              {date_label(
                target_date(offer.earliest_start_date, milestone.duration_days)
              )}
            </dd>
          </div>
        </dl>
        {!approved && (
          <p className="text-sm text-muted-foreground">
            Dates follow the project timezone. Delivery shifts if approval or a
            preceding milestone runs late.
          </p>
        )}
        <div>
          <h4 className="font-semibold">Deliverables</h4>
          <p className="whitespace-pre-line">{milestone.deliverables}</p>
        </div>
        <div>
          <h4 className="font-semibold">Review</h4>
          <p>
            {offer.review_days} days to review · {milestone.revision_allowance}{" "}
            included revisions
          </p>
          {!!milestone.criteria.length && (
            <ul className="list-inside list-disc">
              {milestone.criteria.map((criterion, index) => (
                <li key={String(criterion.key ?? index)}>
                  {String(criterion.description)}
                </li>
              ))}
            </ul>
          )}
        </div>
        {!!offer.terms.exclusions.length && (
          <div>
            <h4 className="font-semibold">Out of scope</h4>
            <ul className="list-inside list-disc">
              {offer.terms.exclusions.map((item, index) => (
                <li key={index}>{item}</li>
              ))}
            </ul>
          </div>
        )}
        {offer.terms.proposal_note && (
          <div>
            <h4 className="font-semibold">Offer note</h4>
            <p className="whitespace-pre-line">{offer.terms.proposal_note}</p>
          </div>
        )}
        {offer.state === "published" && !expired && (
          <p className="text-sm text-muted-foreground">
            Respond by {date_label(offer.expires_at, project.timezone, true)} (
            {project.timezone})
          </p>
        )}
        {editable && incoming && (
          <div className="grid gap-2">
            <p className="text-sm">
              By accepting, you agree to the terms of this version.
            </p>
            <Button className="w-fit" disabled={pending} onClick={accept}>
              Accept offer
            </Button>
          </div>
        )}
        {editable && own && offer.state === "draft" && (
          <Button className="w-fit" disabled={pending} onClick={send}>
            Send offer
          </Button>
        )}
        {editable && (own || has_counterparty) && (
          <OfferEditor
            offer={offer}
            currency={project.currency}
            label={
              incoming
                ? "Make a counteroffer"
                : own && offer.state === "draft"
                  ? "Edit and send offer"
                  : "Send revised terms"
            }
            pending={pending}
            send={counter}
          />
        )}
      </CardContent>
      <CardFooter>
        <Link
          className="text-link"
          href={"/projects/" + project.id + "/agreements/" + offer.id}
        >
          View agreement version
        </Link>
      </CardFooter>
    </Card>
  )
}
