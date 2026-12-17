"use client"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { ArrowRight, Eye, EyeOff } from "lucide-react"
import { FieldGroup, Field, FieldLabel } from "@/components/ui/field"
import { Button } from "@/components/ui/button"
import {
  InputGroup,
  InputGroupInput,
  InputGroupAddon,
  InputGroupButton,
} from "@/components/ui/input-group"
import { TextField } from "@/components/form_fields/form_fields"
import { FormError } from "@/components/feedback/feedback"
import { workspace_api } from "@/lib/workspace/api"
import { useWorkspaceAction } from "@/hooks/use_workspace_action"

export function AuthForm({
  register,
  notice,
  destination,
}: {
  register: boolean
  notice: string
  destination: string
}) {
  const { pending, error, run } = useWorkspaceAction()
  const router = useRouter()
  const [visible, set_visible] = useState(false)
  const [message, set_message] = useState(notice)
  return (
    <section className="auth-form">
      <h1>{register ? "Create your account" : "Welcome back"}</h1>
      <p className="mb-8 text-muted-foreground">
        {register
          ? "Set up your freelance project workspace."
          : "Sign in to your project workspace."}
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const form = new FormData(event.currentTarget)
          run(async () => {
            const credentials = {
              email: form.get("email"),
              password: form.get("password"),
            }
            if (register) {
              await workspace_api("/auth/sign-up", "POST", {
                ...credentials,
                displayName: form.get("displayName"),
              })
              router.replace("/?auth=registered")
            } else {
              await workspace_api("/auth/sign-in", "POST", credentials)
              router.replace(destination)
            }
            router.refresh()
          })
          set_message("")
        }}
      >
        <FieldGroup>
          {register && (
            <TextField
              id="displayName"
              label="Display name"
              autoComplete="name"
              required
              maxLength={120}
            />
          )}
          <TextField
            id="email"
            label="Email address"
            type="email"
            placeholder="you@example.com"
            required
            maxLength={254}
            autoComplete="username"
            spellCheck={false}
          />
          <Field>
            <FieldLabel htmlFor="password">Password</FieldLabel>
            <InputGroup>
              <InputGroupInput
                id="password"
                name="password"
                type={visible ? "text" : "password"}
                autoComplete={register ? "new-password" : "current-password"}
                required
                minLength={register ? 8 : 1}
                maxLength={128}
                placeholder={
                  register ? "At least 8 characters" : "Enter your password"
                }
              />
              <InputGroupAddon align="inline-end">
                <InputGroupButton
                  type="button"
                  aria-label={visible ? "Hide password" : "Show password"}
                  aria-pressed={visible}
                  onClick={() => set_visible(!visible)}
                >
                  {visible ? <EyeOff /> : <Eye />}
                </InputGroupButton>
              </InputGroupAddon>
            </InputGroup>
          </Field>
          <FormError message={error} />
          {message && (
            <p role="status" className="text-sm">
              {message}
            </p>
          )}
          <Button type="submit" size="lg" disabled={pending}>
            {pending ? "Please wait…" : register ? "Create account" : "Sign in"}
            <ArrowRight data-icon="inline-end" />
          </Button>
        </FieldGroup>
      </form>
      <p className="mt-6 text-sm text-muted-foreground">
        {register ? "Already have an account?" : "New to Milestone?"}{" "}
        <Link
          className="font-bold text-foreground underline decoration-primary decoration-2 underline-offset-4"
          href={register ? "/" : "/?mode=register"}
        >
          {register ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </section>
  )
}
