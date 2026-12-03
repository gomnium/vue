import test from 'node:test'
import assert from 'node:assert/strict'
import { shallowRef } from 'vue'
import { useApplicationHost, type ApplicationPlugin } from '../src/applications.ts'
import type { Session } from '../src/types.ts'

const plugin = (id: string): ApplicationPlugin => ({
  id, api: 1, view: {}, navigation: () => ({ icon: '', title: id,
    items: [{ id: 'home', title: 'Home' }, { id: 'group', title: 'Group', children: [{ id: 'detail', title: 'Detail' }] }] })
})
test('rail order, selection and page IDs follow the signed-in application list', () => {
  const user = shallowRef<Session | null>({ user: { id: 'test' }, permissions: [], applications: [
    { id: 'settings', api: 1 }, { id: 'directory', api: 1 }, { id: 'missing', api: 1 }, { id: 'mail', api: 2 }
  ] })
  const host = useApplicationHost(['directory', 'mail', 'settings'].map(plugin), user, key => key ?? '')
  assert.deepEqual(host.applications.value.map(a => a.id), ['settings', 'directory'])
  assert.deepEqual(host.unavailable.value, ['missing', 'mail'])
  assert.equal(host.current.value?.key, 'settings/home')
  host.select('directory/home')
  host.selectLocal('detail')
  assert.equal(host.current.value?.key, 'directory/detail')
  user.value = { ...user.value!, applications: [{ id: 'settings', api: 1 }] }
  assert.equal(host.current.value?.key, 'settings/home')
  host.select('directory/detail')
  assert.equal(host.current.value?.key, 'settings/home')
  user.value = null
  assert.equal(host.current.value, undefined)
  assert.deepEqual(host.applications.value, [])
})
test('duplicate plugin IDs are rejected during setup', () => {
  assert.throws(() => useApplicationHost([plugin('mail'), plugin('mail')], shallowRef(null), () => ''), /duplicate/)
})

test('a section heading alone does not create a rail entry', () => {
  const empty: ApplicationPlugin = {
    ...plugin('mail'),
    navigation: () => ({ icon: '', title: 'Mail', items: [{ type: 'header', id: 'folders', title: 'Folders' }] })
  }
  const user = shallowRef<Session>({ user: { id: 'test' }, permissions: [], applications: [{ id: 'mail', api: 1 }] })
  const host = useApplicationHost([empty], user, () => '')
  assert.deepEqual(host.applications.value, [])
  assert.equal(host.current.value, undefined)
})

test('custom entries can select only registered pages visible in this session', () => {
  const session = shallowRef<Session>({user:{id:'user'}, permissions:[], applications:[{id:'mail',api:1}]})
  const shortcuts = shallowRef([
    {id:'a',title:'Inbox',target:'mail/detail'},
    {id:'b',title:'Restricted',target:'directory/detail'}
  ])
  const host=useApplicationHost([plugin('mail'),plugin('directory')],session,()=>'',shortcuts)
  assert.deepEqual(host.pageKeys.value,['mail/home','mail/detail'])
  assert.deepEqual(host.applications.value[0].items.map(i=>i.id),['mail/home','mail/group','mail/shortcut/a'])
  host.select('mail/shortcut/a')
  assert.equal(host.current.value?.page,'detail')
})
