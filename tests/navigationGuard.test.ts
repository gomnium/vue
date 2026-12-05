import assert from 'node:assert/strict'
import test from 'node:test'
import { effectScope, shallowRef } from 'vue'
import { createNavigationGuard, pushRoute } from '../src/navigationGuard.ts'
import { useApplicationHost } from '../src/applications.ts'
import type { Session } from '../src/types.ts'

test('dirty drafts prompt once, nested selections proceed on discard, busy drafts cannot leave', () => {
  const guard = createNavigationGuard()
  let busy = false, visits = 0
  const unregister = guard.register({ dirty: () => true, busy: () => busy })
  const visit = () => guard.request(() => { visits++ })
  guard.request(visit)
  assert.equal(guard.open.value, true)
  busy = true
  guard.discard()
  assert.equal(visits, 0)
  busy = false
  guard.request(visit)
  guard.discard()
  assert.equal(visits, 1)
  unregister()
  guard.request(visit)
  assert.equal(visits, 2)
})

test('Back and Forward preserve entries and drafts until confirmed, including nested Grid entries', () => {
  let index = 0
  const entries = [{ url: new URL('https://example.test/mail/home'), state: { host: 42 } as unknown }]
  const browser = Object.assign(new EventTarget(), {
    location: entries[0].url,
    history: {
      get state() { return entries[index].state },
      replaceState(state: unknown, _: string, path: URL | string) {
        entries[index] = { state, url: new URL(path, browser.location) }
        browser.location = entries[index].url
      },
      pushState(state: unknown, _: string, path: URL | string) {
        entries.splice(++index)
        this.replaceState(state, '', path)
      },
      go(delta: number) {
        index += delta
        browser.location = entries[index].url
        browser.dispatchEvent(new Event('popstate'))
      },
    },
  })
  const scope = effectScope()
  const session = shallowRef<Session>({ user: { id: 'reader' }, permissions: [], applications: [{ id: 'mail', api: 1 }] })
  const window = browser as unknown as Window
  const host = scope.run(() => useApplicationHost([{
    id: 'mail', api: 1, view: {}, navigation: () => ({
      icon: '', title: 'Mail', items: [{ id: 'home', title: 'Home' }, { id: 'edit', title: 'Edit' }],
    }),
  }], session, () => '', undefined, window))!
  let childEvents = 0, busy = false
  browser.addEventListener('popstate', () => childEvents++)
  host.selectLocal('edit')
  pushRoute(window, '/mail/edit/record')
  assert.equal((browser.history.state as {host: number}).host, 42)
  const guard = host.navigationGuard
  const unregister = guard.register({ dirty: () => true, busy: () => busy })
  browser.history.go(-2)
  assert.equal(index, 2)
  assert.equal(childEvents, 0)
  assert.equal(guard.open.value, true)
  guard.open.value = false
  assert.equal(browser.location.pathname, '/mail/edit/record')
  host.selectLocal('home')
  assert.equal(index, 2)
  assert.equal(guard.open.value, true)
  guard.open.value = false
  browser.history.go(-2)
  guard.discard()
  assert.equal(index, 0)
  assert.equal(host.current.value?.page, 'home')
  assert.equal(childEvents, 1)
  busy = true
  browser.history.go(1)
  assert.equal(index, 0)
  assert.equal(guard.open.value, false)
  busy = false
  browser.history.go(1)
  guard.discard()
  assert.equal(index, 1)
  assert.equal(host.current.value?.page, 'edit')
  assert.equal(entries.length, 3)
  unregister()
  scope.stop()
})
