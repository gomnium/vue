import assert from 'node:assert/strict'
import test from 'node:test'
import { arrayGridSource } from '../src/arrayGridSource.ts'

test('route type and path quick filters apply before pagination', async () => {
  const source = arrayGridSource({
    id:'routes',
    fields:[{id:'type', type:'string'},{id:'path',type:'string'}],
    quickFilters:{type:['Backend','Frontend'], path:'text'},
    rows:() => Array.from({length:30}, (_, i) => ({
      key:String(i), values:{type:i % 2 ? 'Frontend' : 'Backend', path:'/accounts/'+i}
    }))
  })
  const filters = {and:[
    {field:'type', operator:'eq', value:'Backend'},
    {field:'path', operator:'containsFold', value:'ACCOUNTS'}
  ]}
  const page = await source.query({page:2,pageSize:10,filters})
  assert.equal(page.pagination.totalRows,15)
  assert.deepEqual(page.rows.map(r => r.key), ['20','22','24','26','28'])
  assert.equal((await source.query({})).pagination.totalRows,30)
})
