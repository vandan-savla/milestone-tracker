import "server-only"
import { createHash, randomUUID } from "node:crypto"
import type { z } from "zod"
import { ApiError } from "@/server/api_error"
import type { submission_input } from "../../schemas/requests"
import {
  private_bucket,
  private_download_url,
} from "../storage/private_storage"

export const upload_max_bytes = 4 * 1024 * 1024

type SubmissionArtifact = { name: string; criterion_keys: string[] } & (
  | { external_url: string }
  | {
      object_key: string
      sha256: string
      content_type: string
      byte_count: number
    }
)

export function require_freelancer(freelancer: string | null, actor: string) {
  if (freelancer !== actor)
    throw new ApiError(
      403,
      "forbidden",
      "Only the project freelancer can submit work"
    )
}

export function require_uploadable_state(state: string) {
  if (!["not_started", "in_progress", "revision_requested"].includes(state))
    throw new ApiError(
      409,
      "conflict",
      "This milestone is not accepting uploads"
    )
}

export async function upload_artifact(
  project: string,
  milestone: string,
  file: File
) {
  if (file.size > upload_max_bytes)
    throw new ApiError(413, "payload_too_large", "Files must be at most 4 MiB")
  if (!file.size)
    throw new ApiError(400, "empty_file", "Select a non-empty file")

  const upload_id = randomUUID()
  const path = `${project}/milestones/${milestone}/${upload_id}`
  const bytes = Buffer.from(await file.arrayBuffer())
  const sha256 = createHash("sha256").update(bytes).digest("hex")
  const contentType = /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/i.test(
    file.type
  )
    ? file.type
    : "application/octet-stream"
  const { error } = await private_bucket().upload(path, bytes, {
    contentType: "application/octet-stream",
    upsert: false,
    cacheControl: "0",
    metadata: { sha256, contentType },
  })
  if (error)
    throw new ApiError(
      503,
      "upload_unavailable",
      "The artifact could not be saved"
    )
  return { upload_id, sha256, byte_count: bytes.length }
}

export async function resolve_artifacts(
  project: string,
  milestone: string,
  artifacts: z.output<typeof submission_input>["artifacts"]
): Promise<SubmissionArtifact[]> {
  const bucket = private_bucket()
  const resolved: SubmissionArtifact[] = []
  // Read Storage metadata in sequence to bound the requests per submission.
  for (const artifact of artifacts) {
    if ("external_url" in artifact) {
      resolved.push(artifact)
      continue
    }
    const { upload_id, ...fields } = artifact
    const object_key = `${project}/milestones/${milestone}/${upload_id}`
    const { data, error } = await bucket.info(object_key)
    if (error) {
      if (error.statusCode === "404" || error.status === 404)
        throw new ApiError(
          404,
          "upload_not_found",
          "Upload not found for this milestone"
        )
      throw new ApiError(
        503,
        "storage_unavailable",
        "The upload could not be verified"
      )
    }
    const sha256: unknown = data.metadata?.sha256
    const content_type: unknown = data.metadata?.contentType
    if (
      typeof sha256 !== "string" ||
      !/^[0-9a-f]{64}$/.test(sha256) ||
      typeof content_type !== "string" ||
      !data.size
    )
      throw new ApiError(
        422,
        "invalid_upload",
        "The upload metadata is incomplete"
      )
    resolved.push({
      ...fields,
      object_key,
      sha256,
      content_type,
      byte_count: data.size,
    })
  }
  return resolved
}

export function artifact_download_url(
  project: string,
  milestone: string,
  upload: string,
  submissions: {
    files: { name: string; object_key?: string; sha256?: string }[]
  }[]
) {
  const path = `${project}/milestones/${milestone}/${upload}`
  const file = submissions
    .flatMap(({ files }) => files)
    .find(({ object_key }) => object_key === path)
  if (!file) throw new ApiError(404, "not_found", "Submitted file not found")

  const name = file.name.replace(/[^a-zA-Z0-9_. -]/g, "_").replace(/^\.+$/, "_")
  return private_download_url(path, name).then((download) => ({
    ...download,
    sha256: file.sha256,
  }))
}
