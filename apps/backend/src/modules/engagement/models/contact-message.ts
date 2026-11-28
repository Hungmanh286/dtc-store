import { model } from "@medusajs/framework/utils"

const ContactMessage = model.define("contact_message", {
  id: model.id({ prefix: "ctmsg" }).primaryKey(),
  name: model.text(),
  email: model.text(),
  phone: model.text().nullable(),
  subject: model.text().nullable(),
  message: model.text(),
  status: model.enum(["new", "handled"]).default("new"),
})

export default ContactMessage
