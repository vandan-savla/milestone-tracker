import "server-only"
import { ApiError } from "@/server/api_error"
import { admin_client } from "../database/data_api"

export function private_bucket() {
  return admin_client().storage.from("milestone-private")
}

export async function private_download_url(path: string, name: string) {
  const expiresIn = 60
  const { data, error } = await private_bucket().createSignedUrl(
    path,
    expiresIn,
    {
      download: name,
    }
  )
  if (error)
    throw new ApiError(
      503,
      "storage_unavailable",
      "The file could not be loaded"
    )
  return { url: data.signedUrl, expiresIn }
}
