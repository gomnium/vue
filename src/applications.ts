import { computed, ref, type Component, type Ref } from 'vue'
import type { Client, NavigationApplication, NavigationEntry, Session } from './types.js'
import type { Translate } from './locale.js'

export interface ApplicationPlugin {
  id: string
  api: number
  view: Component
  navigation(t: Translate, session: Session): Omit<NavigationApplication, 'id'>
}

// Page IDs are local to their owning plugin. Only keys from an installed,
// compatible application advertised by the current session can select a view.
export function useApplicationHost(installed: ApplicationPlugin[], session: Readonly<Ref<Session | null>>, t: Translate) {
  const plugins = new Map<string, ApplicationPlugin>()
  for (const plugin of installed) {
    if (!/^[a-z][a-z0-9-]*$/.test(plugin.id) || !Number.isSafeInteger(plugin.api) || plugin.api < 1 || plugins.has(plugin.id)) {
      throw new Error('Invalid or duplicate application plugin: ' + plugin.id)
    }
    plugins.set(plugin.id, plugin)
  }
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
          return { ...item, id: key }
        })
      }
      const previousPageCount = pages.size
      const items = scope(menu.items)
      if (pages.size > previousPageCount) applications.push({ ...menu, id: plugin.id, items })
    }
    return { applications, pages, unavailable }
  })
  const current = computed(() => catalog.value.pages.get(selection.value) ?? catalog.value.pages.values().next().value)
  function select(key: string) { if (catalog.value.pages.has(key)) selection.value = key }
  function selectLocal(page: string) { if (current.value) select(current.value.plugin.id + '/' + page) }
  return {
    applications: computed(() => catalog.value.applications), unavailable: computed(() => catalog.value.unavailable),
    current, select, selectLocal, reset: () => { selection.value = '' }
  }
}

export interface ApplicationViewProps { page: string; client: Client; session: Session }
