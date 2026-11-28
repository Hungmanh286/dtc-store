import { z } from "@medusajs/framework/zod"

// Minimum length matches the storefront form (6 characters).
export const ChangePasswordSchema = z.object({
  current_password: z.string().min(1),
  new_password: z.string().min(6),
})

export type ChangePasswordBody = z.infer<typeof ChangePasswordSchema>
