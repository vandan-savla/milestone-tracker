"use client"
import { useEffect, useState } from "react"
import { date_label } from "@/lib/workspace/format"
import type { Milestone } from "@/lib/workspace/types"

export function MilestoneSchedule({
  milestone,
  timezone,
  initialTime,
}: {
  milestone: Milestone
  timezone: string
  initialTime: number
}) {
  const [now, set_now] = useState(initialTime)
  useEffect(() => {
    const timer = window.setInterval(() => set_now(Date.now()), 60000)
    return () => window.clearInterval(timer)
  }, [])
  const local_day = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
  const as_of = milestone.accepted_at ? Date.parse(milestone.accepted_at) : now
  const days =
    1 +
    Math.floor(
      (Date.parse(local_day.format(as_of)) -
        Date.parse(milestone.forecast_start_date)) /
        86400000
    )
  const deadline =
    milestone.review_due_at ??
    milestone.revision_due_at ??
    milestone.delivery_deadline_at
  const minutes = Math.ceil((Date.parse(deadline) - now) / 60000)
  const span = Math.abs(minutes)
  const remaining =
    span >= 1440
      ? Math.floor(span / 1440) + "d " + Math.floor((span % 1440) / 60) + "h"
      : Math.floor(span / 60) + "h " + (span % 60) + "m"
  return (
    <section className="detail-section">
      <h2>Schedule</h2>
      <p>
        {timezone} ·{" "}
        {days <= 0
          ? "Day 0"
          : "Day " +
            Math.min(days, milestone.duration_days) +
            " of " +
            milestone.duration_days}
        {days > milestone.duration_days && !milestone.accepted_at
          ? " · Overdue by " +
            (days - milestone.duration_days) +
            " calendar days"
          : ""}
      </p>
      <dl className="facts">
        <div>
          <dt>Forecast start</dt>
          <dd>{date_label(milestone.forecast_start_date)}</dd>
        </div>
        <div>
          <dt>Delivery deadline</dt>
          <dd>{date_label(milestone.delivery_deadline_at, timezone, true)}</dd>
        </div>
        {milestone.accepted_at ? (
          <div>
            <dt>Accepted</dt>
            <dd>{date_label(milestone.accepted_at, timezone, true)}</dd>
          </div>
        ) : (
          <div>
            <dt>
              {milestone.review_due_at
                ? "Review window"
                : milestone.revision_due_at
                  ? "Correction window"
                  : "Delivery window"}
            </dt>
            <dd>
              {remaining} {minutes >= 0 ? "remaining" : "overdue"}
            </dd>
            {(milestone.review_due_at || milestone.revision_due_at) && (
              <dd>{date_label(deadline, timezone, true)}</dd>
            )}
          </div>
        )}
      </dl>
    </section>
  )
}
