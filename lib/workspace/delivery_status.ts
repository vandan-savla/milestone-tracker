import type { Milestone } from "./types"

export function delivery_status(
  milestone: Pick<
    Milestone,
    "state" | "position" | "forecast_start_date" | "review_due_at"
  >,
  previous_accepted_at: string | null,
  now: number,
  timezone: string
) {
  switch (milestone.state) {
    case "not_started": {
      const today = new Intl.DateTimeFormat("en-CA", {
        timeZone: timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(now)
      if (
        milestone.position > 1 &&
        (!previous_accepted_at || Date.parse(previous_accepted_at) > now)
      )
        return "waiting_for_previous_milestone"
      return milestone.forecast_start_date > today
        ? "scheduled"
        : "ready_to_deliver"
    }
    case "in_progress":
      return "ready_to_deliver"
    case "submitted":
      return milestone.review_due_at &&
        Date.parse(milestone.review_due_at) > now
        ? "awaiting_client_review"
        : "review_overdue"
    case "accepted":
      return "completed"
    default:
      return milestone.state
  }
}
