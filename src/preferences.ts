import { computed, inject, shallowRef, type App, type InjectionKey } from 'vue'
import { useGomniumLocale } from './locale.js'
import { dateFormatter } from './dates.js'
export { dateFormatter } from './dates.js'
import type { DateFormat, Preferences } from './types.js'

export const dateFormats: readonly DateFormat[] = ['locale', 'dd.MM.yyyy', 'yyyy-MM-dd', 'dd/MM/yyyy', 'MM/dd/yyyy']
export function createGomniumPreferences() {
  const values = shallowRef<Preferences>({language:'', dateFormat:'locale'})
  const service = { values: computed(() => values.value), apply: (next?: Preferences) => {
    values.value = { language: next?.language || '', dateFormat: dateFormats.includes(next?.dateFormat as DateFormat) ? next!.dateFormat : 'locale' }
  } }
  return {...service, install(app: App) { app.provide(preferencesKey, service) }}
}
const preferencesKey: InjectionKey<Omit<ReturnType<typeof createGomniumPreferences>, 'install'>> = Symbol('gomnium.preferences')
export const useGomniumPreferences = () => inject(preferencesKey, null)

export function useGomniumDateFormat() {
  const preferences=useGomniumPreferences(),locale=useGomniumLocale()
  const formatter=computed(()=>dateFormatter(locale?.language.value,preferences?.values.value.dateFormat))
  return (value:unknown,type:'date'|'datetime')=>formatter.value(value,type)
}
