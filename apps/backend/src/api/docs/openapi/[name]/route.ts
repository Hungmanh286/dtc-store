import { readFile } from 'node:fs/promises'
import path from 'node:path'
import type { MedusaRequest, MedusaResponse } from '@medusajs/framework/http'

// Serves the OpenAPI files in apps/backend/docs/openapi (store.yaml, admin.yaml).
const ALLOWED = new Set(['store', 'admin'])

export const GET = async (req: MedusaRequest, res: MedusaResponse) => {
  const name = req.params.name
  if (!ALLOWED.has(name)) {
    res.status(404).json({ message: 'Unknown OpenAPI spec' })
    return
  }

  const file = path.join(process.cwd(), 'docs', 'openapi', `${name}.yaml`)
  const content = await readFile(file, 'utf8')
  res.setHeader('Content-Type', 'application/yaml; charset=utf-8')
  res.send(content)
}
