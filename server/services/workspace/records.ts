import "server-only"
import { notFound } from "next/navigation"
import { workspace_session } from "./workspace"
import { ApiError } from "@/server/api_error"
import { uuid } from "@/server/schemas/requests"
import { get_agreement } from "../agreements/agreements"
import { get_milestone } from "../milestones/milestones"
import type { Agreement, Milestone } from "@/lib/workspace/types"

export async function workspace_record(
  projectId: string,
  id: string,
  kind: "agreement"
): Promise<Agreement>
export async function workspace_record(
  projectId: string,
  id: string,
  kind: "milestone"
): Promise<Milestone>
export async function workspace_record(
  projectId: string,
  id: string,
  kind: "agreement" | "milestone"
) {
  if (!uuid.safeParse(projectId).success || !uuid.safeParse(id).success)
    notFound()
  const { client } = await workspace_session()
  try {
    return kind === "agreement"
      ? ((await get_agreement(client, projectId, id)) as Agreement)
      : ((await get_milestone(client, projectId, id)) as Milestone)
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound()
    throw error
  }
}
