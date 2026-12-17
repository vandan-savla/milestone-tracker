import { PageHeading } from "@/components/page_heading/page_heading"
import { ProjectForm } from "@/components/project_form/project_form"
export default function NewProject() {
  return (
    <div className="page-stack">
      <PageHeading title="New project" back={["/projects", "Projects"]} />
      <ProjectForm />
    </div>
  )
}
