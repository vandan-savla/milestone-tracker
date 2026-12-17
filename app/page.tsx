import { redirect } from "next/navigation"
import { read_session } from "@/server/services/auth/session"
import { ApiError } from "@/server/api_error"
import { Brand } from "@/components/brand/brand"
import { AuthCover } from "@/components/auth/auth_cover"
import { AuthForm } from "@/components/auth/auth_form"

export default async function Home({ searchParams }: PageProps<"/">) {
  const params = await searchParams
  const destination =
    typeof params.next === "string" &&
    /^\/(projects|workspace|notifications|profile)(?:\/|\?|$)/.test(
      params.next
    ) &&
    !params.next.includes("\\")
      ? params.next
      : "/workspace"
  const session = await read_session().catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 401) return null
    throw error
  })
  if (session) redirect(destination)
  const notice =
    params.auth === "registered"
      ? "Account request received. Confirm your email if prompted, then sign in."
      : params.auth === "invalid"
        ? "This confirmation link is invalid or expired."
        : params.auth === "confirmed"
          ? "Email confirmed. You can sign in."
          : ""
  const register = params.mode === "register"
  return (
    <main className="auth-layout">
      <div className="auth-left">
        <Brand />
        <div className="auth-center">
          <AuthForm
            key={register ? "register" : "login"}
            register={register}
            notice={notice}
            destination={destination}
          />
        </div>
      </div>
      <AuthCover />
    </main>
  )
}
