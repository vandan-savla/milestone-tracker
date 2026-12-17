import type { ComponentProps } from "react"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Checkbox } from "@/components/ui/checkbox"

export function TextField({
  label,
  id,
  ...props
}: ComponentProps<typeof Input> & { label: string; id: string }) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} name={id} {...props} />
    </Field>
  )
}
export function LongField({
  label,
  id,
  ...props
}: ComponentProps<typeof Textarea> & { label: string; id: string }) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Textarea id={id} name={id} rows={3} {...props} />
    </Field>
  )
}
export function ChoiceField({
  label,
  id,
  options,
  ...props
}: ComponentProps<typeof NativeSelect> & {
  label: string
  id: string
  options: readonly (readonly [string, string])[]
}) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <NativeSelect id={id} name={id} className="w-full" {...props}>
        {options.map(([value, text]) => (
          <NativeSelectOption key={value} value={value}>
            {text}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  )
}
export function CheckField({
  label,
  id,
  ...props
}: ComponentProps<typeof Checkbox> & { label: string; id: string }) {
  return (
    <Field orientation="horizontal">
      <Checkbox id={id} name={id} {...props} />
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
    </Field>
  )
}
