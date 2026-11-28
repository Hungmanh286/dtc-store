import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { ENGAGEMENT_MODULE } from "../modules/engagement"
import { CONTACT_RECEIVED_EVENT } from "../modules/engagement/events"
import type EngagementModuleService from "../modules/engagement/service"

export default async function contactReceivedHandler({
  event: { data },
  container,
}: SubscriberArgs<{ id: string }>) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const inbox = process.env.CONTACT_INBOX_EMAIL

  if (!inbox) {
    logger.warn(
      `CONTACT_INBOX_EMAIL is not set: contact message ${data.id} is stored but nobody was notified.`,
    )
    return
  }

  try {
    const service: EngagementModuleService = container.resolve(ENGAGEMENT_MODULE)
    const message = await service.retrieveContactMessage(data.id)

    await container.resolve(Modules.NOTIFICATION).createNotifications({
      to: inbox,
      channel: "email",
      template: "contact-message",
      data: {
        id: message.id,
        name: message.name,
        email: message.email,
        phone: message.phone,
        subject: message.subject,
        message: message.message,
      },
    })
  } catch (error) {
    logger.error(
      `Could not notify the shop about contact message ${data.id}: ${(error as Error).message}`,
    )
  }
}

export const config: SubscriberConfig = {
  event: CONTACT_RECEIVED_EVENT,
}
