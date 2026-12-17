import Link from "next/link"
import { Plus } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { PageHeading } from "@/components/page_heading/page_heading"
import { ProjectTable } from "@/components/project_table/project_table"
import { workspace_session } from "@/server/services/workspace/workspace"
import { list_projects } from "@/server/services/projects/projects"
import { project_state, uuid } from "@/server/schemas/requests"
export const metadata = { title: "Projects" }
export default async function ProjectsPage({
  searchParams,
}: PageProps<"/projects">) {
  const params = await searchParams
  const query =
    typeof params.q === "string" ? params.q.trim().slice(0, 200) : ""
  const state = project_state.safeParse(params.state).data ?? ""
  const after = uuid.safeParse(params.after)
  const { client, user } = await workspace_session()
  const { items, nextCursor } = await list_projects(
    client,
    user.id,
    50,
    after.success ? after.data : undefined,
    { query, state }
  )
  return (
    <div className="page-stack">
      <PageHeading
        title="Projects"
        description="Projects you manage or collaborate on."
        action={
          <Link href="/projects/new" className={buttonVariants()}>
            <Plus data-icon="inline-start" />
            New project
          </Link>
        }
      />
      <form action="/projects" className="flex flex-wrap items-center gap-3">
        <Input
          aria-label="Project name"
          name="q"
          defaultValue={query}
          maxLength={200}
          placeholder="Search project names"
          className="max-w-xs"
        />
        <NativeSelect
          aria-label="Project status"
          name="state"
          defaultValue={state}
        >
          <NativeSelectOption value="">All statuses</NativeSelectOption>
          <NativeSelectOption value="active">Active</NativeSelectOption>
          <NativeSelectOption value="draft">Draft</NativeSelectOption>
          <NativeSelectOption value="completed">Completed</NativeSelectOption>
          <NativeSelectOption value="closed">Closed</NativeSelectOption>
        </NativeSelect>
        <Button type="submit" variant="secondary">
          Filter
        </Button>
      </form>
      <ProjectTable projects={items} userId={user.id} />
      {nextCursor && (
        <Link
          className="text-link"
          href={
            "/projects?" +
            new URLSearchParams({ q: query, state, after: nextCursor })
          }
        >
          Next projects →
        </Link>
      )}
    </div>
  )
}
