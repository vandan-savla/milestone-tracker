import Link from "next/link"
import { PageHeading } from "@/components/page_heading/page_heading"
import { NotificationList } from "@/components/notification_list/notification_list"
import { workspace_session } from "@/server/services/workspace/workspace"
import { list_notifications } from "@/server/services/notifications/notifications"
import { notification_list_query } from "@/server/schemas/parameters"
export const metadata = { title: "Notifications" }
export default async function NotificationsPage({
  searchParams,
}: PageProps<"/notifications">) {
  const query = notification_list_query.safeParse(await searchParams)
  const { client, user } = await workspace_session()
  const data = await list_notifications(
    client,
    user.id,
    50,
    query.success ? query.data.before : undefined
  )
  return (
    <div className="page-stack">
      <PageHeading title="Notifications" />
      <NotificationList items={data.items} unreadCount={data.unreadCount} />
      {data.nextCursor && (
        <Link
          href={"/notifications?before=" + data.nextCursor}
          className="text-link"
        >
          Older notifications →
        </Link>
      )}
    </div>
  )
}
