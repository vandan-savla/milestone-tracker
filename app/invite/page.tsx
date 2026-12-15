import type { Metadata } from "next"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ApiError } from "@/server/api_error"
import { redemption_input } from "@/server/schemas/requests"
import { verified_session } from "@/server/services/auth/session"
import { accept_invitation } from "./accept_invitation"

export const metadata: Metadata = {
  title: "Accept project invitation",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
}

export default async function InvitePage({
  searchParams,
}: PageProps<"/invite">) {
  const params = await searchParams
  const invite = redemption_input.safeParse({ token: params.token })
  const session =
    invite.success && params.switch !== "1"
      ? await verified_session().catch((error: unknown) => {
          if (error instanceof ApiError && error.status === 401) return null
          throw error
        })
      : null
  const error =
    params.error === "403"
      ? "This invitation is unavailable for that account. Check the recipient and link."
      : params.error === "429"
        ? "Wait a moment and try again."
        : params.error === "400" || params.error === "401"
          ? "Check your email and password and try again."
          : params.error
            ? "Could not accept the invitation. Try again."
            : null

  return (
    <main className="mx-auto grid min-h-dvh w-full max-w-md content-center gap-5 px-6 py-12">
      <h1 className="text-2xl font-semibold tracking-tight">
        Accept project invitation
      </h1>
      {!invite.success ? (
        <p>
          This invitation link is invalid. Ask the freelancer for a new link.
        </p>
      ) : (
        <>
          <p className="text-muted-foreground">
            {session
              ? `Signed in as ${session.user.email}.`
              : "Sign in with the email that the freelancer invited."}
          </p>
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          <form
            action={accept_invitation.bind(null, invite.data.token)}
            className="grid gap-4"
          >
            {!session && (
              <>
                <div className="grid gap-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="username"
                    spellCheck={false}
                    enterKeyHint="next"
                    required
                    maxLength={254}
                    className="h-12 text-base"
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    enterKeyHint="go"
                    required
                    maxLength={128}
                    className="h-12 text-base"
                  />
                </div>
              </>
            )}
            <Button type="submit" className="h-12">
              {session ? "Accept invitation" : "Sign in and accept"}
            </Button>
          </form>
          {session && (
            <a
              className="w-fit underline underline-offset-4"
              href={`/invite?${new URLSearchParams({ token: invite.data.token, switch: "1" })}`}
            >
              Use another account
            </a>
          )}
        </>
      )}
    </main>
  )
}
