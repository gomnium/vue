import assert from 'node:assert/strict'
import test from 'node:test'
import { useApplicationSession } from '../src/session.ts'
import type { Session } from '../src/types.js'

const user = (id: string): Session => ({ user: { id }, permissions: [] })
function delayed() {
  let resolve!: (value: Response) => void
  const promise = new Promise<Response>(done => { resolve = done })
  return { resolve, promise }
}

test('an obsolete preference response or 401 cannot affect the next sign-in', async () => {
  const save = delayed(), read = delayed()
  const app = useApplicationSession({ preferencesPath: '/profile',
    client: { fetch: path => path === '/profile' ? save.promise : read.promise } })
  app.signedIn(user('alice'))
  const pendingSave = app.savePreferences({ language: 'de', dateFormat: 'locale' })
  const pendingRead = app.client.request('/data')
  const next = user('bob')
  app.signedIn(next)
  save.resolve(new Response(null, { status: 204 }))
  read.resolve(new Response(null, { status: 401 }))
  await pendingSave
  await assert.rejects(pendingRead)
  assert.equal(app.session.value, next)
  assert.equal(app.session.value.preferences, undefined)
})

test('a current 401 clears the session, including an unauthenticated first restore', async () => {
  const app = useApplicationSession({ client: { fetch: async () => new Response(null, { status: 401 }) } })
  await app.restore()
  assert.equal(app.restoring.value, false)
  app.signedIn(user('alice'))
  await assert.rejects(app.client.me())
  assert.equal(app.session.value, null)
})

test('optional menus tolerate absence but surface real errors and can be retried', async () => {
  const errors: unknown[] = []
  let status = 404
  const app = useApplicationSession({ menuPath: '/menu', onError: e => { errors.push(e) },
    client: { fetch: async path => path === '/menu' ? new Response(null, { status }) : Response.json(user('alice')) } })
  app.signedIn(user('alice'))
  await app.refresh()
  assert.equal(errors.length, 0)
  status = 503
  await app.refresh()
  assert.equal(errors.length, 1)
})
