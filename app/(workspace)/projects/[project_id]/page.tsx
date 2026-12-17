import { ProjectLifecycle } from "@/components/project_lifecycle/project_lifecycle"
import { ProjectDelete } from "@/components/project_delete/project_delete"
import { test_project_delete_enabled } from "@/server/services/projects/test_project_delete"
import { ProjectDeliveries } from "@/components/project_deliveries/project_deliveries"
import { ProjectPlan } from "@/components/project_plan/project_plan"
import { read_plan } from "@/server/services/projects/milestone_plan"
import Link from "next/link"
import { FileText, Pencil, Plus } from "lucide-react"
import { buttonVariants } from "@/components/ui/button"
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert"
import { PageHeading } from "@/components/page_heading/page_heading"
import { EmptyState, StatusBadge } from "@/components/feedback/feedback"
import { Invitation } from "@/components/invitation/invitation"
import {
  workspace_session,
  workspace_project,
  request_time,
} from "@/server/services/workspace/workspace"
import { list_agreements } from "@/server/services/agreements/agreements"
import { list_milestones } from "@/server/services/milestones/milestones"
import { agreement_list_query } from "@/server/schemas/parameters"
import { date_label, money } from "@/lib/workspace/format"

export default async function ProjectPage({
  params,
  searchParams,
}: PageProps<"/projects/[project_id]">) {
  const { project_id } = await params
  const { client, user } = await workspace_session()
  const cursor = agreement_list_query.safeParse(await searchParams)
  const [project, agreements, milestones] = await Promise.all([
    workspace_project(project_id),
    list_agreements(
      client,
      project_id,
      50,
      cursor.success ? cursor.data.before : undefined
    ),
    list_milestones(client, project_id),
  ])
  const offers = await read_plan(client, project_id, project.plan_versions)
  const parent = "/projects/" + project_id
  const freelancer = project.freelancer_user_id === user.id
  const creator = project.created_by === user.id
  const can_delete = creator && test_project_delete_enabled()
  const missing_participant =
    !project.client_user_id || !project.freelancer_user_id
  const as_of = request_time()
  const legacy_offer =
    !project.plan_versions.length &&
    agreements.items.find(
      (agreement) =>
        agreement.state === "published" &&
        agreement.authored_by !== user.id &&
        Date.parse(agreement.expires_at) > as_of
    )
  const can_start_plan =
    !project.plan_versions.length &&
    project.state === "draft" &&
    !agreements.items.length &&
    !cursor.data?.before
  return (
    <div className="page-stack">
      <PageHeading
        title={project.title}
        description={project.summary}
        back={["/projects", "Projects"]}
        action={
          creator &&
          (project.state !== "closed" || can_delete) && (
            <div className="flex flex-wrap gap-2">
              {project.state !== "closed" && (
                <Link
                  className={buttonVariants({ variant: "outline" })}
                  href={parent + "/edit"}
                >
                  <Pencil data-icon="inline-start" />
                  Edit project
                </Link>
              )}
              {can_delete && <ProjectDelete project={project} />}
            </div>
          )
        }
      />
      <dl className="facts">
        <div>
          <dt>Project value</dt>
          <dd>{money(project.total_amount_minor, project.currency)}</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>
            <StatusBadge state={project.state} />
          </dd>
        </div>
        <div>
          <dt>Client</dt>
          <dd>
            {project.participants.client ?? "Hasn’t joined"}
            {!freelancer && project.participants.client && " (you)"}
          </dd>
        </div>
        <div>
          <dt>Freelancer</dt>
          <dd>
            {project.participants.freelancer ?? "Hasn’t joined"}
            {freelancer && project.participants.freelancer && " (you)"}
          </dd>
        </div>
        <div>
          <dt>Timezone</dt>
          <dd>{project.timezone}</dd>
        </div>
      </dl>
      <ProjectLifecycle project={project} freelancer={freelancer} />
      {creator && project.state === "draft" && missing_participant && (
        <Invitation
          projectId={project.id}
          recipient={freelancer ? "client" : "freelancer"}
        />
      )}
      <ProjectDeliveries
        project={project}
        milestones={milestones}
        freelancer={freelancer}
        now={as_of}
      />
      {(project.plan_versions.length > 0 ||
        can_start_plan ||
        project.state === "active" ||
        project.state === "completed") && (
        <ProjectPlan
          asOf={as_of}
          canAppend={
            project.plan_versions.length > 0 ||
            can_start_plan ||
            project.state === "active" ||
            project.state === "completed"
          }
          project={project}
          offers={offers}
          userId={user.id}
        />
      )}
      {legacy_offer && (
        <Alert id="offers">
          <AlertTitle>An agreement is ready for your response</AlertTitle>
          <AlertDescription>
            <Link
              className="text-link"
              href={parent + "/agreements/" + legacy_offer.id}
            >
              Review terms and accept
            </Link>
          </AlertDescription>
        </Alert>
      )}
      {!can_start_plan && (
        <section>
          <div className="section-heading">
            <h2>
              {project.plan_versions.length ? "Version history" : "Agreements"}
            </h2>
            {!project.plan_versions.length && project.state === "draft" && (
              <Link
                className={buttonVariants({ variant: "outline", size: "sm" })}
                href={parent + "/agreements/new"}
              >
                <Plus data-icon="inline-start" />
                New draft
              </Link>
            )}
          </div>
          {agreements.items.length ? (
            <ul className="record-list">
              {agreements.items.map((item) => (
                <li key={item.id}>
                  <Link href={parent + "/agreements/" + item.id}>
                    <FileText />
                    <div className="grow">
                      <strong>Agreement v{item.version}</strong>
                      <small>
                        {date_label(item.created_at, project.timezone)}
                      </small>
                    </div>
                    <StatusBadge state={item.state} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="No agreement versions yet"
              description="Draft the scope and milestones to start negotiating."
            />
          )}
          {agreements.nextCursor && (
            <Link
              className="text-link"
              href={parent + "?before=" + agreements.nextCursor}
            >
              Older versions →
            </Link>
          )}
        </section>
      )}
    </div>
  )
}
