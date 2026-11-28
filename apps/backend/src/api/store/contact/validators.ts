import { z } from "@medusajs/framework/zod"

// name and subject may end up in mail headers or subjects: no line breaks allowed.
const singleLine = z.string().trim().min(1).regex(/^[^\r\n]+$/)

export const SubmitContactSchema = z.object({
  name: singleLine.max(100),
  email: z.string().trim().max(254).pipe(z.email()),
  phone: z.string().trim().min(1).max(30).optional(),
  subject: singleLine.max(150).optional(),
  message: z.string().trim().min(1).max(2000),
})

export type SubmitContactBody = z.infer<typeof SubmitContactSchema>
