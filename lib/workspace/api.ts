export async function workspace_api<T = unknown>(
  path: string,
  method = "GET",
  body?: object
): Promise<T> {
  const multipart = body instanceof FormData
  const response = await fetch("/api" + path, {
    method,
    cache: "no-store",
    headers:
      body && !multipart ? { "Content-Type": "application/json" } : undefined,
    body: multipart ? body : body ? JSON.stringify(body) : undefined,
  })
  const result = await response.json()
  if (!response.ok) {
    const details = result.error?.details
      ?.map((issue: { path: string; message: string }) =>
        [issue.path, issue.message].filter(Boolean).join(" — ")
      )
      .join(". ")
    throw new Error(
      details || result.error?.message || "The request could not be completed"
    )
  }
  return result.data
}
