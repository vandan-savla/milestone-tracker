import { error_response, response_headers } from "@/server/api/response"
import { uuid } from "@/server/schemas/requests"
import { get_agreement } from "@/server/services/agreements/agreements"
import { signed_pdf_url } from "@/server/services/agreements/documents"
import { project_context } from "@/server/services/projects/project_access"

/**
 * Download a signed agreement
 * @tag Agreements
 * @openapi
 * @description Returns a short-lived signed download URL after the PDF worker finishes.
 * @security SessionCookie
 * @path agreement_parameters
 * @responseSet read
 * @response 200:document_response
 */
export async function GET(
  _request: Request,
  context: RouteContext<"/api/projects/[project_id]/agreements/[agreement_id]/document">
) {
  try {
    const params = await context.params
    const agreementId = uuid.parse(params.agreement_id)
    const { client, project } = await project_context(params.project_id, "read")
    const agreement = await get_agreement(client, project.id, agreementId)
    return Response.json(
      {
        data: await signed_pdf_url(
          project.id,
          agreementId,
          agreement.pdf_metadata
        ),
      },
      { headers: response_headers }
    )
  } catch (error) {
    return error_response(error)
  }
}
