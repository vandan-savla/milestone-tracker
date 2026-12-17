import Link from "next/link"
import { ChevronLeft } from "lucide-react"
export function PageHeading({
  title,
  description,
  back,
  action,
}: {
  title: string
  description?: string
  back?: readonly [string, string]
  action?: React.ReactNode
}) {
  return (
    <header className="page-heading">
      {back && (
        <Link href={back[0]} className="back-link">
          <ChevronLeft />
          {back[1]}
        </Link>
      )}
      <div className="heading-row">
        <div>
          <h1>{title}</h1>
          {description && <p>{description}</p>}
        </div>
        {action}
      </div>
    </header>
  )
}
