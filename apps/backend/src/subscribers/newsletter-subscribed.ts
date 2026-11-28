import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { NEWSLETTER_SUBSCRIBED_EVENT } from "../modules/engagement/events"

// The storefront promises 10% off the first order to new subscribers. The
// promotion itself is created in the Admin; this is only the code mailed out.
const DEFAULT_PROMO_CODE = "NEP10"

export default async function newsletterSubscribedHandler({
  event: { data },
  container,
}: SubscriberArgs<{ id: string; email: string }>) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const notificationService = container.resolve(Modules.NOTIFICATION)

  try {
    await notificationService.createNotifications({
      to: data.email,
      channel: "email",
      template: "newsletter-welcome",
      data: { promo_code: process.env.NEWSLETTER_PROMO_CODE || DEFAULT_PROMO_CODE },
    })
  } catch (error) {
    // A mail failure must not undo the subscription.
    logger.error(
      `Could not send the newsletter welcome mail for subscriber ${data.id}: ${(error as Error).message}`,
    )
  }
}

export const config: SubscriberConfig = {
  event: NEWSLETTER_SUBSCRIBED_EVENT,
}
