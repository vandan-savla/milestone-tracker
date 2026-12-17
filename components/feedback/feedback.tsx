import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Badge } from "@/components/ui/badge"
import { Layers, CircleAlert } from "lucide-react"
import { state_label } from "@/lib/workspace/format"

export function FormError({ message }: { message: string }) {
  if (!message) return null
  return (
    <Alert variant="destructive" role="alert">
      <CircleAlert />
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  )
}
export function EmptyState({
  title,
  description,
}: {
  title: string
  description?: string
}) {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <Layers />
        </EmptyMedia>
        <EmptyTitle>{title}</EmptyTitle>
        {description && <EmptyDescription>{description}</EmptyDescription>}
      </EmptyHeader>
    </Empty>
  )
}
export function StatusBadge({ state }: { state: string }) {
  return (
    <Badge
      variant={
        ["active", "executed", "accepted", "completed"].includes(state)
          ? "default"
          : "secondary"
      }
    >
      {state_label(state)}
    </Badge>
  )
}
