import { MedusaService } from "@medusajs/framework/utils"
import ContactMessage from "./models/contact-message"
import NewsletterSubscriber from "./models/newsletter-subscriber"

class EngagementModuleService extends MedusaService({
  NewsletterSubscriber,
  ContactMessage,
}) {}

export default EngagementModuleService
