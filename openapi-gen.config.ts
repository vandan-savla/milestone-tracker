import { defineConfig, type OpenApiDocument } from "next-openapi-gen"
import { z } from "zod"
import {
  agreement_input,
  plan_action_input,
  project_lifecycle_input,
  approval_input,
  create_project_input,
  delete_project_input,
  invitation_input,
  profile_input,
  redemption_input,
  review_input,
  sign_in_input,
  sign_up_input,
  submission_input,
  update_project_input,
} from "./server/schemas/requests.ts"

const request_schemas = {
  agreement_input,
  plan_action_input,
  project_lifecycle_input,
  approval_input,
  create_project_input,
  delete_project_input,
  invitation_input,
  profile_input,
  redemption_input,
  review_input,
  sign_in_input,
  sign_up_input,
  submission_input,
  update_project_input,
}

export default defineConfig({
  openapi: "3.1.0",
  info: {
    title: "Milestone Tracker API",
    version: "1.0.0",
    description:
      "Sign in first. The browser sends the Supabase session cookie on same-origin requests. In an API client, keep the cookies returned by sign-in. Monetary values use the project's currency and minor units.",
  },
  servers: [{ url: "/api", description: "Current app" }],
  components: {
    securitySchemes: {
      SessionCookie: {
        type: "apiKey",
        in: "cookie",
        name: "sb-<project-ref>-auth-token",
        description:
          "The Supabase session cookie from sign-in. A large session may arrive as multiple cookie chunks.",
      },
      WorkerToken: {
        type: "http",
        scheme: "bearer",
        description: "Internal CRON_SECRET.",
      },
    },
  },
  defaultResponseSet: "read",
  responseSets: {
    read: ["400", "401", "403", "404", "500", "503"],
    write: [
      "400",
      "401",
      "403",
      "404",
      "409",
      "413",
      "415",
      "422",
      "429",
      "500",
      "503",
    ],
    auth: ["400", "401", "403", "413", "415", "429", "500", "503"],
    worker: ["401", "403", "500", "503"],
  },
  errorConfig: {
    template: {
      type: "object",
      required: ["error"],
      properties: {
        error: {
          type: "object",
          required: ["code", "message"],
          properties: {
            code: { type: "string" },
            message: { type: "string" },
            details: {
              type: "array",
              items: {
                type: "object",
                required: ["path", "message"],
                properties: {
                  path: { type: "string" },
                  message: { type: "string" },
                },
              },
            },
          },
        },
      },
    },
    codes: {
      "400": { description: "Invalid JSON, input, or parameter" },
      "401": { description: "Session or worker authentication required" },
      "403": { description: "Forbidden by access rules or origin checks" },
      "404": { description: "Resource unavailable" },
      "409": { description: "The current workflow state prevents the action" },
      "413": { description: "Body exceeds the size limit" },
      "415": { description: "Unsupported body content type" },
      "422": {
        description: "The request does not satisfy the workflow requirements",
      },
      "429": { description: "Authentication rate limit reached" },
      "500": { description: "Unexpected server error" },
      "503": {
        description: "Service unavailable or worker configuration missing",
      },
    },
  },
  schemaType: "zod",
  cache: false,
  schemaDir: "./server/schemas",
  apiDir: "./app/api",
  routerType: "app",
  includeOpenApiRoutes: true,
  outputDir: "./public",
  outputFile: "openapi.json",
  docsUrl: "api-docs",
  ui: "scalar",
  diagnostics: { enabled: true, failOn: "warning" },
  hooks: {
    documentBuilt({ document }: { document: OpenApiDocument }) {
      // The generator uses Zod's output shape, which makes defaulted inputs look required.
      const schemas = document.components?.schemas
      if (!schemas) return
      for (const [name, validator] of Object.entries(request_schemas)) {
        const schema = z.toJSONSchema(validator, { io: "input" })
        delete schema.$schema
        schemas[name] = schema
      }
    },
  },
})
