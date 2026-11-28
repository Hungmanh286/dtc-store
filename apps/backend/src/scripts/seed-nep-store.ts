/**
 * Seeds what the NEP storefront needs on top of the starter data: a VND region
 * (Vietnam), Vietnamese shipping options, the five product categories, the
 * three collections, eight products and the NEP10 / CHAO50 promotions.
 *
 *   npx medusa exec ./src/scripts/seed-nep-store.ts
 *
 * Idempotent: every step looks the record up (by name, handle, code or SKU)
 * and skips it when it exists, so re-running is safe.
 *
 * Product copy, prices and stock are PLACEHOLDERS so the storefront has data
 * to render. Edit them in the Admin. Products have no images: the storefront
 * falls back to its placeholder until real images are uploaded.
 */
import type {
  CreatePromotionDTO,
  ExecArgs,
  FulfillmentWorkflow,
} from "@medusajs/framework/types"
import {
  ContainerRegistrationKeys,
  MedusaError,
  Modules,
  ProductStatus,
} from "@medusajs/framework/utils"
import {
  createCollectionsWorkflow,
  createInventoryLevelsWorkflow,
  createProductCategoriesWorkflow,
  createProductTagsWorkflow,
  createProductsWorkflow,
  createPromotionsWorkflow,
  createRegionsWorkflow,
  createShippingOptionsWorkflow,
  createShippingProfilesWorkflow,
  createStockLocationsWorkflow,
  createTaxRegionsWorkflow,
  linkSalesChannelsToStockLocationWorkflow,
  updateStoresWorkflow,
} from "@medusajs/medusa/core-flows"
import { DEFAULT_REGION_STORE_POLICIES } from "../lib/region-store-policies"

const CURRENCY = "vnd"
const REGION_NAME = "Việt Nam"
const STOCK_LOCATION_NAME = "Kho NẾP Sài Gòn"
const FULFILLMENT_SET_NAME = "Kho NẾP Sài Gòn delivery"
const HCM = "TP. Hồ Chí Minh"
const FREE_SHIPPING_FROM = 999000
const DEFAULT_STOCK = 30
const INGEST_CHUNK_SIZE = 25

const CATEGORIES = [
  { name: "Áo thun", handle: "ao-thun" },
  { name: "Hoodie & nỉ", handle: "hoodie" },
  { name: "Áo khoác", handle: "ao-khoac" },
  { name: "Quần", handle: "quan" },
  { name: "Phụ kiện", handle: "phu-kien" },
]

const COLLECTIONS = [
  { title: "Đêm Sài Gòn", handle: "dem-sai-gon" },
  { title: "Hẻm · Xóm · Ngõ", handle: "hem-xom-ngo" },
  { title: "Hè Vỉa Hè", handle: "he-via-he" },
]

const SIZES = ["S", "M", "L", "XL"]

type ProductSeed = {
  handle: string
  title: string
  subtitle: string
  description: string
  material: string
  category: string
  collection: string
  price: number
  isNew: boolean
  colors: Record<string, string>
  // Omitted for one-size products (the storefront shows "Một cỡ").
  sizes?: string[]
  // SKU suffix -> stock, for variants that must not use DEFAULT_STOCK.
  stock?: Record<string, number>
  metadata: {
    tag: string
    gender: string
    popularity: number
    rating: number
    reviewCount: number
    short_description: string
    fit: string
    highlights: string[]
    care: string[]
  }
}

const BLACK = { "Đen nhám": "#111111" }

const PRODUCTS: ProductSeed[] = [
  {
    handle: "tee-cho-dem",
    title: "Tee Chợ Đêm",
    subtitle: "Cotton 280gsm, phom boxy",
    description: "Áo thun cotton dày, in lụa bền màu, lên form boxy.",
    material: "Cotton 280gsm",
    category: "ao-thun",
    collection: "dem-sai-gon",
    price: 395000,
    isNew: true,
    colors: { ...BLACK, "Trắng ngà": "#ecebe4" },
    sizes: SIZES,
    metadata: {
      tag: "HOT",
      gender: "unisex",
      popularity: 95,
      rating: 4.8,
      reviewCount: 124,
      short_description: "Tee graphic chợ đêm, cotton dày giặt máy không bai.",
      fit: "Boxy, vừa người đến rộng nhẹ",
      highlights: ["Cotton 280gsm", "In lụa bền màu", "Phom boxy"],
      care: ["Giặt máy nước lạnh", "Lộn trái khi giặt", "Không dùng chất tẩy"],
    },
  },
  {
    handle: "hoodie-via-he",
    title: "Hoodie Vỉa Hè",
    subtitle: "Nỉ bông 380gsm, oversize",
    description: "Hoodie nỉ bông dày, oversize, đứng form.",
    material: "Nỉ bông 380gsm",
    category: "hoodie",
    collection: "he-via-he",
    price: 795000,
    isNew: false,
    colors: { ...BLACK, "Xám tro": "#8a8a84" },
    sizes: SIZES,
    metadata: {
      tag: "",
      gender: "unisex",
      popularity: 80,
      rating: 4.7,
      reviewCount: 86,
      short_description: "Hoodie nỉ dày, ấm mà không nặng nề.",
      fit: "Oversize",
      highlights: ["Nỉ bông 380gsm", "Mũ hai lớp", "Túi kangaroo"],
      care: ["Giặt tay hoặc giặt máy nhẹ", "Phơi trong bóng râm"],
    },
  },
  {
    handle: "bomber-ca-dem",
    title: "Bomber Ca Đêm",
    subtitle: "Bomber bóng nhẹ, lót êm",
    description: "Áo bomber cản gió, chi tiết phản quang, lớp lót êm.",
    material: "Polyester dù bóng, lót tricot",
    category: "ao-khoac",
    collection: "dem-sai-gon",
    price: 1290000,
    isNew: true,
    colors: BLACK,
    sizes: SIZES,
    stock: { "L": 0 },
    metadata: {
      tag: "NEW",
      gender: "unisex",
      popularity: 90,
      rating: 4.9,
      reviewCount: 57,
      short_description: "Bomber phản quang, ra phố đêm là sáng.",
      fit: "Boxy",
      highlights: ["Cản gió", "Chi tiết phản quang", "Lót êm"],
      care: ["Giặt tay nước lạnh", "Không vắt mạnh"],
    },
  },
  {
    handle: "non-snapback-nep",
    title: "Nón Snapback NẾP",
    subtitle: "Thêu nổi logo, khoá snap",
    description: "Nón snapback thêu nổi logo NẾP.",
    material: "Cotton twill",
    category: "phu-kien",
    collection: "dem-sai-gon",
    price: 295000,
    isNew: false,
    colors: { ...BLACK, "Be": "#d9d3c1" },
    metadata: {
      tag: "",
      gender: "unisex",
      popularity: 60,
      rating: 4.6,
      reviewCount: 33,
      short_description: "Snapback thêu nổi, vành cong nhẹ.",
      fit: "Free size, chỉnh bằng khoá snap",
      highlights: ["Thêu nổi", "Khoá snap"],
      care: ["Lau bằng khăn ẩm"],
    },
  },
  {
    handle: "cargo-hem",
    title: "Quần cargo Hẻm",
    subtitle: "Ống đứng, túi hộp",
    description: "Quần cargo ống đứng, túi sâu, đi xe máy cả ngày vẫn thoải mái.",
    material: "Kaki dày 320gsm",
    category: "quan",
    collection: "hem-xom-ngo",
    price: 890000,
    isNew: true,
    colors: { ...BLACK, "Xanh rêu": "#4b5a3c" },
    sizes: SIZES,
    metadata: {
      tag: "NEW",
      gender: "unisex",
      popularity: 85,
      rating: 4.8,
      reviewCount: 71,
      short_description: "Cargo ống đứng, túi sâu, đứng form.",
      fit: "Ống đứng, lưng thun dây rút",
      highlights: ["Kaki 320gsm", "Túi hộp", "Gấu có khoá rút"],
      care: ["Giặt máy nước lạnh", "Ủi mặt trái"],
    },
  },
  {
    handle: "ao-gio-het-ca",
    title: "Áo gió Hết Ca",
    subtitle: "Cản gió, gấp gọn",
    description: "Áo gió nhẹ cản gió, gấp gọn vào túi trong.",
    material: "Nylon ripstop",
    category: "ao-khoac",
    collection: "hem-xom-ngo",
    price: 695000,
    isNew: false,
    colors: { ...BLACK, "Cam gạch": "#b5532f" },
    sizes: SIZES,
    metadata: {
      tag: "",
      gender: "unisex",
      popularity: 70,
      rating: 4.5,
      reviewCount: 40,
      short_description: "Áo gió nhẹ, gấp gọn, cản gió.",
      fit: "Regular",
      highlights: ["Nylon ripstop", "Gấp gọn vào túi"],
      care: ["Giặt tay nước lạnh"],
    },
  },
  {
    handle: "tui-deo-cheo-dem-khuya",
    title: "Túi đeo chéo Đêm Khuya",
    subtitle: "Vải dù chống nước",
    description: "Túi đeo chéo vải dù chống nước, nhiều ngăn.",
    material: "Vải dù chống nước",
    category: "phu-kien",
    collection: "dem-sai-gon",
    price: 345000,
    isNew: false,
    colors: BLACK,
    metadata: {
      tag: "",
      gender: "unisex",
      popularity: 65,
      rating: 4.7,
      reviewCount: 28,
      short_description: "Túi đeo chéo chống nước, đựng vừa điện thoại và ví.",
      fit: "Free size",
      highlights: ["Chống nước", "Nhiều ngăn"],
      care: ["Lau bằng khăn ẩm"],
    },
  },
  {
    handle: "tee-tang-hai",
    title: "Tee Tầng Hai",
    subtitle: "Cotton 260gsm, in graphic",
    description: "Áo thun cotton in graphic, phom regular.",
    material: "Cotton 260gsm",
    category: "ao-thun",
    collection: "he-via-he",
    price: 365000,
    isNew: false,
    colors: { "Trắng ngà": "#ecebe4", "Xanh nhớt": "#5c6b3a" },
    sizes: SIZES,
    metadata: {
      tag: "",
      gender: "unisex",
      popularity: 75,
      rating: 4.6,
      reviewCount: 52,
      short_description: "Tee graphic nhẹ, mặc hè không bí.",
      fit: "Regular",
      highlights: ["Cotton 260gsm", "In graphic"],
      care: ["Giặt máy nước lạnh", "Lộn trái khi giặt"],
    },
  },
]

const skuOf = (handle: string, color: string, size?: string) => {
  const slug = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/đ/gi, "d")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .toUpperCase()

  return [slug(handle), slug(color), size].filter(Boolean).join("-")
}

export default async function seedNepStore({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const link = container.resolve(ContainerRegistrationKeys.LINK)
  const fulfillmentService = container.resolve(Modules.FULFILLMENT)

  // Store: make VND a supported currency.
  const {
    data: [store],
  } = await query.graph({
    entity: "store",
    fields: ["id", "default_sales_channel_id", "supported_currencies.*"],
  })

  if (!store.supported_currencies.some((c) => c?.currency_code === CURRENCY)) {
    await updateStoresWorkflow(container).run({
      input: {
        selector: { id: store.id },
        update: {
          supported_currencies: [
            ...store.supported_currencies.map((c) => ({
              currency_code: c!.currency_code,
              is_default: c!.is_default,
            })),
            { currency_code: CURRENCY, is_default: false },
          ],
        },
      },
    })
    logger.info("Added vnd to the store's supported currencies.")
  }

  const salesChannelId = store.default_sales_channel_id
  if (!salesChannelId) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      "The store has no default sales channel, run the initial data seed first.",
    )
  }

  // Region and tax region.
  let region: { id: string } | undefined = (
    await query.graph({ entity: "region", fields: ["id"], filters: { name: REGION_NAME } })
  ).data[0]

  if (!region) {
    const { result } = await createRegionsWorkflow(container).run({
      input: {
        regions: [
          {
            name: REGION_NAME,
            currency_code: CURRENCY,
            countries: ["vn"],
            payment_providers: ["pp_system_default"],
            metadata: {
              ...DEFAULT_REGION_STORE_POLICIES,
              shipping_rate: 30000,
              transit_days_min: 2,
              transit_days_max: 5,
            },
          },
        ],
      },
    })
    region = result[0]
    logger.info("Created region Việt Nam (vnd).")
  }

  const { data: taxRegions } = await query.graph({
    entity: "tax_region",
    fields: ["id"],
    filters: { country_code: "vn" },
  })
  if (!taxRegions.length) {
    await createTaxRegionsWorkflow(container).run({
      input: [{ country_code: "vn", provider_id: "tp_system" }],
    })
    logger.info("Created tax region vn (no tax rates: prices are charged as listed).")
  }

  // Stock location, fulfillment set and service zones.
  let stockLocation: { id: string } | undefined = (
    await query.graph({
      entity: "stock_location",
      fields: ["id"],
      filters: { name: STOCK_LOCATION_NAME },
    })
  ).data[0]

  if (!stockLocation) {
    const { result } = await createStockLocationsWorkflow(container).run({
      input: {
        locations: [
          {
            name: STOCK_LOCATION_NAME,
            address: { city: HCM, country_code: "VN", address_1: "" },
          },
        ],
      },
    })
    stockLocation = result[0]

    await link.create({
      [Modules.STOCK_LOCATION]: { stock_location_id: stockLocation.id },
      [Modules.FULFILLMENT]: { fulfillment_provider_id: "manual_manual" },
    })
    await linkSalesChannelsToStockLocationWorkflow(container).run({
      input: { id: stockLocation.id, add: [salesChannelId] },
    })
    logger.info(`Created stock location ${STOCK_LOCATION_NAME}.`)
  }

  let [fulfillmentSet] = await fulfillmentService.listFulfillmentSets(
    { name: FULFILLMENT_SET_NAME },
    { relations: ["service_zones"] },
  )

  if (!fulfillmentSet) {
    fulfillmentSet = await fulfillmentService.createFulfillmentSets({
      name: FULFILLMENT_SET_NAME,
      type: "shipping",
      service_zones: [
        {
          name: "Toàn quốc",
          geo_zones: [{ country_code: "vn", type: "country" }],
        },
        {
          // Medusa reads the cart address `province` as the province code, and the
          // storefront sends the province name there, so both must equal the name.
          name: HCM,
          geo_zones: [{ country_code: "vn", type: "city", province_code: HCM, city: HCM }],
        },
      ],
    })
    await link.create({
      [Modules.STOCK_LOCATION]: { stock_location_id: stockLocation.id },
      [Modules.FULFILLMENT]: { fulfillment_set_id: fulfillmentSet.id },
    })
    logger.info("Created fulfillment set with service zones Toàn quốc and TP. Hồ Chí Minh.")
  }

  const zoneId = (name: string) => {
    const zone = fulfillmentSet.service_zones?.find((z) => z.name === name)
    if (!zone) {
      throw new MedusaError(
        MedusaError.Types.NOT_FOUND,
        `Service zone "${name}" is missing from fulfillment set ${FULFILLMENT_SET_NAME}.`,
      )
    }
    return zone.id
  }

  // Shipping options.
  let shippingProfile: { id: string } | undefined = (
    await query.graph({ entity: "shipping_profile", fields: ["id"] })
  ).data[0]

  if (!shippingProfile) {
    const { result } = await createShippingProfilesWorkflow(container).run({
      input: { data: [{ name: "Default Shipping Profile", type: "default" }] },
    })
    shippingProfile = result[0]
  }

  const { data: existingOptions } = await query.graph({
    entity: "shipping_option",
    fields: ["id", "name"],
    filters: { name: ["Giao tiêu chuẩn", "Giao nhanh trong ngày"] },
  })
  const hasOption = (name: string) => existingOptions.some((o) => o.name === name)

  const storeRules = [
    { attribute: "enabled_in_store", value: "true", operator: "eq" as const },
    { attribute: "is_return", value: "false", operator: "eq" as const },
  ]
  const priceRecords = (amount: number, rules?: { attribute: string; operator: "gte"; value: number }[]) => [
    { currency_code: CURRENCY, amount, ...(rules ? { rules } : {}) },
    { region_id: region.id, amount, ...(rules ? { rules } : {}) },
  ]
  const freeShipping = [{ attribute: "item_total", operator: "gte" as const, value: FREE_SHIPPING_FROM }]

  const newOptions: FulfillmentWorkflow.CreateShippingOptionsWorkflowInput[] = []

  if (!hasOption("Giao tiêu chuẩn")) {
    newOptions.push({
      name: "Giao tiêu chuẩn",
      price_type: "flat" as const,
      provider_id: "manual_manual",
      service_zone_id: zoneId("Toàn quốc"),
      shipping_profile_id: shippingProfile.id,
      type: { label: "Tiêu chuẩn", description: "2 – 5 ngày làm việc", code: "standard" },
      prices: [...priceRecords(30000), ...priceRecords(0, freeShipping)],
      rules: storeRules,
    })
  }

  if (!hasOption("Giao nhanh trong ngày")) {
    newOptions.push({
      name: "Giao nhanh trong ngày",
      price_type: "flat" as const,
      provider_id: "manual_manual",
      service_zone_id: zoneId(HCM),
      shipping_profile_id: shippingProfile.id,
      type: {
        label: "Nhanh trong ngày",
        description: "Nội thành TP. Hồ Chí Minh · nhận trước 21:00",
        code: "express",
      },
      prices: priceRecords(55000),
      rules: storeRules,
    })
  }

  if (newOptions.length) {
    await createShippingOptionsWorkflow(container).run({ input: newOptions })
    logger.info(`Created ${newOptions.length} shipping option(s).`)
  }

  // Categories, collections, tag.
  const { data: existingCategories } = await query.graph({
    entity: "product_category",
    fields: ["id", "handle"],
    filters: { handle: CATEGORIES.map((c) => c.handle) },
  })
  const missingCategories = CATEGORIES.filter(
    (c) => !existingCategories.some((e) => e.handle === c.handle),
  )
  if (missingCategories.length) {
    await createProductCategoriesWorkflow(container).run({
      input: {
        product_categories: missingCategories.map((c) => ({ ...c, is_active: true })),
      },
    })
  }

  const { data: existingCollections } = await query.graph({
    entity: "product_collection",
    fields: ["id", "handle"],
    filters: { handle: COLLECTIONS.map((c) => c.handle) },
  })
  const missingCollections = COLLECTIONS.filter(
    (c) => !existingCollections.some((e) => e.handle === c.handle),
  )
  if (missingCollections.length) {
    await createCollectionsWorkflow(container).run({
      input: { collections: missingCollections },
    })
  }

  let newArrivalTag: { id: string } | undefined = (
    await query.graph({
      entity: "product_tag",
      fields: ["id"],
      filters: { value: "new-arrival" },
    })
  ).data[0]
  if (!newArrivalTag) {
    const { result } = await createProductTagsWorkflow(container).run({
      input: { product_tags: [{ value: "new-arrival" }] },
    })
    newArrivalTag = result[0]
  }

  const { data: categories } = await query.graph({
    entity: "product_category",
    fields: ["id", "handle"],
    filters: { handle: CATEGORIES.map((c) => c.handle) },
  })
  const { data: collections } = await query.graph({
    entity: "product_collection",
    fields: ["id", "handle"],
    filters: { handle: COLLECTIONS.map((c) => c.handle) },
  })

  // Products.
  const { data: existingProducts } = await query.graph({
    entity: "product",
    fields: ["handle"],
    filters: { handle: PRODUCTS.map((p) => p.handle) },
  })
  const toCreate = PRODUCTS.filter(
    (p) => !existingProducts.some((e) => e.handle === p.handle),
  )

  if (toCreate.length) {
    await createProductsWorkflow(container).run({
      input: {
        products: toCreate.map((p) => {
          const colorNames = Object.keys(p.colors)
          const options = [{ title: "Color", values: colorNames }]
          if (p.sizes) {
            options.push({ title: "Size", values: p.sizes })
          }

          const variants = colorNames.flatMap((color) =>
            (p.sizes ?? [undefined]).map((size) => {
              const optionValues: Record<string, string> = { Color: color }
              if (size) {
                optionValues.Size = size
              }

              return {
                title: size ? `${size} / ${color}` : color,
                sku: skuOf(p.handle, color, size),
                manage_inventory: true,
                options: optionValues,
                prices: [{ currency_code: CURRENCY, amount: p.price }],
              }
            }),
          )

          return {
            title: p.title,
            subtitle: p.subtitle,
            description: p.description,
            handle: p.handle,
            material: p.material,
            weight: 400,
            status: ProductStatus.PUBLISHED,
            shipping_profile_id: shippingProfile.id,
            category_ids: [categories.find((c) => c.handle === p.category)!.id],
            collection_id: collections.find((c) => c.handle === p.collection)!.id,
            tag_ids: p.isNew ? [newArrivalTag.id] : [],
            options,
            variants,
            sales_channels: [{ id: salesChannelId }],
            metadata: { ...p.metadata, color_hexes: p.colors },
          }
        }),
      },
    })
    logger.info(`Created ${toCreate.length} product(s).`)
  }

  // Inventory: a level at the new location for every NEP variant that lacks one.
  const stockBySku = new Map<string, number>()
  for (const p of PRODUCTS) {
    for (const color of Object.keys(p.colors)) {
      for (const size of p.sizes ?? [undefined]) {
        stockBySku.set(skuOf(p.handle, color, size), p.stock?.[size ?? ""] ?? DEFAULT_STOCK)
      }
    }
  }

  const { data: inventoryItems } = await query.graph({
    entity: "inventory_item",
    fields: ["id", "sku", "location_levels.location_id"],
    filters: { sku: [...stockBySku.keys()] },
  })
  const withoutLevel = inventoryItems.filter(
    (item) => !item.location_levels?.some((l) => l?.location_id === stockLocation.id),
  )
  if (withoutLevel.length) {
    await createInventoryLevelsWorkflow(container).run({
      input: {
        inventory_levels: withoutLevel.map((item) => ({
          location_id: stockLocation.id,
          inventory_item_id: item.id,
          stocked_quantity: stockBySku.get(item.sku!) ?? DEFAULT_STOCK,
        })),
      },
    })
    logger.info(`Created ${withoutLevel.length} inventory level(s).`)
  }

  // Promotions. Codes are uppercase: the storefront uppercases what customers type.
  const { data: existingPromotions } = await query.graph({
    entity: "promotion",
    fields: ["code"],
    filters: { code: ["NEP10", "CHAO50"] },
  })
  const hasPromotion = (code: string) => existingPromotions.some((p) => p.code === code)
  const promotions: CreatePromotionDTO[] = []

  if (!hasPromotion("NEP10")) {
    promotions.push({
      code: "NEP10",
      type: "standard" as const,
      status: "active" as const,
      is_automatic: false,
      application_method: {
        type: "percentage" as const,
        target_type: "items" as const,
        allocation: "across" as const,
        value: 10,
      },
      // One use per customer approximates "10% off the first order".
      campaign: {
        name: "NEP10 - đơn đầu tiên",
        campaign_identifier: "nep10",
        budget: { type: "use_by_attribute" as const, attribute: "customer_id", limit: 1 },
      },
    })
  }

  if (!hasPromotion("CHAO50")) {
    promotions.push({
      code: "CHAO50",
      type: "standard" as const,
      status: "active" as const,
      is_automatic: false,
      application_method: {
        type: "fixed" as const,
        target_type: "order" as const,
        allocation: "across" as const,
        value: 50000,
        currency_code: CURRENCY,
      },
    })
  }

  if (promotions.length) {
    await createPromotionsWorkflow(container).run({ input: { promotionsData: promotions } })
    logger.info(`Created ${promotions.length} promotion(s).`)
  }

  // `product.created` is handled asynchronously on the local event bus, so this
  // short-lived process can exit before every product reaches the search index.
  // Replaying the ingestion here is awaited, and it upserts, so it is safe to repeat.
  const { data: allProducts } = await query.graph({ entity: "product", fields: ["id"] })
  const search = container.resolve(Modules.SEARCH)
  for (let start = 0; start < allProducts.length; start += INGEST_CHUNK_SIZE) {
    await search.ingest({
      name: "product.created",
      data: allProducts.slice(start, start + INGEST_CHUNK_SIZE).map((product) => ({ id: product.id })),
    } as never)
  }
  logger.info(`Search index caught up for ${allProducts.length} product(s).`)

  logger.info("NEP store seed finished.")
}
