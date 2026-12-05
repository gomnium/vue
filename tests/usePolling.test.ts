import test from 'node:test'
import assert from 'node:assert/strict'
import { createRenderer, nextTick, ref } from 'vue'
import { usePolling } from '../src/usePolling.ts'

// This renderless component exercises the ordinary Vue mount and dispose hooks.
const noop = () => {}
const renderer = createRenderer({
  patchProp: noop, insert: noop, remove: noop, setText: noop, setElementText: noop,
  createElement: () => ({}), createText: () => ({}), createComment: () => ({}),
  parentNode: () => null, nextSibling: () => null
})

test('polling respects visibility, pause and in-flight reads; manual refresh cancels stale work', async t => {
  const doc = Object.assign(new EventTarget(), { hidden: false })
  Object.defineProperty(globalThis, 'document', { value: doc, configurable: true })
  const active = ref(true), paused = ref(false)
  const signals: AbortSignal[] = []
  let polling!: ReturnType<typeof usePolling>
  const app = renderer.createApp({
    setup() {
      polling = usePolling(({signal}) => {
        signals.push(signal)
        return new Promise<void>(resolve => signal.addEventListener('abort', () => resolve()))
      }, { interval: 10000, active: () => active.value, paused: () => paused.value })
      return () => null
    }
  })
  t.after(() => { Reflect.deleteProperty(globalThis, 'document') })
  app.mount({})
  const tick = () => doc.dispatchEvent(new Event('visibilitychange'))
  try {
    tick()
    assert.equal(signals.length, 1)
    void polling.refresh()
    assert.equal(signals[0].aborted, true)
    active.value = false
    await nextTick()
    assert.equal(signals[1].aborted, true)
    doc.hidden = true
    active.value = true
    await nextTick()
    paused.value = true
    doc.hidden = false
    tick()
    assert.equal(signals.length, 2)
    paused.value = false
    tick()
    assert.equal(signals.length, 3)
  } finally { app.unmount() }
  tick()
  await polling.refresh()
  assert.equal(signals.length, 3)
  assert.equal(signals[2].aborted, true)
})
