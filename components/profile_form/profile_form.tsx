"use client"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { useTheme } from "next-themes"
import { Button } from "@/components/ui/button"
import { FieldGroup } from "@/components/ui/field"
import {
  CheckField,
  ChoiceField,
  TextField,
} from "@/components/form_fields/form_fields"
import { FormError } from "@/components/feedback/feedback"
import { workspace_api } from "@/lib/workspace/api"
import { useWorkspaceAction } from "@/hooks/use_workspace_action"
import type { Profile } from "@/lib/workspace/types"

export function ProfileForm({
  profile,
  email,
}: {
  profile: Profile
  email: string
}) {
  const { setTheme } = useTheme()
  const router = useRouter()
  const [saved, set_saved] = useState(false)
  const { run, pending, error } = useWorkspaceAction()
  return (
    <div className="editor page-stack">
      <form
        onChange={() => set_saved(false)}
        onSubmit={(event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          run(async () => {
            await workspace_api("/profile", "PATCH", {
              displayName: data.get("displayName"),
              emailReminders: data.has("reminders"),
            })
            set_saved(true)
          })
        }}
      >
        <FieldGroup>
          <TextField
            id="displayName"
            label="Display name"
            autoComplete="name"
            defaultValue={profile.display_name}
            required
            maxLength={120}
          />
          <TextField
            id="account-email"
            label="Account email"
            value={email}
            readOnly
          />
          <CheckField
            id="reminders"
            label="Email me optional reminders"
            defaultChecked={profile.email_reminders}
          />
          <Button type="submit" disabled={pending} className="w-fit">
            Save profile
          </Button>
          {saved && <p role="status">Profile saved.</p>}
        </FieldGroup>
      </form>
      <ChoiceField
        id="appearance"
        label="Appearance"
        defaultValue=""
        options={[
          ["", "Choose a theme"],
          ["system", "System"],
          ["light", "Light"],
          ["dark", "Dark"],
        ]}
        onChange={(event) => {
          if (event.target.value) setTheme(event.target.value)
        }}
      />
      <FormError message={error} />
      <Button
        variant="outline"
        className="w-fit"
        disabled={pending}
        onClick={() =>
          run(async () => {
            await workspace_api("/auth/sign-out", "POST")
            router.replace("/")
            router.refresh()
          })
        }
      >
        Sign out
      </Button>
    </div>
  )
}
