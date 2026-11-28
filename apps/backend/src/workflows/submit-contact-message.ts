import { emitEventStep } from "@medusajs/medusa/core-flows"
import {
  createStep,
  createWorkflow,
  StepResponse,
  transform,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk"
import { ENGAGEMENT_MODULE } from "../modules/engagement"
import { CONTACT_RECEIVED_EVENT } from "../modules/engagement/events"
import type EngagementModuleService from "../modules/engagement/service"

export type SubmitContactMessageInput = {
  name: string
  email: string
  phone?: string
  subject?: string
  message: string
}

const createContactMessageStep = createStep(
  "create-contact-message",
  async (input: SubmitContactMessageInput, { container }) => {
    const service: EngagementModuleService = container.resolve(ENGAGEMENT_MODULE)
    const created = await service.createContactMessages({
      name: input.name,
      email: input.email.trim().toLowerCase(),
      phone: input.phone ?? null,
      subject: input.subject ?? null,
      message: input.message,
    })

    return new StepResponse({ id: created.id }, created.id)
  },
  async (id: string | undefined, { container }) => {
    if (!id) {
      return
    }

    const service: EngagementModuleService = container.resolve(ENGAGEMENT_MODULE)
    await service.deleteContactMessages(id)
  },
)

export const submitContactMessageWorkflow = createWorkflow(
  "submit-contact-message",
  (input: SubmitContactMessageInput) => {
    const created = createContactMessageStep(input)

    const event = transform({ created }, ({ created }) => ({
      eventName: CONTACT_RECEIVED_EVENT,
      data: { id: created.id },
    }))
    emitEventStep(event)

    return new WorkflowResponse({ ok: true })
  },
)
