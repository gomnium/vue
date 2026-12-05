import test from 'node:test'
import assert from 'node:assert/strict'
import { displayFieldValue, formFields, initialDraft, projectAssignments, writeBody, type EditMode, type GridField, type GridSchema, type Values } from '../src/core.ts'

function project(fields: GridField[], record: Values, mode: EditMode = 'update', supported = true) {
  const schema = { fields } as GridSchema
  return projectAssignments({ mode, schema, record, fields: formFields(schema, mode, record) }, () => supported)
}

const scalar: GridField = {
  id: 'section_id', type: 'integer', nullable: true, views: { detail: true, create: true, update: true }
}
const section: GridField = {
  id: 'section', label: 'Section', type: 'relation', readOnly: true, roleRequired: { create: true }, views: { detail: true },
  relation: { valueType: 'integer', optionsRoute: 'sections.list',
    assignment: { input: 'section_id', valueField: 'ref', labelField: 'title', create: true, update: true } }
}
const tags: GridField = {
  id: 'tags', type: 'relation', readOnly: true, views: { detail: true },
  relation: { multiple: true, valueType: 'string', optionsRoute: 'tags.list',
    assignment: { input: 'codes', valueField: 'code', labelField: 'text', create: true, update: true } }
}

test('single assignments use projected labels and mirror scalar and relationship requirements', () => {
  const record = { section_id: 7, section: { ref: 7, title: 'East' } }
  const updated = project([scalar, section], record)
  assert.deepEqual(updated.fields.map(f => f.id), ['section_id'])
  assert.deepEqual(updated.fields[0].selections, [{ value: 7, label: 'East' }])
  assert.equal(updated.fields[0].label, 'Section')
  assert.equal(updated.fields[0].nullable, true)
  assert.deepEqual(writeBody(updated.fields, updated.record, { section_id: null }, 'update'), { section_id: null })
  assert.equal(project([scalar, section], {}, 'create').fields[0].required, true)
  assert.equal(project([{ ...scalar, required: true }, section], record).fields[0].required, true)
  assert.deepEqual(project([scalar, section], { section: null, section_id: null }).fields[0].selections, [])
  for (const form of [
    project([scalar, section], { ...record, section_id: 8 }),
    project([scalar, section], { section: { ref: Number.MAX_SAFE_INTEGER + 1, title: 'East' } }),
    project([{ ...scalar, readOnly: true }, section], record),
    project([scalar, section], record, 'update', false)
  ]) {
    assert.deepEqual(form.fields.map(f => f.id), ['section'])
    assert.deepEqual(writeBody(form.fields, record, { section_id: 99, section: 'west' }, 'update'), {})
  }
})

test('multi assignments distinguish a deliberate clear from incomplete, malformed or unauthorized data', () => {
  const items = [{ code: 'X', text: 'Example' }]
  const data = { items, total: 1, hasMore: false }
  const form = project([tags], { tags: data })
  const initial = initialDraft(form.fields, form.record)
  assert.deepEqual(initial, { codes: ['X'] })
  assert.equal(displayFieldValue(tags, { ...data, hasMore: true }), 'Example …')
  assert.deepEqual(writeBody(form.fields, initial, initial, 'update'), {})
  assert.deepEqual(writeBody(form.fields, initial, { codes: [] }, 'update'), { codes: [] })
  assert.deepEqual(project([tags], {}, 'create').record.codes, [])
  for (const subset of [undefined, null, items, { items }, { ...data, hasMore: true },
    { ...data, total: 9 }, { items: [...items, ...items], hasMore: false }, { ...data, items: [{ code: 'X' }] }]) {
    const projected = project([tags], { tags: subset })
    assert.deepEqual(writeBody(projected.fields, projected.record, { codes: [], tags: [] }, 'update'), {})
  }
  const denied = structuredClone(tags)
  denied.relation!.assignment!.update = false
  assert.equal(project([denied], { tags: data }).fields[0].readOnly, true)
})
