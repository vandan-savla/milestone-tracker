import { notFound } from "next/navigation"
import {
  workspace_project,
  request_time,
} from "@/server/services/workspace/workspace"
import { workspace_record } from "@/server/services/workspace/records"
import { AgreementEditor } from "@/components/agreement_editor/agreement_editor"
import { PageHeading } from "@/components/page_heading/page_heading"
export default async function NewAgreement({
  params,
  searchParams,
}: PageProps<"/projects/[project_id]/agreements/new">) {
  const { project_id } = await params
  const project = await workspace_project(project_id)
  if (project.plan_versions.length || project.state !== "draft") notFound()
  const { from } = await searchParams
  const source =
    typeof from === "string"
      ? await workspace_record(project_id, from, "agreement")
      : undefined
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: project.timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(request_time())
  const expiry = new Date(request_time() + 7 * 86400000)
    .toISOString()
    .slice(0, 16)
  return (
    <div className="page-stack">
      <PageHeading
        title={source ? "Propose a change" : "New agreement"}
        description={source ? "Based on version " + source.version : undefined}
        back={["/projects/" + project.id, project.title]}
      />
      <AgreementEditor
        project={project}
        source={source}
        defaultStart={today}
        defaultExpiry={expiry}
      />
    </div>
  )
}
