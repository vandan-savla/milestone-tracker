import Link from "next/link"
import { ArrowUpRight, Folder } from "lucide-react"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { EmptyState, StatusBadge } from "@/components/feedback/feedback"
import { money } from "@/lib/workspace/format"
import type { Project } from "@/lib/workspace/types"

export function ProjectTable({
  projects,
  userId,
}: {
  projects: Project[]
  userId: string
}) {
  if (!projects.length)
    return (
      <EmptyState
        title="No projects found"
        description="Create a project, accept an invitation, or adjust your filters."
      />
    )
  return (
    <Table aria-label="Projects">
      <TableHeader>
        <TableRow>
          <TableHead>Project name</TableHead>
          <TableHead>Status</TableHead>
          <TableHead className="hidden sm:table-cell">Your role</TableHead>
          <TableHead className="hidden text-right md:table-cell">
            Project value
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {projects.map((project) => {
          const freelancer = project.freelancer_user_id === userId
          const counterparty = freelancer
            ? project.participants.client
            : project.participants.freelancer
          return (
            <TableRow key={project.id}>
              <TableCell>
                <Link href={"/projects/" + project.id} className="project-link">
                  <span className="folder-icon">
                    <Folder />
                  </span>
                  <span>{project.title}</span>
                  <ArrowUpRight className="size-3.5 shrink-0" />
                </Link>
                <p className="mt-1 text-sm break-words whitespace-normal text-muted-foreground">
                  {freelancer ? "Client" : "Freelancer"} ·{" "}
                  {counterparty ?? "Hasn’t joined"}
                </p>
              </TableCell>
              <TableCell>
                <StatusBadge state={project.state} />
              </TableCell>
              <TableCell className="hidden sm:table-cell">
                {freelancer ? "Freelancer" : "Client"}
              </TableCell>
              <TableCell className="hidden text-right tabular-nums md:table-cell">
                {money(project.total_amount_minor, project.currency)}
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
