"use client"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { LayoutDashboard, Folders, Bell, CircleUserRound } from "lucide-react"
import { Brand } from "@/components/brand/brand"

const destinations = [
  { href: "/workspace", name: "Overview", icon: LayoutDashboard },
  { href: "/projects", name: "Projects", icon: Folders },
  { href: "/notifications", name: "Notifications", icon: Bell },
  { href: "/profile", name: "Profile", icon: CircleUserRound },
]

export function WorkspaceNavigation() {
  const pathname = usePathname()
  return (
    <header className="workspace-nav">
      <div className="nav-inner">
        <Brand href="/workspace" />
        <nav aria-label="Workspace">
          {destinations.map(({ href, name, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(href + "/")
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
              >
                <Icon aria-hidden="true" />
                {name}
              </Link>
            )
          })}
        </nav>
      </div>
    </header>
  )
}
