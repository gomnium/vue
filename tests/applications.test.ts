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

test('browser history restores authorized pages across reload, Back, Forward and late menu loading', async () => {
  const { effectScope } = await import('vue')
  const browser = Object.assign(new EventTarget(), {
    location: new URL('https://example.test/demo?lang=de'),
    history: { replaceState(_state: unknown, _title: string, url: URL) { browser.location = new URL(url) }, pushState(_state: unknown, _title: string, url: URL) { browser.location = new URL(url) } },
  })
  const scope = effectScope()
  const session = shallowRef<Session | null>(null)
  const shortcuts = shallowRef<{id:string; target:string; title:string}[]>([])
  const start = () => scope.run(() => useApplicationHost([plugin('mail')], session, key => key ?? '', shortcuts, browser as unknown as Window, "/demo"))!
  const signedIn = {user:{id:'user'}, permissions:[], applications:[{id:'mail',api:1}]}
  const host = start()
  session.value = signedIn
  const home = browser.location.href
  host.selectLocal('detail')
  const detail = browser.location.href
  assert.equal(browser.location.pathname, '/demo/mail/detail')
  assert.equal(browser.location.searchParams.has('page'), false)
  assert.equal(browser.location.searchParams.get('lang'), 'de')
  session.value = null
  const restored = start()
  session.value = signedIn
  assert.equal(restored.current.value?.key, 'mail/detail')
  function visit(url: string) {
    browser.location = new URL(url)
    browser.dispatchEvent(new Event('popstate'))
  }
  visit(home)
  assert.equal(restored.current.value?.key, 'mail/home')
  visit(detail)
  assert.equal(restored.current.value?.key, 'mail/detail')
  visit(home + '&page=mail%2Fshortcut%2Fa')
  shortcuts.value = [{id:'a',target:'mail/detail',title:'Shortcut'}]
  assert.equal(restored.current.value?.key, 'mail/shortcut/a')
  assert.equal(browser.location.pathname, '/demo/mail/shortcut/a')
  assert.equal(browser.location.search, '?lang=de')
  visit(home + '&page=restricted/secret')
  assert.equal(restored.current.value?.key, 'mail/home')
  scope.stop()
})

test('a frontend-only page can supply its own view and layout and is removed when access changes', () => {
  const page = {id:'calculator',title:'Calculator',permission:'tools:calculator'}
  const app = {...plugin('tools'), pages:{calculator:{view:{},layout:{}}}}
  const session = shallowRef<Session>({user:{id:'user'},permissions:[page.permission],applications:[{id:'tools',api:1}],pages:{tools:[page]}})
  const host = useApplicationHost([app],session,()=> '')
  assert.deepEqual(host.pageKeys.value,['tools/calculator'])
  assert.equal(host.current.value?.plugin.pages?.calculator.layout,app.pages.calculator.layout)
  session.value = {...session.value,pages:{tools:[]}}
  assert.equal(host.current.value,undefined)
  assert.deepEqual(host.applications.value,[])
})


test('frontend routes can target a registered page without appearing in the drawer', () => {
  const session = shallowRef<Session>({user:{id:'u'}, permissions:[], applications:[{id:'mail',api:1}],pages:{mail:[
    {id:'home',title:'Inbox',permission:'mail:read',component:'home',path:'/mail/inbox',builtin:true},
    {id:'route-1',title:'Work inbox',permission:'mail:read',component:'home',path:'/mail/work'}
  ]}})
  const browser=Object.assign(new EventTarget(),{location:new URL('https://example.test/mail/work'),history:{
    pushState(_s:unknown,_t:string,url:URL){browser.location=new URL(url)}
  }})
  const host=useApplicationHost([plugin('mail')],session,()=>'',undefined,browser as unknown as Window)
  assert.equal(host.current.value?.key,'mail/route-1')
  assert.equal(host.current.value?.page,'home')
  assert.ok(!host.applications.value[0].items.some(item=>item.id==='mail/route-1'))
  host.select('mail/home')
  assert.equal(browser.location.pathname,'/mail/inbox')
  session.value={...session.value,pages:{mail:[]}}
  assert.equal(host.current.value,undefined)
})

test('standalone routes resolve granted pages without a backend application', () => {
  const page = {id:'route-1', title:'Help', permission:'', component:'help', path:'/pages/help'}
  const session = shallowRef<Session>({user:{id:'user'}, permissions:[], applications:[],
    pages:{_frontend:[page, {...page, id:'removed', component:'uninstalled'}]}})
  const view = {}
  const host = useApplicationHost([], session, () => '', undefined, undefined, '/',
    {views:{help:{view}},title:'Pages',icon:''})
  assert.deepEqual(host.pageKeys.value, ['_frontend/route-1'])
  assert.equal(host.current.value?.plugin.pages?.help.view, view)
  session.value = {...session.value, pages:{}}
  assert.deepEqual(host.pageKeys.value, [])
})

test('configured drawers resolve linked groups across modules and omit restricted children', () => {
  const page={id:'home', component:'home', builtin:true, title:'Home', permission:'home:read',path:'/mail/home'}
  const user=shallowRef<Session>({user:{id:'u'}, permissions:[], applications:[{id:'mail',api:1}],pages:{mail:[page]}})
  const entries=shallowRef([
    {id:'heading', owner:'directory', kind:'heading' as const, title:'Work',target:''},
    {id:'g', owner:'directory', kind:'group' as const, title:'Settings',target:'mail/home'},
    {id:'child',owner:'directory',parent:'g',kind:'link' as const,title:'Inbox',target:'mail/home'},
    {id:'denied',owner:'directory',parent:'g',kind:'link' as const,title:'Restricted',target:'mail/private'},
  ])
  const host=useApplicationHost([plugin('mail'),plugin('directory')],user,(_key,fallback)=>fallback ?? '',entries)
  const [drawer]=host.applications.value
  assert.equal(drawer.id,'directory')
  const group=drawer.items[1]
  assert.ok(group.type!=='header' && group.type!=='divider')
  assert.equal(group.linkedGroup,true)
  assert.deepEqual(group.children?.map(e=>e.id),['directory/shortcut/child'])
  host.select(group.id)
  assert.equal(host.current.value?.page,'home')
  assert.equal(host.current.value?.drawer,'directory')
  entries.value=[]
  assert.equal(host.applications.value.length,0)
})

test('custom rail drawer opens a granted route and follows its configured order and icon', () => {
  const page = {id:'home', component:'home', builtin:true, title:'Home', path:'/mail/home', permission:'home:read'}
  const user = shallowRef<Session>({user:{id:'u'}, permissions:[], applications:[{id:'mail',api:1}], pages:{mail:[page]}})
  const custom = '_drawer-test'
  const entries = shallowRef([
    {id:'1',owner:'mail',kind:'link' as const,title:'Home',target:'mail/home'},
    {id:'2',owner:custom,kind:'link' as const,title:'Inbox',target:'mail/home',drawerSettings:{title:'Operations',icon:'folder',position:1}},
  ])
  const host = useApplicationHost([plugin('mail')],user,(_key,label)=>label ?? '',entries,undefined,'/',
    {views:{}, title:'Pages',icon:'page',icons:{folder:'folder-path'}})
  const [drawer] = host.applications.value
  assert.deepEqual([drawer.id,drawer.title,drawer.icon],[custom,'Operations','folder-path'])
  host.select(drawer.items[0].id)
  assert.equal(host.current.value?.drawer,custom)
  user.value = {...user.value,pages:{mail:[]}}
  assert.equal(host.applications.value.length,0)
})
