import { onMounted, onScopeDispose, shallowRef, watch } from 'vue'

/** Poll a read while the view is visible. Check signal.aborted before committing the result. */
export function usePolling(read: (request: { signal: AbortSignal }) => Promise<void> | void,
  options: { interval: number; active?: () => boolean; paused?: () => boolean }) {
  if (!Number.isFinite(options.interval) || options.interval <= 0) throw new Error('Invalid polling interval')
  let pending: AbortController | undefined
  let disposed = false
  const error = shallowRef<unknown>()
  async function refresh() {
    if (disposed || document.hidden || options.paused?.()) return
    pending?.abort()
    const request = new AbortController()
    pending = request
    error.value = undefined
    try { await read({ signal: request.signal }) }
    catch (cause) { if (!request.signal.aborted) error.value = cause }
    finally { if (pending === request) pending = undefined }
  }
  onMounted(() => {
    watch(() => options.active?.() ?? true, (active, _, cleanup) => {
      if (!active) return
      const tick = () => { if (!pending) void refresh() }
      const timer = setInterval(tick, options.interval)
      document.addEventListener('visibilitychange', tick)
      cleanup(() => {
        clearInterval(timer)
        document.removeEventListener('visibilitychange', tick)
        pending?.abort()
        pending = undefined
      })
      tick()
    }, { immediate: true })
  })
  onScopeDispose(() => {
    disposed = true
    pending?.abort()
  })
  return { refresh, error }
}
