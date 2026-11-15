import type { MedusaRequest, MedusaResponse } from '@medusajs/framework/http'

// Swagger UI for trying the Store and Admin APIs from the browser.
// Open http://localhost:9000/docs
const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>DTC Store API Docs</title>
    <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14/swagger-ui.css" />
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14/swagger-ui-bundle.js"></script>
    <script src="https://cdn.jsdelivr.net/npm/swagger-ui-dist@5.17.14/swagger-ui-standalone-preset.js"></script>
    <script>
      window.ui = SwaggerUIBundle({
        urls: [
          { name: 'Store API', url: '/docs/openapi/store' },
          { name: 'Admin API', url: '/docs/openapi/admin' },
        ],
        'urls.primaryName': 'Store API',
        dom_id: '#swagger-ui',
        deepLinking: true,
        persistAuthorization: true,
        tryItOutEnabled: true,
        presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
        layout: 'StandaloneLayout',
      })
    </script>
  </body>
</html>`

export const GET = async (_req: MedusaRequest, res: MedusaResponse) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.send(html)
}
