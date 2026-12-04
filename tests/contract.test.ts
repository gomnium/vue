import { quickExpression } from '../src/quickFilters.ts'
import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import type { GridField, GridPage, GridSchema } from '../src/types.js'
import { ApiError, actionsFor, columns, createClient, filterExpression, formFields, initialDraft, nextSort, writeBody } from '../src/core.ts'

const fixture = <T>(name: string): T => JSON.parse(readFileSync(new URL('./fixtures/employees-' + name + '.json', import.meta.url), 'utf8'))
const schema = fixture<GridSchema>('schema'), page = fixture<GridPage>('page')
const field = (id: string): GridField => {
  const found = schema.fields.find(f => f.id === id)
  assert.ok(found)
  return found
}

test('real employee fixtures agree on projection, actions, key and edit visibility', () => {
  assert.equal(schema.schemaVersion, page.schemaVersion)
  assert.deepEqual(columns(schema, page).map(f => f.id), page.columns)
  assert.deepEqual(actionsFor(schema, page, page.rows[0]).map(a => a.route), ['employees.details'])
  assert.deepEqual(actionsFor(schema, page), [])
  assert.deepEqual(formFields(schema, 'update'), [])
  assert.deepEqual(formFields(schema, 'create'), [])
})
test('page or row narrowing never re-enables a schema action', () => {
  const row = { ...page.rows[0], actions: { details: { enabled: false, reasonKey: 'unavailable' } } }
  assert.equal(actionsFor(schema, page, row)[0].enabled, false)
  assert.equal(actionsFor(schema, page, row)[0].reasonKey, 'unavailable')
  assert.deepEqual(actionsFor(schema, page, { ...row, actions: {} }), [])
  assert.deepEqual(actionsFor(schema, { ...page, actions: [] }, row), [])
  assert.deepEqual(actionsFor(schema, { ...page, actions: [{ ...schema.actions![0], route: 'employees.delete' }] }, row), [])
  assert.deepEqual(columns(schema, { columns: ['salary', 'id'] }), [])
})
test('filter operators preserve wire types and omit value for unary operations', () => {
  assert.deepEqual(filterExpression(field('birth_date'), 'isNull'), { field: 'birth_date', operator: 'isNull' })
  assert.deepEqual(filterExpression(field('department_id'), 'between', '1, 10').value, [1, 10])
  assert.deepEqual(filterExpression(field('skills'), 'containsAll', ['go', 'sql']).value, ['go', 'sql'])
  assert.equal(filterExpression({ ...field('department_id'), type: 'decimal' }, 'gte', '123.40').value, '123.40')
  assert.throws(() => filterExpression(field('department_id'), 'between', ' ,4'))
  assert.throws(() => filterExpression(field('first_name'), 'gt', 'x'))
})
const writable = (id: string, extras: Partial<GridField> = {}): GridField => ({ type: 'string', ...schema.fields.find(f => f.id === id), id, views: { create: true, update: true }, ...extras })
test('PATCH omits unchanged, absent, read-only, and disallowed fields, keeps explicit null and exact decimals', () => {
  const fields = [writable('first_name'), writable('birth_date'), writable('salary'), writable('skills'),
    writable('id', { primary: true }), writable('updated_at', { readOnly: true }), field('email')]
  const original = initialDraft(fields, { first_name: 'Anna', birth_date: '1990-01-02', salary: '2.00', skills: ['go'] })
  assert.deepEqual(writeBody(fields, original, { ...original, birth_date: null, salary: '2.10', id: 4, email: 'x', updated_at: 'x', admin: true }, 'update'),
    { birth_date: null, salary: '2.10' })
  assert.deepEqual(writeBody(fields, original, { ...original, skills: [] }, 'update'), { skills: [] })
})
test('login posts credentials, restores session, and handles 204 logout', async () => {
  const calls: (RequestInit & {path: string})[] = []
  const client = createClient({ fetch: async (path, init) => {
    calls.push({ path: String(path), ...init })
    return String(path).endsWith('/me') ? Response.json({ user: { id: 'u' }, permissions: [] }) : new Response(null, { status: 204 })
  } })
  const user = await client.login({ identifier: 'u', password: 'fixture' })
  assert.equal(user.user.id, 'u')
  assert.equal(await client.logout(), null)
  assert.deepEqual(calls.map(c => [c.path, c.method]), [['/api/auth/login', 'POST'], ['/api/auth/me', 'GET'], ['/api/auth/logout', 'POST']])
  assert.equal(calls[0].credentials, 'same-origin')
  assert.deepEqual(JSON.parse(String(calls[0].body)), { identifier: 'u', password: 'fixture' })
})
test('expired sessions clear once, unrelated errors preserve the session, remote paths rejected', async () => {
  let expired = 0, status = 401
  const client = createClient({ onUnauthorized: () => expired++, fetch: async () => Response.json({ code: 'denied' }, {status}) })
  await assert.rejects(client.me(), e => e instanceof ApiError && e.status === 401 && e.message === 'denied')
  status = 403
  await assert.rejects(client.me(), e => e instanceof ApiError && e.status === 403)
  assert.equal(expired, 1)
  for (const path of ['https://example.test', '//example.test', '/\\example.test']) await assert.rejects(client.request(path))
})

test('sort cycles retain priority, renumber on removal, and clear all terms', () => {
  const email = field('email'), birth = field('birth_date')
  let sorts = nextSort([], email)
  sorts = nextSort(sorts, birth)
  assert.deepEqual(sorts, [{ field: 'email', direction: 'asc' }, { field: 'birth_date', direction: 'asc' }])
  sorts = nextSort(sorts, email)
  assert.deepEqual(sorts, [{ field: 'email', direction: 'desc' }, { field: 'birth_date', direction: 'asc' }])
  sorts = nextSort(sorts, email)
  assert.deepEqual(sorts, [{ field: 'birth_date', direction: 'asc' }])
  assert.deepEqual(nextSort(nextSort(sorts, birth), birth), [])
})

test('sort respects field capabilities, sort length and existing null placement', () => {
  const email: GridField = { ...field('email'), sortDirections: ['desc'] }
  const only = nextSort([], email)
  assert.deepEqual(only, [{ field: 'email', direction: 'desc' }])
  assert.deepEqual(nextSort(only, email), [])
  assert.deepEqual(nextSort([], field('skills')), [])
  const full = Array.from({ length: 8 }, (_, i) => ({ field: String(i), direction: 'asc' as const }))
  assert.deepEqual(nextSort(full, email), full)
  const current = [{ field: 'email', direction: 'asc' as const, nulls: 'last' }]
  assert.deepEqual(nextSort(current, field('email')), [{ field: 'email', direction: 'desc', nulls: 'last' }])
  assert.equal(current[0].direction, 'asc')
})

test('quick filters use only the operators and value types permitted by the projected field', () => {
  assert.deepEqual(quickExpression(field('first_name'), { value: 'Anna' }), { field: 'first_name', operator: 'containsFold', value: 'Anna' })
  assert.deepEqual(quickExpression(field('department_id'), { value: '4' }), { field: 'department_id', operator: 'eq', value: 4 })
  assert.throws(() => quickExpression(field('department_id'), { value: '1.5' }))
  assert.deepEqual(quickExpression(field('skills'), { value: ['sql', 'go'] }), { field: 'skills', operator: 'containsAny', value: ['sql', 'go'] })
  assert.deepEqual(quickExpression(field('status'), { value: 'active' }), { field: 'status', operator: 'eq', value: 'active' })
  const bool: GridField = { ...field('status'), type: 'boolean' }
  assert.deepEqual(quickExpression(bool, { value: false }), { field: 'status', operator: 'eq', value: false })
  assert.equal(quickExpression(field('skills'), { value: [] }), undefined)
  assert.equal(quickExpression(field('id'), { value: 5 }), undefined)
})

test('quick dates use inclusive open and closed ranges and normalize local datetimes', () => {
  const date = field('birth_date')
  const from = '1995-01-01', to = '2001-12-31'
  assert.deepEqual(quickExpression(date, { from, to }), { field: date.id, operator: 'between', value: [from, to] })
  assert.deepEqual(quickExpression(date, { to }), { or: [
    { field: date.id, operator: 'eq', value: to }, { field: date.id, operator: 'before', value: to }] })
  assert.throws(() => quickExpression(date, { from: to, to: from }))
  const timestamp = { ...date, type: 'datetime' as const }
  const midnight = new Date('2026-03-29T00:00').toISOString()
  const nextMidnight = new Date('2026-03-30T00:00').toISOString()
  const lower = { or: ['eq', 'after'].map(operator => ({ field: date.id, operator, value: midnight })) }
  const upper = { field: date.id, operator: 'before', value: nextMidnight }
  assert.deepEqual(quickExpression(timestamp, { from: '2026-03-29' }), lower)
  assert.deepEqual(quickExpression(timestamp, { to: '2026-03-29' }), upper)
  assert.deepEqual(quickExpression(timestamp, { from: '2026-03-29', to: '2026-03-29' }), { and: [lower, upper] })
  const local = '2026-06-07T13:15'
  const instant = new Date(local).toISOString()
  assert.deepEqual(quickExpression({ ...date, type: 'datetime' }, { from: local }), { or: [
    { field: date.id, operator: 'eq', value: instant }, { field: date.id, operator: 'after', value: instant }] })
})
