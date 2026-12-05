import test from 'node:test'
import assert from 'node:assert/strict'
import { createClient, gridPageResource, gridSource, resolveGridPage, type GridPageResource, type Session } from '../src/core.ts'

const descriptor: GridPageResource = {
  base: '/service/ledger/grid', keyFormat: 'g1', viewSchemas: true, detail: 'ledger.read',
  routes: {
    'ledger.read': { method: 'GET', operation: 'record', keys: ['org', 'number'], keyTypes: ['string', 'integer'] },
    'ledger.options': { method: 'POST', operation: 'lookup' }
  }
}

test('page resolution is scoped to the owning plugin, including renamed and standalone views', () => {
  const route = { id: 'published', component: 'entry', title: 'New title', permission: '', grid: 'ledger', gridResource: descriptor }
  const session: Session = { user: { id: 'one' }, permissions: [], pages: {
    ledger: [route], _frontend: [{ ...route, component: 'grid:ledger|pages/Ledger.vue' }]
  } }
  assert.equal(resolveGridPage(session, 'entry', 'ledger'), route)
  assert.equal(resolveGridPage(session, 'entry', 'other'), undefined)
  assert.equal(resolveGridPage(session, 'grid:ledger|pages/Ledger.vue')?.gridResource, descriptor)
})

test('binds typed composite record keys without rounding or interpreting untrusted paths', async () => {
  const requests: string[] = []
  const client = createClient({ fetch: async (path, init) => {
    requests.push(init?.method + ' ' + path)
    return Response.json({})
  } })
  const source = gridSource(client, gridPageResource('ledger', descriptor))
  const read = (key: string) => source.call('ledger.read', { row: { key, values: {} } })
  await read('g1:[["string","R&D"],["integer","9007199254740993"]]')
  await source.viewSchema!('update')
  await source.call('ledger.options')
  assert.deepEqual(requests, [
    'GET /service/ledger/grid/record/org/R%26D/number/9007199254740993',
    'GET /service/ledger/grid/schema/view/update',
    'POST /service/ledger/grid/lookup',
  ])
  assert.equal(source.supports('constructor'), false)
  for (const key of ['raw', 'g1:invalid', 'g1:[]', 'g1:[[],null]',
    'g1:[["string","../other"],["integer","1"]]', 'g1:[["string",".."],["integer","1"]]',
    'g1:[["string","A"],["integer",1]]', 'g1:[["string","A"],["integer","1e3"]]',
    'g1:[["string","A"],["string","1"]]', 'g1:[["string","A"],["unknown","1"]]']) {
    assert.throws(() => read(key))
  }
  assert.equal(requests.length, 3)
})

test('table-only descriptors never enable stock actions; older record descriptors remain usable', () => {
  const client = createClient()
  for (const reduced of [
    { ...descriptor, viewSchemas: false },
    { ...descriptor, keyFormat: 'raw' as const, viewSchemas: false },
    { ...descriptor, keyFormat: undefined, viewSchemas: undefined, detail: undefined },
  ]) {
    const source = gridSource(client, gridPageResource('ledger', reduced))
    assert.equal(source.viewSchema, undefined)
    assert.equal(source.supports('ledger.read'), false)
    assert.throws(() => source.call('ledger.options'))
  }
  const legacy = { ...descriptor, keyFormat: undefined, viewSchemas: undefined }
  assert.equal(gridPageResource('ledger', legacy).viewSchemas, true)
  for (const base of ['//other.invalid', '/api/../other', '/a/%2e%2e', '/a?x=1', '/a#b']) {
    assert.throws(() => gridPageResource('ledger', { ...descriptor, base }))
  }
})

test('explicit view opt-in for an opaque single ID escapes the entire key', () => {
  const resource = gridPageResource('opaque', { ...descriptor, keyFormat: 'raw', routes: {
    ...descriptor.routes, read: { method: 'GET', operation: 'record', keys: ['code'] },
  } })
  assert.equal(resource.routes['ledger.read'], undefined)
  const path = resource.routes.read.path
  assert.equal(typeof path, 'function')
  if (typeof path !== 'function') throw new Error('Expected row binding')
  const request = (key: string) => path({ key, values: {} })
  assert.equal(request('Ab?2=3'), '/service/ledger/grid/record/code/Ab%3F2%3D3')
  for (const key of ['.', '..', '', 'a/b', 'a\\b', 'a\nb']) assert.throws(() => request(key))
})
