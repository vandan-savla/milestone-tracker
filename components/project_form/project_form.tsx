"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Plus, Send } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card"
import { FieldGroup } from "@/components/ui/field"
import {
  TextField,
  LongField,
  ChoiceField,
} from "@/components/form_fields/form_fields"
import {
  PlanFields,
  read_plan_fields,
} from "@/components/project_plan/plan_fields"
import { FormError } from "@/components/feedback/feedback"
import { useWorkspaceAction } from "@/hooks/use_workspace_action"
import { workspace_api } from "@/lib/workspace/api"
import type { Project } from "@/lib/workspace/types"

export function ProjectForm({ project }: { project?: Project }) {
  const [rows, set_rows] = useState(["first"])
  const [currency, set_currency] = useState("INR")
  const router = useRouter()
  const { run, pending, error } = useWorkspaceAction()

  return (
    <form
      className="grid max-w-4xl gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        const sender = (event.nativeEvent as SubmitEvent).submitter
        run(async () => {
          const brief = {
            title: data.get("title"),
            summary: data.get("summary"),
            details: project?.details ?? {},
          }
          const fields = project
            ? brief
            : {
                ...brief,
                role: data.get("role"),
                currency,
                timezone: data.get("timezone"),
                ...(rows.length && {
                  milestones: rows.map((key) =>
                    read_plan_fields(data, key, currency)
                  ),
                  sendProposal: sender?.getAttribute("value") === "send",
                }),
              }
          const result = await workspace_api<{ id: string }>(
            project ? "/projects/" + project.id : "/projects",
            project ? "PUT" : "POST",
            fields
          )
          router.push("/projects/" + result.id)
          router.refresh()
        })
      }}
    >
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Project brief</h2>
          </CardTitle>
          <CardDescription>
            Describe the work and choose your role on this project.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            {!project && (
              <ChoiceField
                id="role"
                label="I?m creating this project as"
                defaultValue="client"
                options={[
                  ["client", "Client ? I?m hiring"],
                  ["freelancer", "Freelancer ? I?m offering my work"],
                ]}
              />
            )}
            <TextField
              id="title"
              label="Project title"
              placeholder="e.g. Storefront redesign"
              required
              maxLength={200}
              defaultValue={project?.title}
            />
            <LongField
              id="summary"
              label="Project brief"
              placeholder="What?s the goal, and what should the finished project include?"
              maxLength={10000}
              defaultValue={project?.summary}
            />
            {!project && (
              <div className="field-pair">
                <TextField
                  id="currency"
                  label="Currency code"
                  value={currency}
                  onChange={(event) =>
                    set_currency(event.target.value.toUpperCase())
                  }
                  required
                  pattern="[A-Z]{3}"
                  maxLength={3}
                />
                <TextField
                  id="timezone"
                  label="Project timezone"
                  defaultValue="Asia/Kolkata"
                  required
                  maxLength={100}
                />
              </div>
            )}
          </FieldGroup>
        </CardContent>
      </Card>

      {!project && (
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Proposed milestones</h2>
            </CardTitle>
            <CardDescription>
              Set a fixed price for each delivery, or start with a brief and let
              the other party propose terms.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-5">
            {rows.map((key, index) => (
              <Card key={key} size="sm" className="gap-4">
                <CardHeader>
                  <CardTitle>
                    <h3>Milestone {index + 1}</h3>
                  </CardTitle>
                </CardHeader>
                <CardContent className="grid gap-4">
                  <PlanFields
                    prefix={key}
                    currency={/^[A-Z]{3}$/.test(currency) ? currency : "INR"}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="w-fit"
                    onClick={() => set_rows(rows.filter((row) => row !== key))}
                  >
                    Remove milestone
                  </Button>
                </CardContent>
              </Card>
            ))}
            <Button
              type="button"
              variant="outline"
              disabled={rows.length >= 100}
              className="w-fit"
              onClick={() => set_rows([...rows, crypto.randomUUID()])}
            >
              <Plus data-icon="inline-start" />
              Add milestone
            </Button>
          </CardContent>
        </Card>
      )}

      <FormError message={error} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" value="send" disabled={pending}>
          {!project && rows.length > 0 && <Send data-icon="inline-start" />}
          {pending
            ? "Saving?"
            : project
              ? "Save changes"
              : rows.length
                ? "Create project and send offer"
                : "Create project"}
        </Button>
        {!project && rows.length > 0 && (
          <Button
            type="submit"
            value="draft"
            variant="outline"
            disabled={pending}
          >
            Save as draft
          </Button>
        )}
      </div>
    </form>
  )
}
