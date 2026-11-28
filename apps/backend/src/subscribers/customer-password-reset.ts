import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import {
  AuthWorkflowEvents,
  ContainerRegistrationKeys,
  Modules,
} from "@medusajs/framework/utils"

const DEFAULT_STOREFRONT_URL = "http://localhost:5173"

type PasswordResetEvent = {
  // The identity's email for the emailpass provider.
  entity_id: string
  actor_type: string
  token: string
}

// Only customers are handled: the link points at the storefront reset page.
// Admin users keep Medusa's default behaviour (no mail is sent for them yet).
export default async function customerPasswordResetHandler({
  event: { data },
  container,
}: SubscriberArgs<PasswordResetEvent>) {
  if (data.actor_type !== "customer") {
    return
  }

  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const storefrontUrl = (process.env.STOREFRONT_URL || DEFAULT_STOREFRONT_URL).replace(/\/+$/, "")
  const resetUrl = `${storefrontUrl}/dat-lai-mat-khau?token=${encodeURIComponent(data.token)}`

  try {
    await container.resolve(Modules.NOTIFICATION).createNotifications({
      to: data.entity_id,
      channel: "email",
      template: "customer-password-reset",
      data: { reset_url: resetUrl },
    })
  } catch (error) {
    // Do not echo the token or the address: both are sensitive.
    logger.error(`Could not send a customer password reset mail: ${(error as Error).message}`)
  }
}

export const config: SubscriberConfig = {
  event: AuthWorkflowEvents.PASSWORD_RESET,
}
