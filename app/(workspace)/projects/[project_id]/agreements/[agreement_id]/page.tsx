import {
  workspace_session,
  workspace_project,
  request_time,
} from "@/server/services/workspace/workspace"
import { workspace_record } from "@/server/services/workspace/records"
import { PageHeading } from "@/components/page_heading/page_heading"
import { AgreementEditor } from "@/components/agreement_editor/agreement_editor"
import { AgreementDetails } from "@/components/agreement_terms/agreement_terms"
import { VersionChanges } from "@/components/agreement_terms/version_changes"
import { AgreementActions } from "@/components/agreement_actions/agreement_actions"
import { StatusBadge } from "@/components/feedback/feedback"
export default async function AgreementPage({
  params,
  searchParams,
}: PageProps<"/projects/[project_id]/agreements/[agreement_id]">) {
  const { project_id, agreement_id } = await params
  const [project, agreement, { user }, query] = await Promise.all([
    workspace_project(project_id),
    workspace_record(project_id, agreement_id, "agreement"),
    workspace_session(),
    searchParams,
  ])
  const edit =
    !project.plan_versions.length &&
    query.edit === "1" &&
    agreement.state === "draft" &&
    project.state === "draft" &&
    agreement.authored_by === user.id
  const previous =
    !edit && agreement.based_on_id
      ? await workspace_record(project_id, agreement.based_on_id, "agreement")
      : undefined
  return (
    <div className="page-stack">
      <PageHeading
        title={(edit ? "Edit agreement v" : "Agreement v") + agreement.version}
        back={["/projects/" + project_id, project.title]}
        action={<StatusBadge state={agreement.state} />}
      />
      {edit ? (
        <AgreementEditor
          key={agreement.id}
          project={project}
          source={agreement}
          edit
          defaultStart={agreement.earliest_start_date}
          defaultExpiry={agreement.expires_at}
        />
      ) : (
        <>
          {previous && (
            <VersionChanges previous={previous} current={agreement} />
          )}
          <AgreementDetails agreement={agreement} project={project} />
          {(!project.plan_versions.length ||
            agreement.state === "executed") && (
            <AgreementActions
              agreement={agreement}
              project={project}
              userId={user.id}
              expired={Date.parse(agreement.expires_at) <= request_time()}
            />
          )}
        </>
      )}
    </div>
  )
}
