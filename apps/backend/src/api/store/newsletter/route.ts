import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { subscribeNewsletterWorkflow } from "../../../workflows/subscribe-newsletter"
import type { SubscribeNewsletterBody } from "./validators"

// Always answers `{ ok: true }` for a valid address, whether or not it was
// already subscribed, so the route cannot be used to probe who is subscribed.
export async function POST(
  req: MedusaRequest<SubscribeNewsletterBody>,
  res: MedusaResponse,
) {
  const { result } = await subscribeNewsletterWorkflow(req.scope).run({
    input: { email: req.validatedBody.email, source: "storefront" },
  })

  res.status(200).json(result)
}
