import { read_data } from "@/server/services/database/data_api"
import Link from "next/link"
import {
  workspace_session,
  workspace_project,
  request_time,
} from "@/server/services/workspace/workspace"
import { workspace_record } from "@/server/services/workspace/records"
import { PageHeading } from "@/components/page_heading/page_heading"
import { StatusBadge } from "@/components/feedback/feedback"
import { SubmissionForm } from "@/components/submission_form/submission_form"
import { ReviewForm } from "@/components/review_form/review_form"
import { SubmissionHistory } from "@/components/submission_history/submission_history"
import { MilestoneSchedule } from "@/components/milestone_schedule/milestone_schedule"
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert"
import { delivery_status } from "@/lib/workspace/delivery_status"
import { date_label, money } from "@/lib/workspace/format"
export default async function MilestonePage({
  params,
}: PageProps<"/projects/[project_id]/milestones/[milestone_id]">) {
  const { project_id, milestone_id } = await params
  const [project, milestone, { user, client }] = await Promise.all([
    workspace_project(project_id),
    workspace_record(project_id, milestone_id, "milestone"),
    workspace_session(),
  ])
  const freelancer = project.freelancer_user_id === user.id
  const now = request_time()
  const previous =
    milestone.state === "not_started" && milestone.position > 1
      ? read_data(
          await client
            .from("milestones")
            .select("accepted_at")
            .eq("project_id", project_id)
            .eq("position", milestone.position - 1)
            .maybeSingle()
        )
      : null
  const status = delivery_status(
    milestone,
    previous?.accepted_at ?? null,
    now,
    project.timezone
  )
  const can_submit =
    project.state !== "closed" &&
    freelancer &&
    (status === "ready_to_deliver" || status === "revision_requested")
  const can_review =
    project.state !== "closed" &&
    !freelancer &&
    status === "awaiting_client_review"
  const notice =
    status === "waiting_for_previous_milestone"
      ? "This milestone opens for delivery after the previous delivery is accepted."
      : status === "scheduled"
        ? "Delivery opens on " +
          date_label(milestone.forecast_start_date) +
          " (" +
          project.timezone +
          ")."
        : status === "awaiting_client_review" && milestone.review_due_at
          ? "Delivery sent. The client can respond until " +
            date_label(milestone.review_due_at, project.timezone, true) +
            "."
          : status === "review_overdue"
            ? "The client review window has ended."
            : status === "completed" && milestone.accepted_at
              ? "The delivery was accepted on " +
                date_label(milestone.accepted_at, project.timezone, true) +
                "."
              : null
  return (
    <div className="page-stack">
      <PageHeading
        title={milestone.title}
        back={["/projects/" + project_id, project.title]}
        description={milestone.deliverables}
        action={<StatusBadge state={status} />}
      />
      <dl className="facts">
        <div>
          <dt>Contract value</dt>
          <dd>{money(milestone.amount_minor, project.currency)}</dd>
        </div>
        <div>
          <dt>Payment protection</dt>
          <dd>Unprotected</dd>
        </div>
        <div>
          <dt>Revisions used</dt>
          <dd>
            {milestone.revisions_used} of {milestone.revision_allowance}
          </dd>
        </div>
      </dl>
      {notice && (
        <Alert role="status">
          <AlertTitle>Delivery status</AlertTitle>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      )}
      <MilestoneSchedule
        milestone={milestone}
        timezone={project.timezone}
        initialTime={now}
      />
      <section className="detail-section">
        <h2>Acceptance criteria</h2>
        {milestone.criteria.length ? (
          <ul className="list-inside list-disc">
            {milestone.criteria.map((item) => (
              <li key={item.key}>
                {item.description} (
                {item.mandatory === false ? "optional" : "mandatory"})
              </li>
            ))}
          </ul>
        ) : (
          <p>No individual criteria specified.</p>
        )}
        {!!milestone.required_artifacts.length && (
          <p>Required artifacts · {milestone.required_artifacts.join(", ")}</p>
        )}
        <Link
          href={
            "/projects/" + project_id + "/agreements/" + milestone.agreement_id
          }
          className="text-link underline"
        >
          View signed terms
        </Link>
      </section>
      {can_submit && (
        <SubmissionForm
          key={milestone.submissions.length}
          milestone={milestone}
        />
      )}
      <SubmissionHistory
        milestone={milestone}
        timezone={project.timezone}
        currency={project.currency}
      />
      {can_review && (
        <ReviewForm
          key={milestone.submissions.at(-1)?.id}
          milestone={milestone}
          currency={project.currency}
        />
      )}
    </div>
  )
}
