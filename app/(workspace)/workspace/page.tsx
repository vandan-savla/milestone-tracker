import Link from "next/link"
import Image from "next/image"
import {
  Plus,
  ArrowRight,
  CircleCheck,
  LockKeyhole,
  PencilRuler,
  Activity,
  Bell,
} from "lucide-react"
import { buttonVariants } from "@/components/ui/button"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { ProjectTable } from "@/components/project_table/project_table"
import { workspace_session } from "@/server/services/workspace/workspace"
import { project_counts } from "@/server/services/workspace/overview"
import { list_projects } from "@/server/services/projects/projects"
import { list_notifications } from "@/server/services/notifications/notifications"
import { state_label } from "@/lib/workspace/format"
export const metadata = { title: "Overview" }
const icons = {
  active: Activity,
  draft: PencilRuler,
  completed: CircleCheck,
  closed: LockKeyhole,
}

export default async function Overview() {
  const { client, user } = await workspace_session()
  const [counts, projects, notifications] = await Promise.all([
    project_counts(client, user.id),
    list_projects(client, user.id, 5, undefined, { recent: true }),
    list_notifications(client, user.id, 3),
  ])
  return (
    <div className="page-stack">
      <section className="overview-cover">
        <Image
          src="/ridgeline.webp"
          alt=""
          fill
          sizes="(min-width:1200px) 1120px, 100vw"
          className="object-cover"
        />
        <div className="overview-copy">
          <h1>
            Workspace overview<span>.</span>
          </h1>
          <p>Your freelance projects, agreements and deliveries.</p>
          <Link href="/projects/new" className={buttonVariants()}>
            <Plus data-icon="inline-start" />
            New project
          </Link>
        </div>
      </section>
      <section className="stats-grid" aria-label="Project totals">
        {counts.map(({ state, count }) => {
          const Icon = icons[state]
          return (
            <Link
              key={state}
              href={"/projects?state=" + state}
              className="stat-link"
            >
              <Card size="sm">
                <CardHeader>
                  <CardTitle>
                    <Icon className="mr-2 inline size-4" />
                    {state_label(state)} projects
                  </CardTitle>
                </CardHeader>
                <CardContent className="stat-value">{count}</CardContent>
              </Card>
            </Link>
          )
        })}
      </section>
      <section>
        <div className="section-heading">
          <h2>Recent projects</h2>
          <Link href="/projects" className="text-link">
            All projects <ArrowRight />
          </Link>
        </div>
        <ProjectTable projects={projects.items} userId={user.id} />
      </section>
      <section>
        <div className="section-heading">
          <h2>Notifications</h2>
          <Link href="/notifications" className="text-link">
            View all ({notifications.unreadCount} unread)
            <ArrowRight />
          </Link>
        </div>
        {notifications.items.length ? (
          <ul className="record-list">
            {notifications.items.map((item) => (
              <li key={item.id}>
                <Link href={"/projects/" + item.project_id}>
                  <Bell />
                  {item.title}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">You’re all caught up.</p>
        )}
      </section>
    </div>
  )
}
