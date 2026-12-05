import { computed, inject, onScopeDispose, provide, shallowRef, type InjectionKey } from 'vue'

type Draft = { dirty: () => boolean; busy: () => boolean }
export type NavigationGuard = ReturnType<typeof createNavigationGuard>
const guardKey: InjectionKey<NavigationGuard> = Symbol('navigation-guard')

/** Register a draft for as long as its editor is mounted. */
export function useUnsavedChanges(dirty: () => boolean, busy = () => false) {
  const guard = inject(guardKey, null)
  if (guard) onScopeDispose(guard.register({ dirty, busy }))
}

/** Guard transitions inside a view, such as switching the record being edited. */
export function useNavigationRequest() {
  return inject(guardKey, null)?.request ?? ((leave: () => void) => leave())
}

export function createNavigationGuard() {
  const drafts = new Set<Draft>()
  const pending = shallowRef<(() => void) | null>(null)
  const busy = () => Array.from(drafts).some(draft => draft.busy())
  const dirty = () => Array.from(drafts).some(draft => draft.dirty())
  const open = computed({
    get: () => pending.value !== null,
    set: (value: boolean) => { if (!value) pending.value = null }
  })
  // A layout can emit a select handled synchronously by the same host.
  let leaving = false
  function request(leave: () => void) {
    if (pending.value || busy()) return
    if (!leaving && dirty()) pending.value = leave
    else leave()
  }
  function discard() {
    const leave = pending.value
    pending.value = null
    if (busy() || !leave) return
    leaving = true
    try { leave() } finally { leaving = false }
  }
  function register(draft: Draft) {
    drafts.add(draft)
    return () => { drafts.delete(draft) }
  }
  return { open, request, discard, register, blocked: () => !leaving && (busy() || dirty()) }
}

export function provideNavigationGuard(guard = createNavigationGuard()) {
  provide(guardKey, guard)
  onScopeDispose(() => { guard.open.value = false })
  return guard
}

// Mark entries we create so Back and Forward can be undone without replacing
// an entry or losing forward history. Preserve unrelated host state.
const stepKey = '__gomniumStep'
const step = (browser: Window) => {
  const value = browser.history.state?.[stepKey]
  return Number.isSafeInteger(value) ? value as number : undefined
}
const pushed = 'gomnium:history-push'
export function pushRoute(browser: Window, path: string | URL) {
  const history = browser.history
  if (step(browser) === undefined) {
    history.replaceState?.({ ...history.state, [stepKey]: 0 }, '', browser.location.href)
  }
  history.pushState({ ...history.state, [stepKey]: (step(browser) ?? 0) + 1 }, '', path)
  browser.dispatchEvent(new Event(pushed))
}

/** Observe the host and Grid's same-document history. Wait for the compensating
 * traversal before opening a prompt. Child popstate listeners never see a
 * blocked traversal, so they cannot close or reload a live editor. */
export function guardHistory(browser: Window, guard: NavigationGuard, restore: () => void) {
  let current = step(browser)
  let attempting: number | undefined
  let accepted: number | undefined
  function track() { current = step(browser) }
  function pop(event: Event) {
    const next = step(browser)
    if (next !== undefined && current !== undefined) {
      if (attempting !== undefined) {
        event.stopImmediatePropagation()
        if (next !== current) {
          browser.history.go(current - next)
          return
        }
        const destination = attempting
        attempting = undefined
        guard.request(() => {
          accepted = destination
          browser.history.go(destination - next)
        })
        return
      }
      if (next !== current && next !== accepted && guard.blocked()) {
        event.stopImmediatePropagation()
        attempting = next
        browser.history.go(current - next)
        return
      }
    }
    accepted = undefined
    track()
    restore()
  }
  function unload(event: BeforeUnloadEvent) {
    if (guard.blocked()) {
      event.preventDefault()
      event.returnValue = true
    }
  }
  browser.addEventListener('popstate', pop, true)
  browser.addEventListener('beforeunload', unload)
  browser.addEventListener(pushed, track)
  onScopeDispose(() => {
    browser.removeEventListener('popstate', pop, true)
    browser.removeEventListener('beforeunload', unload)
    browser.removeEventListener(pushed, track)
  })
}
