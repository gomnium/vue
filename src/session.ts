import { ref, shallowRef } from 'vue'
import type { MenuShortcut } from './applications.js'
import { ApiError, createClient } from './core.ts'
import type { ClientOptions, Preferences, Session } from './types.js'

export interface ApplicationSessionOptions {
  client?: Pick<ClientOptions, 'fetch' | 'auth'>
  menuPath?: string
  preferencesPath?: string
  applyPreferences?: (preferences?: Preferences, signedIn?: boolean) => void
  onMenu?: (entries: MenuShortcut[]) => void | Promise<void>
  onReset?: () => void
  onError?: (error: unknown, retry: () => Promise<void>) => void
}

// Each sign-in owns its outstanding reads, preference saves and 401 callbacks.
// Menus are optional. Hosts select endpoints, branding and presentation.
export function useApplicationSession(options: ApplicationSessionOptions = {}) {
  const session = shallowRef<Session | null>(null)
  const shortcuts = shallowRef<MenuShortcut[]>()
  const restoring = ref(true), signingOut = ref(false)
  let epoch = 0, menuRequest = 0, profileRequest = 0
  const client = createClient({ ...options.client, sessionEpoch: () => epoch, onUnauthorized: clear })
  function clear() {
    epoch++
    const previous = session.value
    session.value = null
    shortcuts.value = undefined
    restoring.value = signingOut.value = false
    if (previous) {
      options.onReset?.()
      options.applyPreferences?.(undefined, false)
    }
  }
  async function refreshMenu() {
    if (!session.value || !options.menuPath) return
    const active = epoch, request = ++menuRequest
    try {
      const entries = await client.request<MenuShortcut[]>(options.menuPath)
      if (epoch !== active || request !== menuRequest) return
      shortcuts.value = entries
      await options.onMenu?.(entries)
    } catch (error) {
      if (epoch !== active || request !== menuRequest) return
      if (error instanceof ApiError && error.status === 404) shortcuts.value = undefined
      else options.onError?.(error, refreshMenu)
    }
  }
  function signedIn(value: Session) {
    if (session.value) clear()
    epoch++
    session.value = value
    restoring.value = signingOut.value = false
    options.applyPreferences?.(value.preferences, true)
    void refreshMenu()
  }
  async function restore() {
    const active = epoch
    restoring.value = true
    try {
      const me = await client.me()
      if (active === epoch) signedIn(me)
    } catch (error) {
      if (active === epoch) options.onError?.(error, restore)
    } finally {
      if (active === epoch) restoring.value = false
    }
  }
  async function logout() {
    if (!session.value || signingOut.value) return
    const active = epoch
    signingOut.value = true
    try {
      await client.logout()
      if (active === epoch) clear()
    } catch (error) {
      if (active === epoch) options.onError?.(error, logout)
    } finally {
      if (active === epoch) signingOut.value = false
    }
  }
  async function refresh() {
    const owner = session.value
    if (!owner) return
    const me = await client.me()
    if (owner !== session.value) return
    if (owner.user.id !== me.user.id) return signedIn(me)
    session.value = me
    await refreshMenu()
  }
  async function savePreferences(value: Preferences) {
    if (!session.value || !options.preferencesPath) throw new Error('Preferences unavailable')
    const active = epoch, request = ++profileRequest
    await client.request(options.preferencesPath, { method: 'PUT', body: value })
    if (!session.value || active !== epoch || request !== profileRequest) return
    session.value = { ...session.value, preferences: value }
    options.applyPreferences?.(value, true)
  }
  return { client, session, shortcuts, restoring, signingOut, signedIn, restore, refresh, savePreferences, logout }
}
