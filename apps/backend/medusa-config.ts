import { loadEnv, defineConfig } from '@medusajs/framework/utils'

loadEnv(process.env.NODE_ENV || 'development', process.cwd())

if (process.env.NODE_ENV === 'production') {
  console.warn(
    '[medusa-config] The notification provider for the "email" channel is the local one, which only logs. No customer mail is sent.'
  )
}

module.exports = defineConfig({
  projectConfig: {
    databaseUrl: process.env.DATABASE_URL,
    http: {
      storeCors: process.env.STORE_CORS!,
      adminCors: process.env.ADMIN_CORS!,
      authCors: process.env.AUTH_CORS!,
      jwtSecret: process.env.JWT_SECRET,
      cookieSecret: process.env.COOKIE_SECRET,
    }
  },
  modules: [
    {
      resolve: './src/modules/engagement',
    },
    // Overriding `providers` replaces Medusa's default (local provider on the
    // `feed` channel), so `feed` is registered again next to `email`.
    // The local provider only LOGS notifications. Replace the `email` entry with
    // a real provider (for example SendGrid) before sending mail to customers.
    {
      resolve: '@medusajs/medusa/notification',
      options: {
        providers: [
          {
            resolve: '@medusajs/medusa/notification-local',
            id: 'local-feed',
            options: { channels: ['feed'] },
          },
          {
            resolve: '@medusajs/medusa/notification-local',
            id: 'local-email',
            options: { channels: ['email'] },
          },
        ],
      },
    },
  ],
})
