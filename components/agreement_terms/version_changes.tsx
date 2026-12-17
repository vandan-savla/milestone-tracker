import type { Agreement } from "@/lib/workspace/types"
const contract_fields = [
  "terms",
  "earliest_start_date",
  "expires_at",
  "schedule_mode",
  "review_days",
  "revision_days",
  "auto_accept",
] as const

function differences(
  before: unknown,
  after: unknown,
  path: string
): { path: string; before: unknown; after: unknown }[] {
  if (Object.is(before, after)) return []
  if (
    before &&
    after &&
    typeof before === "object" &&
    typeof after === "object"
  ) {
    const left = before as Record<string, unknown>,
      right = after as Record<string, unknown>
    return Array.from(
      new Set([...Object.keys(left), ...Object.keys(right)])
    ).flatMap((key) =>
      differences(
        left[key],
        right[key],
        path +
          " / " +
          (Array.isArray(after)
            ? String(Number(key) + 1)
            : key.replaceAll("_", " "))
      )
    )
  }
  return [{ path, before, after }]
}

export function VersionChanges({
  previous,
  current,
}: {
  previous: Agreement
  current: Agreement
}) {
  const changes = contract_fields.flatMap((field) =>
    differences(previous[field], current[field], field.replaceAll("_", " "))
  )
  return (
    <details className="disclosure">
      <summary>
        Compare with version {previous.version} ({changes.length} changes)
      </summary>
      {changes.length ? (
        <dl className="grid gap-4">
          {changes.map((change) => (
            <div key={change.path}>
              <dt className="font-bold">{change.path}</dt>
              <dd>
                Previous ·{" "}
                {typeof change.before === "string"
                  ? change.before
                  : (JSON.stringify(change.before) ?? "Unset")}
              </dd>
              <dd>
                Current ·{" "}
                {typeof change.after === "string"
                  ? change.after
                  : (JSON.stringify(change.after) ?? "Unset")}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p>Contract terms are identical.</p>
      )}
    </details>
  )
}
