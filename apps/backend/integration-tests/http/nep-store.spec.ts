import {
  createApiKeysWorkflow,
  createUserAccountWorkflow,
  linkSalesChannelsToApiKeyWorkflow,
} from "@medusajs/medusa/core-flows"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { medusaIntegrationTestRunner } from "@medusajs/test-utils"
import seedNepStore from "../../src/scripts/seed-nep-store"

jest.setTimeout(240 * 1000)

const HCM = "TP. Hồ Chí Minh"
const HANOI = "Hà Nội"

const address = (province: string) => ({
  first_name: "An",
  last_name: "Nguyen",
  phone: "0901234567",
  address_1: "25 Tran Quang Dieu",
  address_2: "Phuong 14, Quan 3",
  city: province,
  province,
  country_code: "vn",
})

medusaIntegrationTestRunner({
  testSuite: ({ api, getContainer }) => {
    let headers: Record<string, string>
    let regionId: string
    let products: any[]

    const call = (method: "get" | "post", path: string, body?: object, extra: Record<string, string> = {}) =>
      api
        .request({ method, url: path, data: body, headers: { ...headers, ...extra } })
        .catch((err) => err.response)

    const variantOf = (handle: string, color?: string, size?: string) => {
      const product = products.find((p) => p.handle === handle)
      return product.variants.find(
        (v: any) =>
          (!color || v.options.some((o: any) => o.value === color)) &&
          (!size || v.options.some((o: any) => o.value === size)),
      )
    }

    const newCart = async (province: string, lines: { variant: any; quantity: number }[]) => {
      const created = await call("post", "/store/carts", {
        region_id: regionId,
        email: "buyer@example.com",
        shipping_address: address(province),
        billing_address: address(province),
      })
      expect(created.status).toBe(200)
      const cartId = created.data.cart.id as string
      for (const line of lines) {
        const res = await call("post", `/store/carts/${cartId}/line-items`, {
          variant_id: line.variant.id,
          quantity: line.quantity,
        })
        expect(res.status).toBe(200)
      }
      return cartId
    }

    const shippingOptions = async (cartId: string) =>
      (await call("get", `/store/shipping-options?cart_id=${cartId}`)).data.shipping_options as any[]

    beforeAll(async () => {
      const container = getContainer()
      await seedNepStore({ container, args: [] })

      const query = container.resolve(ContainerRegistrationKeys.QUERY)
      const {
        data: [store],
      } = await query.graph({ entity: "store", fields: ["default_sales_channel_id"] })

      const { result } = await createApiKeysWorkflow(container).run({
        input: { api_keys: [{ title: "test", type: "publishable", created_by: "" }] },
      })
      await linkSalesChannelsToApiKeyWorkflow(container).run({
        input: { id: result[0].id, add: [store.default_sales_channel_id!] },
      })
      headers = { "x-publishable-api-key": result[0].token }

      const regions = (await call("get", "/store/regions")).data.regions as any[]
      regionId = regions.find((r) => r.currency_code === "vnd").id

      const list = await call(
        "get",
        `/store/products?region_id=${regionId}&limit=100&fields=*variants.calculated_price,+variants.inventory_quantity,*variants.options,*options,*categories,*collection,*tags,+metadata`,
      )
      products = list.data.products
    })

    it("is idempotent: a second run creates nothing new", async () => {
      const container = getContainer()
      const query = container.resolve(ContainerRegistrationKeys.QUERY)
      const counts = async () => ({
        products: (await query.graph({ entity: "product", fields: ["id"], filters: { handle: products.map((p) => p.handle) } })).data.length,
        options: (await query.graph({ entity: "shipping_option", fields: ["id"], filters: { name: ["Giao tiêu chuẩn", "Giao nhanh trong ngày"] } })).data.length,
        promotions: (await query.graph({ entity: "promotion", fields: ["id"], filters: { code: ["NEP10", "CHAO50"] } })).data.length,
        regions: (await query.graph({ entity: "region", fields: ["id"], filters: { name: "Việt Nam" } })).data.length,
      })

      const before = await counts()
      await seedNepStore({ container, args: [] })
      expect(await counts()).toEqual(before)
      expect(before).toEqual({ products: 8, options: 2, promotions: 2, regions: 1 })
    })

    it("exposes the vnd region for Vietnam", async () => {
      const regions = (await call("get", "/store/regions")).data.regions as any[]
      const vn = regions.find((r) => r.currency_code === "vnd")
      expect(vn.countries.map((c: any) => c.iso_2)).toEqual(["vn"])
    })

    it("lists the NEP products the way the storefront mapper reads them", async () => {
      expect(products.map((p) => p.handle).sort()).toEqual(
        expect.arrayContaining([
          "tee-cho-dem", "hoodie-via-he", "bomber-ca-dem", "non-snapback-nep",
          "cargo-hem", "ao-gio-het-ca", "tui-deo-cheo-dem-khuya", "tee-tang-hai",
        ]),
      )

      const tee = products.find((p) => p.handle === "tee-cho-dem")
      expect(tee.options.map((o: any) => o.title).sort()).toEqual(["Color", "Size"])
      expect(tee.categories[0].handle).toBe("ao-thun")
      expect(tee.collection.handle).toBe("dem-sai-gon")
      expect(tee.tags.map((t: any) => t.value)).toContain("new-arrival")
      expect(tee.metadata.color_hexes["Đen nhám"]).toBe("#111111")
      expect(tee.variants[0].calculated_price.calculated_amount).toBe(395000)

      const cap = products.find((p) => p.handle === "non-snapback-nep")
      expect(cap.options.map((o: any) => o.title)).toEqual(["Color"])
    })

    it("tracks stock: a zero-stock variant reads as out of stock", async () => {
      const soldOut = variantOf("bomber-ca-dem", undefined, "L")
      const available = variantOf("bomber-ca-dem", undefined, "M")
      expect(soldOut.inventory_quantity).toBe(0)
      expect(available.inventory_quantity).toBeGreaterThan(0)
    })

    describe("shipping", () => {
      const tee = () => variantOf("tee-cho-dem", "Đen nhám", "M")

      it("offers standard and same-day delivery in Ho Chi Minh City", async () => {
        const options = await shippingOptions(await newCart(HCM, [{ variant: tee(), quantity: 1 }]))
        const byName = Object.fromEntries(options.map((o) => [o.name, o]))
        expect(Object.keys(byName).sort()).toEqual(["Giao nhanh trong ngày", "Giao tiêu chuẩn"])
        expect(byName["Giao tiêu chuẩn"].amount).toBe(30000)
        expect(byName["Giao nhanh trong ngày"].amount).toBe(55000)
        expect(byName["Giao tiêu chuẩn"].type.description).toBe("2 – 5 ngày làm việc")
      })

      it("offers only standard delivery elsewhere in Vietnam", async () => {
        const options = await shippingOptions(await newCart(HANOI, [{ variant: tee(), quantity: 1 }]))
        expect(options.map((o) => o.name)).toEqual(["Giao tiêu chuẩn"])
      })

      it("makes standard delivery free from 999.000 VND of items", async () => {
        const below = await shippingOptions(await newCart(HANOI, [{ variant: tee(), quantity: 2 }])) // 790.000
        const above = await shippingOptions(await newCart(HANOI, [{ variant: tee(), quantity: 3 }])) // 1.185.000
        expect(below[0].amount).toBe(30000)
        expect(above[0].amount).toBe(0)
      })
    })

    describe("promotions", () => {
      const tee = () => variantOf("tee-cho-dem", "Đen nhám", "M")

      it("applies NEP10 as 10% off items", async () => {
        const cartId = await newCart(HANOI, [{ variant: tee(), quantity: 2 }]) // 790.000
        const res = await call("post", `/store/carts/${cartId}/promotions`, { promo_codes: ["NEP10"] })
        expect(res.status).toBe(200)
        expect(res.data.cart.discount_total).toBe(79000)
      })

      it("applies CHAO50 as 50.000 VND off", async () => {
        const cartId = await newCart(HANOI, [{ variant: tee(), quantity: 2 }])
        const res = await call("post", `/store/carts/${cartId}/promotions`, { promo_codes: ["CHAO50"] })
        expect(res.status).toBe(200)
        expect(res.data.cart.discount_total).toBe(50000)
      })

      it("does not apply an unknown code", async () => {
        const cartId = await newCart(HANOI, [{ variant: tee(), quantity: 1 }])
        const res = await call("post", `/store/carts/${cartId}/promotions`, { promo_codes: ["NOPE99"] })
        expect(res.status).toBe(400)
      })
    })

    it("places a cash-on-delivery order end to end", async () => {
      const cartId = await newCart(HCM, [{ variant: variantOf("cargo-hem", "Đen nhám", "L"), quantity: 1 }])
      const express = (await shippingOptions(cartId)).find((o) => o.name === "Giao nhanh trong ngày")

      expect((await call("post", `/store/carts/${cartId}/shipping-methods`, { option_id: express.id })).status).toBe(200)
      const collection = await call("post", "/store/payment-collections", { cart_id: cartId })
      expect(collection.status).toBe(200)
      const session = await call(
        "post",
        `/store/payment-collections/${collection.data.payment_collection.id}/payment-sessions`,
        { provider_id: "pp_system_default" },
      )
      expect(session.status).toBe(200)

      const done = await call("post", `/store/carts/${cartId}/complete`)
      expect(done.status).toBe(200)
      expect(done.data.type).toBe("order")
      expect(done.data.order.total).toBe(890000 + 55000)
    })

    describe("payment confirmation in the Admin", () => {
      let adminHeaders: Record<string, string>

      const placeCodOrder = async (metadata: object) => {
        const cartId = await newCart(HCM, [{ variant: variantOf("tee-tang-hai", "Xanh nhớt", "M"), quantity: 1 }])
        await call("post", `/store/carts/${cartId}`, { metadata })
        const standard = (await shippingOptions(cartId)).find((o) => o.name === "Giao tiêu chuẩn")
        await call("post", `/store/carts/${cartId}/shipping-methods`, { option_id: standard.id })
        const collection = await call("post", "/store/payment-collections", { cart_id: cartId })
        await call("post", `/store/payment-collections/${collection.data.payment_collection.id}/payment-sessions`, {
          provider_id: "pp_system_default",
        })
        const done = await call("post", `/store/carts/${cartId}/complete`)
        expect(done.data.type).toBe("order")
        return done.data.order.id as string
      }

      const adminOrder = async (orderId: string) =>
        (
          await api.get(
            `/admin/orders/${orderId}?fields=+payment_status,*payment_collections.payments`,
            { headers: adminHeaders },
          )
        ).data.order

      beforeAll(async () => {
        const email = "admin@example.com"
        const password = "admin-password"
        const registered = await api.post("/auth/user/emailpass/register", { email, password })
        const payload = JSON.parse(Buffer.from(registered.data.token.split(".")[1], "base64url").toString())
        await createUserAccountWorkflow(getContainer()).run({
          input: { authIdentityId: payload.auth_identity_id, userData: { email } },
        })
        const login = await api.post("/auth/user/emailpass", { email, password })
        adminHeaders = { authorization: `Bearer ${login.data.token}` }
      })

      it("keeps the chosen payment method on the order", async () => {
        const orderId = await placeCodOrder({ payment_method: "bank" })
        expect((await adminOrder(orderId)).metadata.payment_method).toBe("bank")
      })

      it("leaves a cash-on-delivery or bank transfer order unpaid until the merchant confirms", async () => {
        const order = await adminOrder(await placeCodOrder({ payment_method: "cod" }))
        expect(order.payment_status).not.toBe("captured")
        expect(order.payment_collections[0].payments).toHaveLength(1)
      })

      it("marks the order paid when the merchant captures the payment", async () => {
        const orderId = await placeCodOrder({ payment_method: "bank" })
        const paymentId = (await adminOrder(orderId)).payment_collections[0].payments[0].id

        const captured = await api
          .post(`/admin/payments/${paymentId}/capture`, {}, { headers: adminHeaders })
          .catch((err) => err.response)
        expect(captured.status).toBe(200)
        expect((await adminOrder(orderId)).payment_status).toBe("captured")
      })

      it("refunds a captured payment, partly then fully", async () => {
        const orderId = await placeCodOrder({ payment_method: "cod" })
        const order = await adminOrder(orderId)
        const paymentId = order.payment_collections[0].payments[0].id
        await api.post(`/admin/payments/${paymentId}/capture`, {}, { headers: adminHeaders })

        const refund = await api
          .post(`/admin/payments/${paymentId}/refund`, { amount: 100000 }, { headers: adminHeaders })
          .catch((err) => err.response)
        expect(refund.status).toBe(200)
        expect((await adminOrder(orderId)).payment_status).toBe("partially_refunded")

        // 365.000 item + 30.000 standard shipping = 395.000 captured; 100.000 already refunded.
        const rest = await api
          .post(`/admin/payments/${paymentId}/refund`, { amount: order.total - 100000 }, { headers: adminHeaders })
          .catch((err) => err.response)
        expect(rest.status).toBe(200)
        expect((await adminOrder(orderId)).payment_status).toBe("refunded")
      })
    })

    it("mails a storefront reset link to a customer who forgot the password", async () => {
      const email = "forgot@example.com"
      const registered = await call("post", "/auth/customer/emailpass/register", { email, password: "old-password" })
      await call("post", "/store/customers", { email }, { authorization: `Bearer ${registered.data.token}` })

      const reset = await call("post", "/auth/customer/emailpass/reset-password", { identifier: email })
      expect(reset.status).toBe(201)

      const notifications = getContainer().resolve(Modules.NOTIFICATION)
      let found: any[] = []
      for (let attempt = 0; attempt < 40 && !found.length; attempt++) {
        found = await notifications.listNotifications({ to: email, template: "customer-password-reset" })
        if (!found.length) {
          await new Promise((resolve) => setTimeout(resolve, 250))
        }
      }
      expect(found).toHaveLength(1)

      const resetUrl: string = found[0].data.reset_url
      expect(resetUrl.startsWith("http://localhost:5173/dat-lai-mat-khau?token=")).toBe(true)

      const token = decodeURIComponent(resetUrl.split("token=")[1])
      const update = await call(
        "post",
        "/auth/customer/emailpass/update",
        { email, password: "brand-new-password" },
        { authorization: `Bearer ${token}` },
      )
      expect(update.status).toBe(200)

      const login = await call("post", "/auth/customer/emailpass", { email, password: "brand-new-password" })
      expect(login.status).toBe(200)
    })
  },
})
