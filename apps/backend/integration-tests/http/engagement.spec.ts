import { createApiKeysWorkflow } from "@medusajs/medusa/core-flows"
import { Modules } from "@medusajs/framework/utils"
import { medusaIntegrationTestRunner } from "@medusajs/test-utils"
import { ENGAGEMENT_MODULE } from "../../src/modules/engagement"
import type EngagementModuleService from "../../src/modules/engagement/service"

jest.setTimeout(120 * 1000)

const INBOX = "shop-inbox@example.com"

medusaIntegrationTestRunner({
  testSuite: ({ api, getContainer }) => {
    let headers: Record<string, string>

    const post = (path: string, body: object) =>
      api.post(path, body, { headers }).catch((err) => err.response)

    // Subscribers run asynchronously on the local event bus.
    const waitForNotifications = async (to: string, expected: number) => {
      const notifications = getContainer().resolve(Modules.NOTIFICATION)
      for (let attempt = 0; attempt < 40; attempt++) {
        const found = await notifications.listNotifications({ to })
        if (found.length >= expected) {
          return found
        }
        await new Promise((resolve) => setTimeout(resolve, 250))
      }
      return notifications.listNotifications({ to })
    }

    beforeAll(async () => {
      process.env.CONTACT_INBOX_EMAIL = INBOX
      const { result } = await createApiKeysWorkflow(getContainer()).run({
        input: { api_keys: [{ title: "test", type: "publishable", created_by: "" }] },
      })
      headers = { "x-publishable-api-key": result[0].token }
    })

    describe("POST /store/newsletter", () => {
      it("subscribes a new address, normalises it and mails the promo code once", async () => {
        const first = await post("/store/newsletter", { email: "  Fan@Example.com " })
        expect(first.status).toBe(200)
        expect(first.data).toEqual({ ok: true })

        const second = await post("/store/newsletter", { email: "fan@example.com" })
        expect(second.status).toBe(200)
        expect(second.data).toEqual({ ok: true })

        const service: EngagementModuleService = getContainer().resolve(ENGAGEMENT_MODULE)
        const rows = await service.listNewsletterSubscribers({ email: "fan@example.com" })
        expect(rows).toHaveLength(1)

        const sent = await waitForNotifications("fan@example.com", 1)
        // Give a wrongly sent second mail the chance to show up.
        await new Promise((resolve) => setTimeout(resolve, 1000))
        const afterWait = await waitForNotifications("fan@example.com", 1)
        expect(sent).toHaveLength(1)
        expect(afterWait).toHaveLength(1)
        expect(afterWait[0]).toMatchObject({
          channel: "email",
          template: "newsletter-welcome",
          data: { promo_code: "NEP10" },
        })
      })

      it("rejects an invalid email", async () => {
        const res = await post("/store/newsletter", { email: "not-an-email" })
        expect(res.status).toBe(400)
      })

      it("rate limits repeated requests from one client", async () => {
        const statuses: number[] = []
        for (let i = 0; i < 10; i++) {
          statuses.push((await post("/store/newsletter", { email: `spam${i}@example.com` })).status)
        }
        expect(statuses).toContain(429)
      })
    })

    describe("POST /store/contact", () => {
      it("stores the message and notifies the shop inbox", async () => {
        const res = await post("/store/contact", {
          name: "Nguyen Van A",
          email: "Customer@Example.com",
          subject: "Hoi ve size",
          message: "Ao khoac size M con khong?",
        })
        expect(res.status).toBe(200)
        expect(res.data).toEqual({ ok: true })

        const service: EngagementModuleService = getContainer().resolve(ENGAGEMENT_MODULE)
        const [stored] = await service.listContactMessages({ email: "customer@example.com" })
        expect(stored).toMatchObject({ name: "Nguyen Van A", status: "new", phone: null })

        const sent = await waitForNotifications(INBOX, 1)
        expect(sent).toHaveLength(1)
        expect(sent[0]).toMatchObject({ template: "contact-message" })
      })

      it("rejects a body missing the message or with a bad email", async () => {
        expect((await post("/store/contact", { name: "A", email: "a@b.com" })).status).toBe(400)
        expect((await post("/store/contact", { name: "A", email: "nope", message: "hi" })).status).toBe(400)
      })

      it("rejects line breaks in name and subject", async () => {
        const base = { email: "a@b.com", message: "hi" }
        expect((await post("/store/contact", { ...base, name: "A\r\nBcc: x@y.com" })).status).toBe(400)
        expect((await post("/store/contact", { ...base, name: "A", subject: "x\ny" })).status).toBe(400)
      })
    })
  },
})
