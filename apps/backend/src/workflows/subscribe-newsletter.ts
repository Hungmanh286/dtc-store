import { emitEventStep } from "@medusajs/medusa/core-flows"
import {
  createStep,
  createWorkflow,
  StepResponse,
  transform,
  when,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk"
import { ENGAGEMENT_MODULE } from "../modules/engagement"
import { NEWSLETTER_SUBSCRIBED_EVENT } from "../modules/engagement/events"
import type EngagementModuleService from "../modules/engagement/service"

export type SubscribeNewsletterInput = {
  email: string
  source?: string
}

type SubscriberResult = {
  id: string
  email: string
  // False when the address was already subscribed, so the welcome mail is not re-sent.
  is_new: boolean
}

type Compensation =
  | { kind: "none" }
  | { kind: "created"; id: string }
  | { kind: "resubscribed"; id: string; unsubscribed_at: string }

const upsertSubscriberStep = createStep(
  "upsert-subscriber",
  async (input: SubscribeNewsletterInput, { container }) => {
    const service: EngagementModuleService = container.resolve(ENGAGEMENT_MODULE)
    const email = input.email.trim().toLowerCase()

    const [existing] = await service.listNewsletterSubscribers({ email })

    if (existing?.unsubscribed_at) {
      await service.updateNewsletterSubscribers({ id: existing.id, unsubscribed_at: null })
      const compensation: Compensation = {
        kind: "resubscribed",
        id: existing.id,
        unsubscribed_at: new Date(existing.unsubscribed_at).toISOString(),
      }
      return new StepResponse<SubscriberResult, Compensation>(
        { id: existing.id, email, is_new: true },
        compensation,
      )
    }

    if (existing) {
      return new StepResponse<SubscriberResult, Compensation>(
        { id: existing.id, email, is_new: false },
        { kind: "none" },
      )
    }

    try {
      const created = await service.createNewsletterSubscribers({
        email,
        source: input.source ?? null,
      })
      return new StepResponse<SubscriberResult, Compensation>(
        { id: created.id, email, is_new: true },
        { kind: "created", id: created.id },
      )
    } catch (error) {
      // Two sign-ups racing for the same address: the unique index rejects the
      // loser, which is then just an already-subscribed address.
      const [raced] = await service.listNewsletterSubscribers({ email })
      if (!raced) {
        throw error
      }
      return new StepResponse<SubscriberResult, Compensation>(
        { id: raced.id, email, is_new: false },
        { kind: "none" },
      )
    }
  },
  async (compensation: Compensation | undefined, { container }) => {
    if (!compensation || compensation.kind === "none") {
      return
    }

    const service: EngagementModuleService = container.resolve(ENGAGEMENT_MODULE)

    if (compensation.kind === "created") {
      await service.deleteNewsletterSubscribers(compensation.id)
      return
    }

    await service.updateNewsletterSubscribers({
      id: compensation.id,
      unsubscribed_at: new Date(compensation.unsubscribed_at),
    })
  },
)

export const subscribeNewsletterWorkflow = createWorkflow(
  "subscribe-newsletter",
  (input: SubscribeNewsletterInput) => {
    const subscriber = upsertSubscriberStep(input)

    const event = transform({ subscriber }, ({ subscriber }) => ({
      eventName: NEWSLETTER_SUBSCRIBED_EVENT,
      data: { id: subscriber.id, email: subscriber.email },
    }))

    when({ subscriber }, ({ subscriber }) => subscriber.is_new).then(() => {
      emitEventStep(event)
    })

    return new WorkflowResponse({ ok: true })
  },
)
