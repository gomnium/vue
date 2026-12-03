import assert from 'node:assert/strict'
import test from 'node:test'
import { dateFormatter } from '../src/dates.ts'
import { createGomniumNotifications } from '../src/notifications.ts'

test('calendar dates use each chosen layout without shifting the day', () => {
  for (const [format, result] of [
    ['dd.MM.yyyy', '05.12.2026'], ['yyyy-MM-dd', '2026-12-05'],
    ['dd/MM/yyyy', '05/12/2026'], ['MM/dd/yyyy', '12/05/2026']
  ] as const) {
    const render = dateFormatter('en-US', format)
    assert.equal(render('2026-12-05', 'date'), result)
    assert.equal(render(null, 'date'), '—')
    assert.equal(render('unavailable', 'datetime'), 'unavailable')
  }
  const instant = new Date(2026, 11, 5, 23, 45)
  assert.match(dateFormatter('en-GB', 'dd.MM.yyyy')(instant.toISOString(), 'datetime'), /^05\.12\.2026 23:45$/)
})

test('notifications queue feedback, dismiss by id and isolate application instances', () => {
  const a = createGomniumNotifications(), b = createGomniumNotifications()
  a.success('Saved'); a.success('Saved'); a.error('Denied')
  const first = a.current.value
  assert.equal(first?.kind, 'success')
  a.dismiss(first!.id)
  assert.equal(a.current.value?.kind, 'error')
  a.dismiss(first!.id)
  assert.equal(a.current.value?.text, 'Denied')
  assert.equal(b.current.value, undefined)
  a.clear()
  assert.equal(a.current.value, undefined)
})
