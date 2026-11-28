import {
  type AuthenticatedMedusaRequest,
  authenticate,
  configureStoreSearch,
  defineMiddlewares,
  validateAndTransformBody,
} from '@medusajs/framework/http'
import { rateLimit } from './utils/rate-limit'
import { SubmitContactSchema } from './store/contact/validators'
import { ChangePasswordSchema } from './store/customers/me/password/validators'
import { SubscribeNewsletterSchema } from './store/newsletter/validators'

// The product index declares filterable `status` and `sales_channel_ids`, so
// the route narrows it to published products in the key's sales channels.
export default defineMiddlewares({
  routes: [
    {
      method: ['POST'],
      matcher: '/store/search',
      middlewares: [
        configureStoreSearch({
          allowed_indexes: {
            product: true,
          },
        }),
      ],
    },
    {
      method: ['POST'],
      matcher: '/store/customers/me/password',
      middlewares: [
        authenticate('customer', ['session', 'bearer']),
        // Keyed by account: a stolen token must not be able to guess the old password freely.
        rateLimit({
          windowMs: 15 * 60_000,
          max: 5,
          key: (req) => (req as AuthenticatedMedusaRequest).auth_context?.actor_id,
        }),
        validateAndTransformBody(ChangePasswordSchema),
      ],
    },
    // Public write routes: limited per IP, then validated.
    {
      method: ['POST'],
      matcher: '/store/newsletter',
      middlewares: [
        rateLimit({ windowMs: 60_000, max: 5 }),
        validateAndTransformBody(SubscribeNewsletterSchema),
      ],
    },
    {
      method: ['POST'],
      matcher: '/store/contact',
      middlewares: [
        rateLimit({ windowMs: 60_000, max: 5 }),
        validateAndTransformBody(SubmitContactSchema),
      ],
    },
  ],
})
