"use client"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Bell, CheckCheck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { FormError, EmptyState } from "@/components/feedback/feedback"
import { workspace_api } from "@/lib/workspace/api"
import { useWorkspaceAction } from "@/hooks/use_workspace_action"
import { date_label } from "@/lib/workspace/format"
import type { Notification } from "@/lib/workspace/types"

export function NotificationList({
  items,
  unreadCount,
}: {
  items: Notification[]
  unreadCount: number
}) {
  const { run, pending, error } = useWorkspaceAction()
  const router = useRouter()
  function mark_read(id?: string) {
    run(async () => {
      await workspace_api("/notifications" + (id ? "/" + id : ""), "PATCH")
      router.refresh()
    })
  }
  return (
    <section>
      <div className="section-heading">
        <h2>{unreadCount} unread</h2>
        <Button
          variant="outline"
          size="sm"
          disabled={pending || unreadCount === 0}
          onClick={() => mark_read()}
        >
          <CheckCheck data-icon="inline-start" />
          Mark all read
        </Button>
      </div>
      <FormError message={error} />
      {!items.length ? (
        <EmptyState title="No notifications yet" />
      ) : (
        <ul className="record-list">
          {items.map((item) => (
            <li key={item.id} className="notification-row">
              <Link href={"/projects/" + item.project_id}>
                <Bell />
                <div>
                  <strong>{item.title}</strong>
                  <small>{date_label(item.created_at)}</small>
                </div>
              </Link>
              {!item.read_at ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => mark_read(item.id)}
                  disabled={pending}
                >
                  Mark read
                </Button>
              ) : (
                <Badge variant="outline">Read</Badge>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
