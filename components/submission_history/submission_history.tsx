"use client"
import { Button } from "@/components/ui/button"
import { FormError, EmptyState } from "@/components/feedback/feedback"
import { workspace_api } from "@/lib/workspace/api"
import { useWorkspaceAction } from "@/hooks/use_workspace_action"
import { date_label, state_label, money } from "@/lib/workspace/format"
import type { Milestone } from "@/lib/workspace/types"
export function SubmissionHistory({
  milestone,
  timezone,
  currency,
}: {
  milestone: Milestone
  timezone: string
  currency: string
}) {
  const { run, pending, error } = useWorkspaceAction()
  return (
    <section id="delivery-history" className="detail-section">
      <h2>Submission history</h2>
      <FormError message={error} />
      {milestone.submissions.length === 0 && (
        <EmptyState title="No submissions yet" />
      )}
      {milestone.submissions
        .slice()
        .reverse()
        .map((submission) => (
          <article key={submission.id} className="disclosure detail-section">
            <h3 className="font-bold">Submission v{submission.version}</h3>
            <p>
              {date_label(submission.submitted_at, timezone, true)} ·{" "}
              {submission.is_late ? "Late" : "On time"}
            </p>
            {submission.note && (
              <p className="whitespace-pre-line">{submission.note}</p>
            )}
            <ul>
              {submission.files.map((file, index) => {
                const url =
                  typeof file.external_url === "string" &&
                  /^https?:\/\//i.test(file.external_url)
                    ? file.external_url
                    : undefined
                const upload =
                  typeof file.object_key === "string"
                    ? file.object_key.split("/").at(-1)
                    : undefined
                return (
                  <li key={index}>
                    {url ? (
                      <a
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-link underline"
                      >
                        {String(file.name)} ↗
                      </a>
                    ) : upload ? (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={pending}
                        onClick={() =>
                          run(async () => {
                            const result = await workspace_api<{ url: string }>(
                              "/projects/" +
                                milestone.project_id +
                                "/milestones/" +
                                milestone.id +
                                "/uploads/" +
                                upload
                            )
                            window.location.assign(result.url)
                          })
                        }
                      >
                        Download {String(file.name)}
                      </Button>
                    ) : (
                      String(file.name)
                    )}
                    {Array.isArray(file.criterion_keys) &&
                      file.criterion_keys.length > 0 && (
                        <p className="text-sm text-muted-foreground">
                          {file.criterion_keys
                            .map(
                              (key) =>
                                milestone.criteria.find((c) => c.key === key)
                                  ?.description ?? key
                            )
                            .join(" · ")}
                        </p>
                      )}
                  </li>
                )
              })}
            </ul>
            {typeof submission.review?.status === "string" && (
              <p>Review · {state_label(submission.review.status)}</p>
            )}
            {typeof submission.review?.feedback === "string" && (
              <p>{submission.review.feedback}</p>
            )}
            {submission.review?.decisions &&
            typeof submission.review.decisions === "object" ? (
              <ul>
                {Object.entries(submission.review.decisions).map(
                  ([key, value]) => (
                    <li key={key}>
                      {milestone.criteria.find((c) => c.key === key)
                        ?.description ?? key}{" "}
                      · {state_label(String(value))}
                    </li>
                  )
                )}
              </ul>
            ) : null}
            {submission.review?.partial_proposal &&
            typeof submission.review.partial_proposal === "object" ? (
              <p>
                Partial acceptance proposed ·{" "}
                {money(
                  Number(
                    (
                      submission.review.partial_proposal as {
                        amount_minor: number
                      }
                    ).amount_minor
                  ),
                  currency
                )}{" "}
                ·{" "}
                {String(
                  (submission.review.partial_proposal as { reason: string })
                    .reason
                )}
              </p>
            ) : null}
          </article>
        ))}
    </section>
  )
}
