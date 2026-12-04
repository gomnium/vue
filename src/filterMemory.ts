import { getCurrentInstance, inject, provide, type App, type InjectionKey } from 'vue'
import type { QuickFilterInput } from './quickFilters.js'

type Entries = Map<string, Record<string, QuickFilterInput>>
const memoryKey: InjectionKey<{ entries: Entries; view: () => string }> = Symbol('grid filter memory')
const appEntries = new WeakMap<App, Entries>()

export function provideFilterMemory(view: () => string) {
  provide(memoryKey, { entries: new Map(), view })
}

export function useFilterMemory() {
  const scoped = inject(memoryKey, null)
  if (scoped) return scoped
  const app = getCurrentInstance()!.appContext.app
  let entries = appEntries.get(app)
  if (!entries) appEntries.set(app, entries = new Map())
  return { entries, view: () => typeof location === 'undefined' ? '' : location.pathname + location.search + location.hash }
}
