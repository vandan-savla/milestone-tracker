import { workspace_session } from "@/server/services/workspace/workspace"
import { WorkspaceNavigation } from "@/components/workspace_navigation/workspace_navigation"

export default async function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode
}) {
  await workspace_session()
  return (
    <>
      <a className="skip-link" href="#workspace-main">
        Skip to content
      </a>
      <WorkspaceNavigation />
      <main id="workspace-main" className="workspace-main">
        {children}
      </main>
    </>
  )
}
