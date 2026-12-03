import { computed, inject, shallowRef, type App, type InjectionKey } from 'vue'

interface Toast {
  id: number
  kind: 'success' | 'error'
  text: string
}

export function createGomniumNotifications() {
  const pending = shallowRef<Toast[]>([])
  let nextId = 0
  function show(kind: Toast['kind'], text: string) {
    if (!text || pending.value.some(item => item.kind === kind && item.text === text)) return
    pending.value = [...pending.value, { id: ++nextId, kind, text }]
  }
  const service = {
    current: computed(() => pending.value[0]),
    success: (text: string) => show('success', text),
    error: (text: string) => show('error', text),
    dismiss: (id: number) => { pending.value = pending.value.filter(item => item.id !== id) },
    clear: () => { pending.value = [] },
  }
  return { ...service, install(app: App) { app.provide(notificationsKey, service) } }
}

const notificationsKey: InjectionKey<Omit<ReturnType<typeof createGomniumNotifications>, 'install'>> = Symbol('gomnium.notifications')
export const useGomniumNotifications = () => inject(notificationsKey, null)
