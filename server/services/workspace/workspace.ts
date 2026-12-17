import "server-only"
import { cache } from "react"
import { notFound, redirect } from "next/navigation"
import { ApiError } from "@/server/api_error"
import { read_session } from "../auth/session"
import { get_project } from "../projects/projects"
import { uuid } from "@/server/schemas/requests"
import type { Project } from "@/lib/workspace/types"

export const request_time = cache(Date.now)

export const workspace_session = cache(async () => {
  try {
    return await read_session()
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) redirect("/")
    throw error
  }
})

export const workspace_project = cache(async (id: string) => {
  if (!uuid.safeParse(id).success) notFound()
  const { client } = await workspace_session()
  try {
    return (await get_project(client, id)) as Project
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) notFound()
    throw error
  }
})
