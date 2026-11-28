import { z } from "@medusajs/framework/zod"

export const SubscribeNewsletterSchema = z.object({
  email: z.string().trim().max(254).pipe(z.email()),
})

export type SubscribeNewsletterBody = z.infer<typeof SubscribeNewsletterSchema>
