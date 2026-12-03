import { computed, inject, ref, shallowRef, type App, type InjectionKey } from 'vue'

type Data = Record<string, string | number | boolean>
export type Translate = (key: string | undefined, fallback?: string, data?: Data) => string
interface Language { tag: string; name: string }
interface Publication {
  manifest: { revision: string }
  catalog: { language: string; languages: Language[] }
  translate: (key: string, data?: Data) => string
}
export type PublicationLoader = (base: URL, select: string | ((tags: string[], fallback: string) => string),
  options: { signal: AbortSignal; previousRevision?: string }) => Promise<Publication>

export function matchLanguage(tags: string[], preferences: readonly string[], fallback: string) {
  const offered = tags.map(tag => new Intl.Locale(tag))
  for (const preference of preferences) {
    let wanted: Intl.Locale
    try { wanted = new Intl.Locale(preference) } catch { continue }
    const same = offered.filter(lang => lang.language === wanted.language)
    const match = same.find(lang => lang.baseName === wanted.baseName)
      ?? same.find(lang => lang.baseName === wanted.language)
      ?? same.find(lang => lang.maximize().script === wanted.maximize().script)
      ?? same[0]
    if (match) return match.toString()
  }
  return fallback
}
const fallbackText: Translate = (key, text = key ?? '', data) =>
  text.replace(/\{\{\.(\w+)\}\}/g, (token, name: string) => String(data?.[name] ?? token))

export function createGomniumLocale(load: PublicationLoader, base: URL, storageKey = 'gomnium.language',
  translateDefault?: Publication['translate']) {
  const installed = shallowRef<Publication>()
  const busy = ref(false), error = ref(false)
  let request: AbortController | undefined
  async function select(tag?: string, remember = true) {
    request?.abort()
    const current = new AbortController()
    request = current
    busy.value = true
    error.value = false
    try {
      let saved: string | null = null
      try { if (remember) saved = localStorage.getItem(storageKey) } catch { /* storage is optional */ }
      const preferences = [...(saved ? [saved] : []), ...navigator.languages]
      const selection = tag && remember ? tag : (tags: string[], fallback: string) =>
        matchLanguage(tags, tag ? [tag, ...preferences] : preferences, fallback)
      const next = await load(base, selection, {
        signal: current.signal, previousRevision: installed.value?.manifest.revision
      })
      if (current.signal.aborted) return
      installed.value = next
      document.documentElement.lang = next.catalog.language
      if (tag && remember) {
        try { localStorage.setItem(storageKey, next.catalog.language) } catch { /* private browsing */ }
      }
    } catch {
      if (!current.signal.aborted) error.value = true
    } finally {
      if (!current.signal.aborted) busy.value = false
    }
  }
  const t: Translate = (key, fallback, data) => {
    const result = key && installed.value?.translate(key, data)
    if (result && result !== key) return result
    const source = key && translateDefault?.(key, data)
    return source && source !== key ? source : fallbackText(key, fallback, data)
  }
  const service = { t, select, busy, error, language: computed(() => installed.value?.catalog.language),
    languages: computed(() => installed.value?.catalog.languages ?? []) }
  return { ...service, install(app: App) { app.provide(localeKey, service) } }
}
type LocaleService = Omit<ReturnType<typeof createGomniumLocale>, 'install'>
const localeKey: InjectionKey<LocaleService> = Symbol('gomnium.locale')
export const useGomniumLocale = () => inject(localeKey, null)
export const useTranslate = (): Translate => useGomniumLocale()?.t ?? fallbackText
