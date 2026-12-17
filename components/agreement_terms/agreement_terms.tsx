import { date_label, money, state_label } from "@/lib/workspace/format"
import type { Agreement, AgreementTerms, Project } from "@/lib/workspace/types"

export function AgreementDetails({
  agreement,
  project,
}: {
  agreement: Agreement
  project: Project
}) {
  const { scope, exclusions, milestones, ...extra } =
    agreement.terms as AgreementTerms
  return (
    <div className="page-stack">
      <dl className="facts">
        <div>
          <dt>Proposed value</dt>
          <dd>
            {money(
              milestones.reduce((total, item) => total + item.amount_minor, 0),
              project.currency
            )}
          </dd>
        </div>
        <div>
          <dt>Earliest start</dt>
          <dd>{date_label(agreement.earliest_start_date)}</dd>
        </div>
        <div>
          <dt>Approval deadline</dt>
          <dd>{date_label(agreement.expires_at, project.timezone, true)}</dd>
        </div>
      </dl>
      <section className="detail-section">
        <h2>Scope of work</h2>
        <p>{scope}</p>
        {!!exclusions?.length && (
          <>
            <h3 className="font-bold">Exclusions</h3>
            <ul className="list-inside list-disc">
              {exclusions.map((item, index) => (
                <li key={index}>{item}</li>
              ))}
            </ul>
          </>
        )}
        {Object.keys(extra).length > 0 && (
          <>
            <h3 className="font-bold">Additional terms</h3>
            <pre>{JSON.stringify(extra, null, 2)}</pre>
          </>
        )}
      </section>
      <section className="detail-section">
        <h2>Schedule and reviews</h2>
        <p>
          {agreement.schedule_mode === "relative"
            ? "Work starts on the later of the earliest start and mutual approval."
            : "The agreement has a fixed start."}{" "}
          Dates use {project.timezone}. Each review has {agreement.review_days}{" "}
          calendar days. Corrections have {agreement.revision_days} calendar
          days.
        </p>
        <p>
          Automatic acceptance at review expiry is{" "}
          {agreement.auto_accept ? "enabled" : "disabled"}.
        </p>
      </section>
      <section className="detail-section">
        <h2>Contracted milestones</h2>
        {milestones.map((item, index) => (
          <article className="disclosure detail-section" key={index}>
            <h3 className="font-bold">
              {index + 1}. {item.title}
            </h3>
            <p>{item.deliverables}</p>
            <p>
              {money(item.amount_minor, project.currency)} ·{" "}
              {item.duration_days} days · {item.revision_allowance ?? 0}{" "}
              included revisions
            </p>
            {!!item.criteria?.length && (
              <div>
                <strong>Acceptance criteria</strong>
                <ul className="list-inside list-disc">
                  {item.criteria.map((c) => (
                    <li key={c.key}>
                      {c.description} (
                      {c.mandatory === false ? "optional" : "mandatory"})
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {!!item.required_artifacts?.length && (
              <p>Required artifacts · {item.required_artifacts.join(", ")}</p>
            )}
            {item.details && Object.keys(item.details).length > 0 && (
              <pre>{JSON.stringify(item.details, null, 2)}</pre>
            )}
          </article>
        ))}
      </section>
      <section className="detail-section" aria-labelledby="approval-heading">
        <h2 id="approval-heading">Approvals</h2>
        <dl className="grid gap-4 sm:grid-cols-2">
          {(["freelancer", "client"] as const).map((role) => {
            const consent =
              agreement[
                role === "freelancer" ? "freelancer_consent" : "client_consent"
              ]
            const participant = project.participants[role]
            return (
              <div key={role}>
                <dt>{state_label(role)}</dt>
                <dd className="font-semibold">
                  {consent?.name ?? participant ?? "Hasn’t joined"}
                </dd>
                {(consent || participant) && (
                  <dd className="text-sm text-muted-foreground">
                    {consent
                      ? "Approved " +
                        date_label(consent.approved_at, project.timezone, true)
                      : "Awaiting approval"}
                  </dd>
                )}
              </div>
            )
          })}
        </dl>
      </section>
    </div>
  )
}
