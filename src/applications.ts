import { computed, watchEffect, ref, provide, inject, type InjectionKey, type ComputedRef, type Component, type Ref } from 'vue'
import type { Client, NavigationBadge, NavigationApplication, NavigationEntry, Session } from './types.js'
import { createNavigationGuard, guardHistory, pushRoute } from './navigationGuard.ts'
import type { Translate } from './locale.js'

type NavigationBadges = Record<string, NavigationBadge | undefined>
const badgeKey: InjectionKey<(badges: NavigationBadges) => void> = Symbol('navigation-badges')
export function provideNavigationBadges(update:(badges:NavigationBadges)=>void) { provide(badgeKey,update) }
export const useNavigationBadges = () => inject(badgeKey)

export interface MenuShortcut {
  drawerSettings?: {title:string;icon:string;position:number}
  id:string; target:string; title:string; owner?:string; parent?:string; position?:number
  kind?:'link'|'group'|'heading'|'divider'; titleKey?:string; icon?:string
}
interface NavigationEditorContext {
  loadIcons?(): Promise<void>
  icons?:Readonly<Record<string,string>>
  componentFiles?: readonly string[]
  pages: ComputedRef<string[]>
  refresh():Promise<void>
}
const navigationKey: InjectionKey<NavigationEditorContext> = Symbol('navigation-editor')
export const useNavigationEditor = () => inject(navigationKey)
export function provideNavigationEditor(ctx:NavigationEditorContext) { provide(navigationKey,ctx) }

export interface ApplicationPlugin {
  id: string
  api: number
  pages?: Record<string,{view:Component; layout?:Component}>
  view: Component
  navigation(t: Translate, session: Session): Omit<NavigationApplication, 'id'>
}

// Page IDs are local to their owning plugin. Only keys from an installed,
// compatible application advertised by the current session can select a view.
export function useApplicationHost(installed: ApplicationPlugin[], session: Readonly<Ref<Session | null>>, t: Translate, shortcuts?: Readonly<Ref<MenuShortcut[] | undefined>>, browser?: Window, basePath = '/', standalone?: {icons?:Record<string,string>; gridView?:Component; views: NonNullable<ApplicationPlugin['pages']>; title:string; icon:string}) {
  const plugins = new Map<string, ApplicationPlugin>()
  for (const plugin of installed) {
    if (!/^[a-z][a-z0-9-]*$/.test(plugin.id) || !Number.isSafeInteger(plugin.api) || plugin.api < 1 || plugins.has(plugin.id)) {
      throw new Error('Invalid or duplicate application plugin: ' + plugin.id)
    }
    plugins.set(plugin.id, plugin)
  }
  const badges = ref<NavigationBadges>({})
  const base = '/' + basePath.split('/').filter(Boolean).join('/')
  const prefix = base === '/' ? '/' : base + '/'
  function pagePath(key: string) {
    const [app, ...parts] = key.split('/')
    const segments = parts.length === 1 ? parts[0].split('.') : parts
    return prefix + [app, ...segments].map(encodeURIComponent).join('/')
  }
  function locationSelection() {
    if (!browser) return ''
    const url = new URL(browser.location.href)
    const legacy = url.searchParams.get('page')
    if (legacy && (url.pathname === base || url.pathname === prefix || url.pathname === prefix + 'index.html')) return legacy
    return url.pathname.replace(/\/$/, '')
  }
  const selection = ref(locationSelection())
  const navigationGuard = createNavigationGuard()
  if (browser) guardHistory(browser, navigationGuard, () => { selection.value = locationSelection() })
  const catalog = computed(() => {
    const applications: NavigationApplication[] = [], unavailable: string[] = []
    const pages = new Map<string, { plugin: ApplicationPlugin; page: string; key: string; title: string; path?:string; drawer?:string }>()
    const user = session.value
    if (!user) return { applications, pages, unavailable }
    for (const entry of user.applications ?? []) {
      const plugin = plugins.get(entry.id)
      if (!plugin || plugin.api !== entry.api) { unavailable.push(entry.id); continue }
      const menu = plugin.navigation(t, user)
      const declared = user.pages?.[entry.id]
      const allowed = declared && new Set(declared.map(p=>p.id))
      const owner = plugin
      function scope(items: NavigationEntry[]): NavigationEntry[] {
        return items.filter(item => !allowed || item.type === 'header' || item.type === 'divider' || item.children?.length || allowed.has(item.id)).map(item => {
          if (item.type === 'header' || item.type === 'divider') return item
          const key = owner.id + '/' + item.id
          if (item.children?.length) return { ...item, id: key, children: scope(item.children) }
          if (!item.id || pages.has(key)) throw new Error('Invalid or duplicate plugin page: ' + key)
          const route = declared?.find(p => p.id === item.id)
          pages.set(key, { plugin: owner, page: route?.component ?? item.id, key, title:route?.customTitle ? route.title : item.title, path:route?.path })
          return { ...item, title:pages.get(key)!.title, id: key, badge:badges.value[key] ?? item.badge }
        })
      }
      const previousPageCount = pages.size
      const managed = !!user.pages && shortcuts?.value !== undefined && shortcuts.value.every(e=>e.kind)
      const items = managed ? [] : scope(menu.items)
      for (const page of declared ?? []) {
        const key = owner.id + '/' + page.id
        if (pages.has(key)) continue
        if (managed || (page.component && !page.builtin)) {
          pages.set(key,{plugin:owner,page:page.component ?? page.id,key,title:page.title,path:page.path})
        } else if (owner.pages?.[page.component ?? page.id]) items.push(...scope([{id:page.id,title:page.title}]))
      }
      if (pages.size > previousPageCount) applications.push({ ...menu, id: plugin.id, items })
    }
    if (standalone) {
      const items: NavigationEntry[] = []
      for (const route of user.pages?.['_frontend'] ?? []) {
        if (!route.component) continue
        const [target, override] = route.component.split('|')
        const grid = route.gridResource && target === 'grid:' + route.grid
        const file = grid ? override : route.component
        const view = file ? Object.hasOwn(standalone.views, file) && standalone.views[file].view : standalone.gridView
        if (!view) continue
        const plugin: ApplicationPlugin = {id:'_frontend', api:1, pages:standalone.views, view, navigation:()=>({title:standalone.title, icon:standalone.icon, items:[]})}
        const key = '_frontend/' + route.id
        pages.set(key, {plugin, page:route.component, key, title:route.title, path:route.path})
        items.push({id:key, title:route.title})
      }
      if (items.length) applications.push({id:'_frontend', title:standalone.title, icon:standalone.icon, items})
    }
    const configured = shortcuts?.value
    if (user.pages && configured && configured.every(e=>e.kind)) {
      // Only session-authorized frontend routes can become clickable entries.
      const granted = new Map(pages)
      const drawers = new Map(applications.map(app=>[app.id, app]))
      const settings = new Map(configured.filter(e => e.owner && e.drawerSettings).map(e => [e.owner!,e.drawerSettings!]))
      for (const owner of new Set(configured.map(e=>e.owner))) {
        if (!owner || drawers.has(owner)) continue
        const plugin=plugins.get(owner)
        if (owner.startsWith('_drawer-') && settings.has(owner)) {
          drawers.set(owner,{id:owner,title:settings.get(owner)!.title,icon:standalone?.icon || '',items:[]})
        } else if (owner === '_frontend' && standalone) {
          drawers.set(owner,{id:owner,title:standalone.title,icon:standalone.icon,items:[]})
        } else if (plugin) drawers.set(owner,{...plugin.navigation(t,user),id:owner,items:[]})
      }
      applications.length=0
      for(const [owner,app] of drawers){
        const entries=configured.filter(e=>e.owner===owner)
        const tree=(parent?:string):NavigationEntry[]=>{
          const items:NavigationEntry[]=[]
          for(const e of entries.filter(e=>e.parent===parent)){
            const key=owner+'/shortcut/'+e.id
            const title=t(e.titleKey,e.title)
            if(e.kind==='divider'){items.push({type:'divider',id:key});continue}
            if(e.kind==='heading'){items.push({type:'header',id:key,title});continue}
            const target=granted.get(e.target)
            const children=e.kind==='group' ? tree(e.id) : []
            if(!target && !children.length)continue
            if(target)pages.set(key,{...target,key,title,drawer:owner})
            items.push({id:key,title,icon:e.icon ? standalone?.icons?.[e.icon] : undefined,
              badge:badges.value[e.target],linkedGroup:e.kind==='group' && !!target, initiallyCollapsed:e.kind==='group',
              children:children.length ? children : undefined})
          }
          return items.filter((item,index)=>{
            if(item.type!=='header' && item.type!=='divider')return true
            for(let i=index+1;i<items.length;i++){
              if(items[i].type==='header' && item.type==='header')return false
              if(items[i].type!=='header' && items[i].type!=='divider')return item.type!=='divider' || index>0
            }
            return false
          })
        }
        const items=tree()
        const meta=settings.get(owner)
        if(items.length) applications.push({...app,title:meta?.title || app.title,icon:standalone?.icons?.[meta?.icon || ''] || app.icon,items})
      }
      applications.sort((a,b) => (settings.get(a.id)?.position ?? 100) - (settings.get(b.id)?.position ?? 100))
    } else {
      const registered = new Set(pages.keys())
      for (const entry of shortcuts?.value ?? []) {
        const match = pages.get(entry.target)
        if (!match || !registered.has(entry.target)) continue
        const app = applications.find(a => a.id === match.plugin.id)
        if (!app) continue
        const key = match.plugin.id + '/shortcut/' + entry.id
        app.items.push({id:key,title:entry.title})
        pages.set(key,{...match,key,path:match.path,title:entry.title})
      }
    }
    return { applications, pages, unavailable }
  })
  function routePath(key:string) {
    const path = catalog.value.pages.get(key)?.path
    return path ? prefix + path.slice(1) : pagePath(key)
  }
  const routes = computed(() => new Map([...catalog.value.pages.values()].filter(page=>!page.path || !page.key.includes('/shortcut/')).map(page => [routePath(page.key), page])))
  // Keep old built-in links working when an administrator renames their URL.
  const legacyPaths = computed(() => new Map([...catalog.value.pages.values()]
    .filter(page => page.path && page.key === page.plugin.id + '/' + page.page)
    .map(page => [pagePath(page.key), page])))
  function gridParent(path: string) {
    const suffix = path.match(/\/(?:create|(?:edit|details)\/[^/]+)$/)
    if (!suffix) return
    const parent = routes.value.get(path.slice(0, suffix.index))
    if (parent?.plugin.id === '_frontend' && parent.page.startsWith('grid:')) return parent
  }
  const selected = computed(() => catalog.value.pages.get(selection.value) ?? routes.value.get(selection.value) ?? legacyPaths.value.get(selection.value) ?? gridParent(selection.value))
  const current = computed(() => {
    const page = selected.value ?? catalog.value.pages.values().next().value
    if (!page || page.drawer) return page
    // Restore the drawer highlight when a bookmark resolves to the canonical route.
    for (const entry of catalog.value.pages.values()) {
      if (entry.drawer && entry.path === page.path && entry.plugin === page.plugin && entry.page === page.page) return entry
    }
    return page
  })
  function writeRoute(key: string, replace: boolean) {
    if (!browser) return
    const url = new URL(browser.location.href)
    url.pathname = routePath(key)
    url.searchParams.delete('page')
    if (replace) browser.history.replaceState(browser.history.state, '', url)
    else pushRoute(browser, url)
  }
  if (browser) watchEffect(() => {
    const page = selected.value
    if (page && ((selection.value === page.key && new URL(browser.location.href).searchParams.has('page')) || (legacyPaths.value.get(selection.value) === page && routePath(page.key) !== selection.value))) {
      writeRoute(page.key, true)
      selection.value = routePath(page.key)
    }
  }, { flush: 'sync' })
  function go(key: string) {
    if (!catalog.value.pages.has(key)) return
    if (key === selected.value?.key && (!browser || browser.location.pathname === routePath(key))) return
    writeRoute(key, false)
    selection.value = browser && !key.includes('/shortcut/') ? routePath(key) : key
    if (browser && !key.includes('/shortcut/') && selected.value?.page.startsWith('grid:')) browser.dispatchEvent(new Event('popstate'))
  }
  function select(key: string) {
    if (catalog.value.pages.has(key)) navigationGuard.request(() => go(key))
  }
  function selectLocal(page: string) { if (current.value) select(current.value.plugin.id + '/' + page) }
  return {
    pageKeys:computed(() => [...catalog.value.pages.keys()].filter(k => !k.includes('/shortcut/'))),
    applications: computed(() => catalog.value.applications), unavailable: computed(() => catalog.value.unavailable),
    setBadges(values:NavigationBadges) {
      const owner=current.value?.plugin.id
      if (owner) for (const [page,badge] of Object.entries(values)) badges.value[owner+'/'+page]=badge
    },
    current, select, selectLocal, navigationGuard, reset: () => { navigationGuard.open.value = false; selection.value = locationSelection(); badges.value={} }
  }
}

export interface ApplicationViewProps { application?: string; page: string; client: Client; session: Session }
