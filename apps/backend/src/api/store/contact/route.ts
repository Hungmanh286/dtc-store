import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { submitContactMessageWorkflow } from "../../../workflows/submit-contact-message"
import type { SubmitContactBody } from "./validators"

export async function POST(
  req: MedusaRequest<SubmitContactBody>,
  res: MedusaResponse,
) {
  const { result } = await submitContactMessageWorkflow(req.scope).run({
    input: req.validatedBody,
  })

  res.status(200).json(result)
}
