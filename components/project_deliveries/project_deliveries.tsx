import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { buttonVariants } from "@/components/ui/button"
import { StatusBadge } from "@/components/feedback/feedback"
import { date_label, money } from "@/lib/workspace/format"
import { delivery_status } from "@/lib/workspace/delivery_status"
import type { Milestone, Project } from "@/lib/workspace/types"

type MilestoneSummary = Omit<Milestone, "schedule_log" | "submissions">
export function ProjectDeliveries({
  project,
  milestones,
  freelancer,
  now,
}: {
  project: Project
  milestones: MilestoneSummary[]
  freelancer: boolean
  now: number
}) {
  if (!milestones.length) return null
  const accepted = new Map(
    milestones.map((item) => [item.position, item.accepted_at])
  )
  return (
    <section
      id="deliveries"
      aria-labelledby="deliveries-heading"
      className="detail-section"
    >
      <h2 id="deliveries-heading">Milestone deliveries</h2>
      <div className="grid gap-3">
        {milestones.map((item) => {
          const status = delivery_status(
            item,
            accepted.get(item.position - 1) ?? null,
            now,
            project.timezone
          )
          const can_send =
            project.state !== "closed" &&
            freelancer &&
            (status === "ready_to_deliver" || status === "revision_requested")
          const can_review =
            project.state !== "closed" &&
            !freelancer &&
            status === "awaiting_client_review"
          const path = "/projects/" + project.id + "/milestones/" + item.id
          return (
            <Card key={item.id} size="sm">
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <CardTitle>
                    <h3>
                      <Link className="hover:underline" href={path}>
                        {item.position}. {item.title}
                      </Link>
                    </h3>
                  </CardTitle>
                  <StatusBadge state={status} />
                </div>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-sm text-muted-foreground">
                  <p>
                    {money(item.amount_minor, project.currency)} ·{" "}
                    {item.accepted_at
                      ? "Accepted " +
                        date_label(item.accepted_at, project.timezone, true)
                      : status === "scheduled"
                        ? "Opens " + date_label(item.forecast_start_date)
                        : status === "waiting_for_previous_milestone"
                          ? "Opens after the previous delivery is accepted"
                          : status === "awaiting_client_review" &&
                              item.review_due_at
                            ? "Review by " +
                              date_label(
                                item.review_due_at,
                                project.timezone,
                                true
                              )
                            : status === "revision_requested" &&
                                item.revision_due_at
                              ? "Revision due " +
                                date_label(
                                  item.revision_due_at,
                                  project.timezone,
                                  true
                                )
                              : status === "review_overdue"
                                ? "Client review window ended"
                                : "Delivery due " +
                                  date_label(
                                    item.delivery_deadline_at,
                                    project.timezone,
                                    true
                                  )}
                  </p>
                </div>
                <Link
                  className={buttonVariants({
                    variant: can_send || can_review ? "default" : "outline",
                    size: "sm",
                  })}
                  href={
                    path +
                    (can_send
                      ? "#send-delivery"
                      : can_review || status === "completed"
                        ? "#delivery-history"
                        : "")
                  }
                  aria-label={
                    (can_send
                      ? "Send delivery"
                      : can_review
                        ? "Review delivery"
                        : "View delivery") +
                    " for " +
                    item.title
                  }
                >
                  {can_send
                    ? status === "revision_requested"
                      ? "Send revised delivery"
                      : "Send delivery"
                    : can_review
                      ? "Review delivery"
                      : status === "completed"
                        ? "View completed delivery"
                        : "View milestone"}
                </Link>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </section>
  )
}
