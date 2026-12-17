"use client"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { Button, buttonVariants } from "@/components/ui/button"
import { FormError } from "@/components/feedback/feedback"
import { workspace_api } from "@/lib/workspace/api"
import { useWorkspaceAction } from "@/hooks/use_workspace_action"
import type { Agreement, Project } from "@/lib/workspace/types"

export function AgreementActions({
  agreement,
  project,
  userId,
  expired,
}: {
  agreement: Agreement
  project: Project
  userId: string
  expired: boolean
}) {
  const { run, pending, error } = useWorkspaceAction()
  const [withdraw, set_withdraw] = useState(false)
  const router = useRouter()
  const base = "/projects/" + project.id + "/agreements/" + agreement.id
  const consent =
    userId === project.freelancer_user_id
      ? agreement.freelancer_consent
      : agreement.client_consent
  function act(name: string, body?: object) {
    run(async () => {
      await workspace_api(base + "/" + name, "POST", body)
      set_withdraw(false)
      router.refresh()
    })
  }
  return (
    <section className="detail-section">
      <FormError message={error} />
      {agreement.state === "published" && !expired && !consent && (
        <p>By approving, I agree to the terms of this version.</p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        {agreement.state === "draft" &&
          agreement.authored_by === userId &&
          project.state === "draft" && (
            <>
              <Link
                className={buttonVariants({ variant: "outline" })}
                href={base + "?edit=1"}
              >
                Edit draft
              </Link>
              <Button
                disabled={pending || expired}
                onClick={() => act("publish")}
              >
                Publish proposal
              </Button>
            </>
          )}
        {agreement.state === "published" && !expired && (
          <>
            {!consent && (
              <Button
                disabled={pending || !agreement.contentHash}
                onClick={() =>
                  act("approve", { contentHash: agreement.contentHash })
                }
              >
                Approve version {agreement.version}
              </Button>
            )}
            <Link
              className={buttonVariants({ variant: "outline" })}
              href={
                "/projects/" +
                project.id +
                "/agreements/new?from=" +
                agreement.id
              }
            >
              Propose change
            </Link>
            <Button
              variant="ghost"
              disabled={pending}
              onClick={() => set_withdraw(!withdraw)}
            >
              {withdraw ? "Cancel" : "Withdraw proposal"}
            </Button>
            {withdraw && (
              <Button
                variant="destructive"
                disabled={pending}
                onClick={() => act("withdraw")}
              >
                Confirm withdrawal
              </Button>
            )}
          </>
        )}
        {agreement.state === "executed" &&
          (agreement.pdf_state === "ready" ? (
            <Button
              variant="outline"
              disabled={pending}
              onClick={() =>
                run(async () => {
                  const file = await workspace_api<{ url: string }>(
                    base + "/document"
                  )
                  window.location.assign(file.url)
                })
              }
            >
              Download signed PDF
            </Button>
          ) : (
            <p>Signed PDF · {agreement.pdf_state ?? "pending"}</p>
          ))}
        {expired && ["published", "draft"].includes(agreement.state) && (
          <p>The approval deadline has passed.</p>
        )}
      </div>
    </section>
  )
}
