import { computed, ref, provide, inject, type InjectionKey, type ComputedRef, type Component, type Ref } from 'vue'
import type { Client, NavigationBadge, NavigationApplication, NavigationEntry, Session } from './types.js'
import type { Translate } from './locale.js'

type NavigationBadges = Record<string, NavigationBadge | undefined>
const badgeKey: InjectionKey<(badges: NavigationBadges) => void> = Symbol('navigation-badges')
export function provideNavigationBadges(update:(badges:NavigationBadges)=>void) { provide(badgeKey,update) }
export const useNavigationBadges = () => inject(badgeKey)

export interface MenuShortcut { id:string; target:string; title:string }
interface NavigationEditorContext {
  pages: ComputedRef<string[]>
  refresh():Promise<void>
}
const navigationKey: InjectionKey<NavigationEditorContext> = Symbol('navigation-editor')
export const useNavigationEditor = () => inject(navigationKey)
export function provideNavigationEditor(ctx:NavigationEditorContext) { provide(navigationKey,ctx) }

export interface ApplicationPlugin {
  id: string
  api: number
  view: Component
  navigation(t: Translate, session: Session): Omit<NavigationApplication, 'id'>
}

// Page IDs are local to their owning plugin. Only keys from an installed,
// compatible application advertised by the current session can select a view.
export function useApplicationHost(installed: ApplicationPlugin[], session: Readonly<Ref<Session | null>>, t: Translate, shortcuts?: Readonly<Ref<MenuShortcut[]>>) {
  const plugins = new Map<string, ApplicationPlugin>()
  for (const plugin of installed) {
    if (!/^[a-z][a-z0-9-]*$/.test(plugin.id) || !Number.isSafeInteger(plugin.api) || plugin.api < 1 || plugins.has(plugin.id)) {
      throw new Error('Invalid or duplicate application plugin: ' + plugin.id)
    }
    plugins.set(plugin.id, plugin)
  }
  const badges = ref<NavigationBadges>({})
  const selection = ref('')
  const catalog = computed(() => {
    const applications: NavigationApplication[] = [], unavailable: string[] = []
    const pages = new Map<string, { plugin: ApplicationPlugin; page: string; key: string }>()
    const user = session.value
    if (!user) return { applications, pages, unavailable }
    for (const entry of user.applications ?? []) {
      const plugin = plugins.get(entry.id)
      if (!plugin || plugin.api !== entry.api) { unavailable.push(entry.id); continue }
      const menu = plugin.navigation(t, user)
      const owner = plugin
      function scope(items: NavigationEntry[]): NavigationEntry[] {
        return items.map(item => {
          if (item.type === 'header' || item.type === 'divider') return item
          const key = owner.id + '/' + item.id
          if (item.children?.length) return { ...item, id: key, children: scope(item.children) }
          if (!item.id || pages.has(key)) throw new Error('Invalid or duplicate plugin page: ' + key)
          pages.set(key, { plugin: owner, page: item.id, key })
          return { ...item, id: key, badge:badges.value[key] ?? item.badge }
        })
      }
      const previousPageCount = pages.size
      const items = scope(menu.items)
      if (pages.size > previousPageCount) applications.push({ ...menu, id: plugin.id, items })
    }
    const registered = new Set(pages.keys())
    for (const entry of shortcuts?.value ?? []) {
      const match = pages.get(entry.target)
      if (!match || !registered.has(entry.target)) continue
      const app = applications.find(a => a.id === match.plugin.id)
      if (!app) continue
      const key = match.plugin.id + '/shortcut/' + entry.id
      app.items.push({id:key,title:entry.title})
      pages.set(key,{...match,key})
    }
    return { applications, pages, unavailable }
  })
  const current = computed(() => catalog.value.pages.get(selection.value) ?? catalog.value.pages.values().next().value)
  function select(key: string) { if (catalog.value.pages.has(key)) selection.value = key }
  function selectLocal(page: string) { if (current.value) select(current.value.plugin.id + '/' + page) }
  return {
    pageKeys:computed(() => [...catalog.value.pages.keys()].filter(k => !k.includes('/shortcut/'))),
    applications: computed(() => catalog.value.applications), unavailable: computed(() => catalog.value.unavailable),
    setBadges(values:NavigationBadges) {
      const owner=current.value?.plugin.id
      if (owner) for (const [page,badge] of Object.entries(values)) badges.value[owner+'/'+page]=badge
    },
    current, select, selectLocal, reset: () => { selection.value = ''; badges.value={} }
  }
}

export interface ApplicationViewProps { page: string; client: Client; session: Session }
