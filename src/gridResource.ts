import type { GridPageResource, GridRow, Resource, Session } from './types.js'

/** Resolve within the owning application. Page/component IDs may overlap across plugins. */
export function resolveGridPage(session: Session, page: string, application = '_frontend') {
  return session.pages?.[application]?.find(p => (p.component || p.id) === page && p.gridResource)
}

const fieldName = /^[a-zA-Z0-9_-]+$/
const integer = /^(?:0|-?[1-9]\d*)$/
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/

function identityValue(pair: unknown, expected?: string): string {
  if (!Array.isArray(pair) || pair.length !== 2) throw new Error('Invalid grid key tuple')
  const [type, value] = pair
  if ((expected && type !== expected) || typeof value !== 'string' || !value ||
      /[\x00-\x1f\x7f/\\]/.test(value) || value === '.' || value === '..') {
    throw new Error('Invalid grid key value')
  }
  if (type === 'string' || type === 'enum' || (type === 'integer' && integer.test(value)) ||
      (type === 'uuid' && uuid.test(value))) return encodeURIComponent(value)
  throw new Error('Invalid grid key type or format')
}

function keyPath(row: GridRow, format: 'raw' | 'g1', keys: string[], types?: string[]) {
  if (format === 'raw') {
    if (!row.key || row.key.length > 2048) throw new Error('Missing or invalid grid record identity')
    return '/' + keys[0] + '/' + identityValue(['string', row.key])
  }
  if (!row.key?.startsWith('g1:') || row.key.length > 2048) throw new Error('Missing or invalid grid record identity')
  const tuple: unknown = JSON.parse(row.key.slice(3))
  if (!Array.isArray(tuple) || tuple.length !== keys.length) throw new Error('Unexpected grid key count')
  return keys.map((key, i) => '/' + key + '/' + identityValue(tuple[i], types?.[i])).join('')
}

/** Custom sources can provide their own adapters. The stock editor requires explicit view capabilities. */
export function gridPageResource(id: string, descriptor: GridPageResource): Resource {
  const { base, keyFormat, viewSchemas, detail } = descriptor
  if (!/^\/(?!\/)/.test(base) || base.endsWith('/') || /[\x00-\x20?#\\]/.test(base) ||
      new URL(base, 'https://grid.invalid').pathname !== base) throw new Error('Invalid grid base path')
  const routes: Resource['routes'] = Object.create(null)
  // Older standalone descriptors exposed a standard record binding without explicit capabilities.
  const record = detail && descriptor.routes[detail]
  const legacy = keyFormat === undefined && viewSchemas === undefined &&
    record && record.method === 'GET' && record.operation === 'record' && record.keys?.length
  if (viewSchemas !== true && !legacy) return { id, base, routes }
  const format = legacy ? 'g1' : keyFormat
  if (format && format !== 'g1' && format !== 'raw') return { id, base, routes }
  for (const [name, binding] of Object.entries(descriptor.routes)) {
    const { operation, method, keys = [], keyTypes } = binding
    if (!fieldName.test(operation) || !['GET', 'POST', 'PATCH', 'PUT', 'DELETE'].includes(method) ||
        (keys.length && (!format || (format === 'raw' && keys.length !== 1))) ||
        keys.length > 8 || keys.some(key => !fieldName.test(key)) || new Set(keys).size !== keys.length ||
        (keyTypes && keyTypes.length !== keys.length)) continue
    const path = base + '/' + operation
    routes[name] = { method, path: keys.length && format ? row => path + keyPath(row, format, keys, keyTypes) : path }
  }
  return { id, base, routes, viewSchemas: true }
}
