import { model } from "@medusajs/framework/utils"

const NewsletterSubscriber = model.define("newsletter_subscriber", {
  id: model.id({ prefix: "nlsub" }).primaryKey(),
  // Stored lowercase; the unique index makes duplicate sign-ups idempotent.
  email: model.text().unique(),
  source: model.text().nullable(),
  unsubscribed_at: model.dateTime().nullable(),
})

export default NewsletterSubscriber
