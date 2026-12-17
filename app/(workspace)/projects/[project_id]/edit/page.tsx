import { notFound } from "next/navigation"
import { PageHeading } from "@/components/page_heading/page_heading"
import { ProjectForm } from "@/components/project_form/project_form"
import {
  workspace_session,
  workspace_project,
} from "@/server/services/workspace/workspace"
export default async function EditProject({
  params,
}: PageProps<"/projects/[project_id]/edit">) {
  const { project_id } = await params
  const [project, { user }] = await Promise.all([
    workspace_project(project_id),
    workspace_session(),
  ])
  if (project.created_by !== user.id || project.state === "closed") notFound()
  return (
    <div className="page-stack">
      <PageHeading
        title="Edit project"
        back={["/projects/" + project_id, project.title]}
      />
      <ProjectForm project={project} />
    </div>
  )
}
