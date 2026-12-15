import { z } from "zod"
import { notification_id, uuid } from "./requests"

export const project_parameters = z.object({ project_id: uuid })
export const agreement_parameters = project_parameters.extend({
  agreement_id: uuid,
})
export const milestone_parameters = project_parameters.extend({
  milestone_id: uuid,
})
export const file_parameters = milestone_parameters.extend({ upload_id: uuid })
export const submission_parameters = milestone_parameters.extend({
  submission_id: uuid,
})
export const notification_parameters = z.object({ notification_id })

const page_query = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .optional()
    .default(50)
    .describe("Maximum number of results per page."),
})

export const project_list_query = page_query.extend({
  after: uuid.optional().meta({
    description: "Omit for the first page. Then use nextCursor.",
    example: "00000000-0000-4000-8000-000000000001",
  }),
})
export const agreement_list_query = page_query.extend({
  before: z.coerce
    .number()
    .int()
    .min(1)
    .max(2147483647)
    .optional()
    .describe("Omit for the first page. Then use the version in nextCursor."),
})
export const notification_list_query = page_query.extend({
  before: notification_id.optional().meta({
    description: "Omit for the first page. Then use nextCursor.",
    example: "100",
  }),
})

export const upload_body = z.strictObject({
  file: z.file().min(1).max(4194304).describe("One file up to 4 MiB."),
})
