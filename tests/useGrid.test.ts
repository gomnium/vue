import test from 'node:test'
import assert from 'node:assert/strict'
import { effectScope } from 'vue'
import { useGrid } from '../src/useGrid.ts'
import { arrayGridSource } from '../src/arrayGridSource.ts'
import type { GridPage } from '../src/types.js'

test('switching a source cancels stale reads and resets the schema, page and query', async () => {
  const source = (id: string) => arrayGridSource({
    id, fields: [{id:'name',type:'string'}], rows: () => [{values:{name:id}}]
  })
  const old = source('old')
  const stalePage = await old.query({})
  let finish!: (data: GridPage) => void
  let signal: AbortSignal | undefined
  const scope = effectScope()
  const grid = scope.run(() => useGrid(old))!
  await grid.load()
  old.query = (_, request) => new Promise(resolve => { signal = request; finish = resolve })
  const stale = grid.load({ q: 'old' })
  grid.replaceSource(source('new'))
  assert.equal(signal?.aborted, true)
  assert.deepEqual(grid.query.value, {})
  await grid.load()
  finish(stalePage)
  await stale
  assert.equal(grid.schema.value?.grid.id, 'new')
  assert.equal(grid.page.value?.rows[0].values.name, 'new')
  scope.stop()
})
