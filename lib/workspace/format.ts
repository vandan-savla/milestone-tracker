export function currency_scale(currency: string) {
  return (
    10 **
    (new Intl.NumberFormat("en", {
      style: "currency",
      currency,
    }).resolvedOptions().maximumFractionDigits ?? 2)
  )
}

export function money(amount: number | string, currency: string) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency }).format(
    Number(amount) / currency_scale(currency)
  )
}

export function date_label(value: string, timezone = "UTC", time = false) {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    ...(time && { timeStyle: "short" }),
    timeZone: value.length === 10 ? "UTC" : timezone,
  }).format(new Date(value))
}

export function state_label(state: string) {
  return state
    .replaceAll("_", " ")
    .replace(/^./, (letter) => letter.toUpperCase())
}
