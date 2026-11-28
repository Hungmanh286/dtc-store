import { createApiKeysWorkflow } from "@medusajs/medusa/core-flows"
import { medusaIntegrationTestRunner } from "@medusajs/test-utils"

jest.setTimeout(120 * 1000)

medusaIntegrationTestRunner({
  testSuite: ({ api, getContainer }) => {
    describe("POST /store/customers/me/password", () => {
      const email = "change-password@example.com"
      const oldPassword = "old-password"
      const newPassword = "new-password"
      let storeHeaders: Record<string, string>
      let customerToken: string

      const login = async (password: string) => {
        const res = await api.post("/auth/customer/emailpass", { email, password }, { headers: storeHeaders })
        return res.data.token as string
      }

      beforeAll(async () => {
        const { result } = await createApiKeysWorkflow(getContainer()).run({
          input: { api_keys: [{ title: "test", type: "publishable", created_by: "" }] },
        })
        storeHeaders = { "x-publishable-api-key": result[0].token }

        const registered = await api.post(
          "/auth/customer/emailpass/register",
          { email, password: oldPassword },
          { headers: storeHeaders },
        )
        await api.post(
          "/store/customers",
          { email },
          { headers: { ...storeHeaders, authorization: `Bearer ${registered.data.token}` } },
        )
        customerToken = await login(oldPassword)
      })

      const change = (body: object, token: string | null = customerToken) =>
        api
          .post("/store/customers/me/password", body, {
            headers: token ? { ...storeHeaders, authorization: `Bearer ${token}` } : storeHeaders,
          })
          .catch((err) => err.response)

      it("rejects an unauthenticated request", async () => {
        const res = await change({ current_password: oldPassword, new_password: newPassword }, null)
        expect(res.status).toBe(401)
      })

      it("rejects a body that fails validation", async () => {
        const res = await change({ current_password: oldPassword, new_password: "123" })
        expect(res.status).toBe(400)
      })

      it("rejects a wrong current password and keeps the old one working", async () => {
        const res = await change({ current_password: "wrong-password", new_password: newPassword })
        expect(res.status).toBe(401)
        await expect(login(oldPassword)).resolves.toEqual(expect.any(String))
      })

      it("changes the password when the current one is correct", async () => {
        const res = await change({ current_password: oldPassword, new_password: newPassword })
        expect(res.status).toBe(200)
        expect(res.data).toEqual({ success: true })

        await expect(login(newPassword)).resolves.toEqual(expect.any(String))
        const oldLogin = await api
          .post("/auth/customer/emailpass", { email, password: oldPassword }, { headers: storeHeaders })
          .catch((err) => err.response)
        expect(oldLogin.status).toBe(401)
      })

      it("rate limits password guessing per account", async () => {
        const statuses: number[] = []
        for (let i = 0; i < 8; i++) {
          statuses.push((await change({ current_password: "guess", new_password: "another-pass" })).status)
        }
        expect(statuses).toContain(429)
      })
    })
  },
})
