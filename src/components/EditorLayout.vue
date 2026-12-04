<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { VBtn, VMenu, VList, VListItem, VSelect, VTextField } from 'vuetify/components'
import type { GridField } from '../types.js'
import { useTranslate } from '../locale.js'

import GomniumConfirmDialog from './GomniumConfirmDialog.vue'

type Group = { name: string; columns: number; ids: string[] }
const props = defineProps<{ enabled?: boolean; fields: GridField[]; storageKey?: string }>()
const t = useTranslate()
const groups = ref<Group[]>([])
const editing = defineModel<boolean>('arranging', {default:false})
const confirmReset = ref(false)
const surface = ref<HTMLElement>()
let stopDrag: (() => void) | undefined
onBeforeUnmount(() => stopDrag?.())
let nextKey = 0
const keys = new WeakMap<Group, number>()
function groupKey(group: Group) {
  if (!keys.has(group)) keys.set(group, ++nextKey)
  return keys.get(group)!
}
function moveGroup(group: Group, index: number) {
  const from = groups.value.indexOf(group)
  if (from < 0 || index < 0 || index >= groups.value.length || from === index) return
  groups.value.splice(from, 1)
  groups.value.splice(index, 0, group)
}
function startDrag(event: PointerEvent, group: Group, field?: string) {
  if (event.button !== 0 || !event.isPrimary || stopDrag) return
  const handle = event.currentTarget as HTMLElement
  const element = handle.closest<HTMLElement>(field ? '.gm-field-tile' : 'fieldset')
  if (!element || !surface.value) return
  const pointer = event.pointerId
  const x = event.clientX
  const y = event.clientY
  let moving = false

  function track(e: PointerEvent) {
    if (e.pointerId !== pointer || !element) return
    const dx = e.clientX - x
    const dy = e.clientY - y
    if (!moving && Math.hypot(dx, dy) < 4) return
    moving = true
    element.classList.add('gm-moving')
    element.style.transform = `translate(${dx}px, ${dy}px)`
  }
  function release(e: PointerEvent) {
    if (e.pointerId !== pointer) return
    const hit = document.elementFromPoint(e.clientX, e.clientY)
    const box = hit?.closest<HTMLElement>('[data-gm-group]')
    const target = box && surface.value?.contains(box) ? groups.value[Number(box.dataset.gmGroup)] : undefined
    cleanup()
    if (!moving || !target) return
    if (field) move(field, target, hit?.closest<HTMLElement>('[data-gm-field]')?.dataset.gmField)
    else moveGroup(group, groups.value.indexOf(target))
  }
  function cleanup() {
    handle.removeEventListener('pointermove', track)
    handle.removeEventListener('pointerup', release)
    handle.removeEventListener('lostpointercapture', cleanup)
    handle.removeEventListener('pointercancel', cleanup)
    if (handle.hasPointerCapture(pointer)) handle.releasePointerCapture(pointer)
    element?.classList.remove('gm-moving')
    element?.style.removeProperty('transform')
    stopDrag = undefined
  }
  event.preventDefault()
  handle.setPointerCapture(pointer)
  stopDrag = cleanup
  handle.addEventListener('pointermove', track)
  handle.addEventListener('pointerup', release)
  handle.addEventListener('lostpointercapture', cleanup)
  handle.addEventListener('pointercancel', cleanup)
}
const byId = computed(() => new Map(props.fields.map(f => [f.id, f])))
const key = computed(() => props.storageKey && 'gomnium.editor.layout.v1.' + props.storageKey)

function reconcile(saved: unknown) {
  const available = new Set(byId.value.keys())
  const result: Group[] = []
  if (Array.isArray(saved)) for (const group of saved) {
    if (!group || typeof group.name !== 'string' || !Array.isArray(group.ids)) continue
    const ids = group.ids.filter((id: unknown) => typeof id === 'string' && available.delete(id))
    result.push({name: group.name, columns: [1,2,3].includes(group.columns) ? group.columns : 1, ids})
  }
  if (!result.length) result.push({name:'', columns:1, ids:[]})
  result[0].ids.push(...available)
  groups.value = result
}
watch([key, byId], () => {
  let saved: unknown = groups.value
  try { if (key.value) saved = JSON.parse(localStorage.getItem(key.value) || 'null') } catch { /* Storage is optional. */ }
  reconcile(saved)
}, {immediate:true})

function restoreDefault() {
  reconcile(null)
  try { if (key.value) localStorage.removeItem(key.value) } catch { /* Keep the default for this session. */ }
  editing.value = false
}
function finish() {
  try { if (key.value) localStorage.setItem(key.value, JSON.stringify(groups.value)) } catch { /* Keep this session's layout. */ }
  editing.value = false
}
function move(id: string, target: Group, before?: string) {
  if (!byId.value.has(id) || id === before) return
  for (const group of groups.value) group.ids = group.ids.filter(value => value !== id)
  const index = before ? target.ids.indexOf(before) : -1
  target.ids.splice(index < 0 ? target.ids.length : index, 0, id)
}
function remove(index: number) {
  groups.value[0].ids.push(...groups.value[index].ids)
  groups.value.splice(index,1)
}
</script>
<template>
  <template v-if="!enabled"><div v-for="field in fields" :key="field.id" class="mb-1"><slot :field="field" /></div></template>
  <template v-else>
  <div class="gm-layout-menu">
    <VMenu location="bottom end">
      <template #activator="{ props: menu }">
        <VBtn v-bind="menu" type="button" variant="text" size="small"
          icon="svg:M12 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm0 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4zm0 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"
          :aria-label="t('ui.layout_options','Layout options')" />
      </template>
      <VList density="compact">
        <VListItem :disabled="editing" :title="t('ui.arrange_fields','Arrange fields')" @click="editing = true" />

      </VList>
    </VMenu>
  </div>
  <div v-if="editing" class="gm-arrange-actions">
    <VBtn type="button" size="small" color="primary" variant="flat" @click="groups.push({name:t('ui.field_group','Field group'),columns:1,ids:[]})">{{ t('ui.add_group','Add group') }}</VBtn>
    <VBtn type="button" size="small" color="error" variant="outlined" @click="confirmReset=true">{{ t('ui.restore_default_layout','Restore default layout') }}</VBtn>
    <VBtn type="button" size="small" color="primary" variant="flat" class="ms-auto" @click="finish">{{ t('ui.done','Done') }}</VBtn>
  </div>
  <GomniumConfirmDialog v-model="confirmReset" :title="t('ui.confirm_layout_reset','Restore default layout?')" :confirm-label="t('ui.restore_default_layout','Restore default layout')" destructive @confirm="restoreDefault">
    {{ t('ui.layout_reset_message','This removes all custom groups, column settings and field ordering for this layout. Your record edits are kept.') }}
  </GomniumConfirmDialog>
  <div ref="surface">
  <fieldset v-for="(group,index) in groups" :key="groupKey(group)" class="gm-field-group"
    :class="{ 'gm-outlined-group': group.name || editing }" :data-gm-group="index">
    <legend v-if="group.name || editing">{{ group.name || t('ui.ungrouped','Ungrouped') }}</legend>
    <div v-if="editing" class="d-flex flex-wrap align-center ga-2 mb-3">
      <span class="gm-group-grip" :title="t('ui.drag_group','Drag group')" @pointerdown="startDrag($event,group)">⠿</span>
      <VBtn type="button" variant="text" size="small" :disabled="index === 0" :aria-label="t('ui.move_group_up','Move group up')" @click="moveGroup(group,index-1)">↑</VBtn>
      <VBtn type="button" variant="text" size="small" :disabled="index === groups.length-1" :aria-label="t('ui.move_group_down','Move group down')" @click="moveGroup(group,index+1)">↓</VBtn>
      <VTextField v-model="group.name" density="compact" hide-details :label="t('ui.group_name','Group name')" />
      <VSelect v-model="group.columns" density="compact" hide-details :items="[1,2,3]" :label="t('ui.columns','Columns')" />
      <VBtn v-if="index" type="button" variant="text" size="small" @click="remove(index)">{{ t('ui.remove_group','Remove group') }}</VBtn>
    </div>
    <div class="gm-form-columns" :style="{'--columns':group.columns}">
      <div v-for="(id,pos) in group.ids" :key="id" :data-gm-field="id">
        <template v-if="editing">
          <div class="gm-field-tile" @pointerdown="!($event.target as HTMLElement).closest('button,input,.v-select') && startDrag($event,group,id)">
            <strong>{{ t(byId.get(id)?.labelKey, byId.get(id)?.label || id) }}</strong>
            <div class="d-flex align-center ga-1 flex-wrap">
              <VBtn type="button" size="small" variant="text" :disabled="!pos" @click="move(id,group,group.ids[pos-1])">{{ t('ui.earlier','Earlier') }}</VBtn>
              <VBtn type="button" size="small" variant="text" :disabled="pos===group.ids.length-1" @click="move(id,group,group.ids[pos+2])">{{ t('ui.later','Later') }}</VBtn>
              <VSelect v-if="groups.length>1" density="compact" hide-details :label="t('ui.move_to','Move to group')" :model-value="index"
                :items="groups.map((g,i)=>({title:g.name || t('ui.ungrouped','Ungrouped'),value:i}))" @update:model-value="move(id,groups[$event])" />
            </div>
          </div>
        </template>
        <slot v-else :field="byId.get(id)!" />
      </div>
    </div>
  </fieldset>
  </div>
  </template>
</template>
<style scoped>
.gm-arrange-actions {display:flex;align-items:center;gap:.5rem;flex-wrap:wrap;margin-block:1rem}
.gm-field-tile,.gm-group-grip {user-select:none;-webkit-user-select:none;touch-action:none}
.gm-moving {position:relative;z-index:5;pointer-events:none;background:rgb(var(--v-theme-surface));box-shadow:0 6px 20px rgba(0,0,0,.18)}
.gm-moving :deep(*) {pointer-events:none !important}
fieldset.gm-moving {isolation:isolate;border-color:transparent}
fieldset.gm-moving::before {content:"";position:absolute;inset:-.6rem -1px -1px;z-index:-1;background:rgb(var(--v-theme-surface));border:1px solid rgba(var(--v-border-color),.22);border-radius:inherit}
.gm-layout-menu {display:flex;justify-content:flex-end}
.gm-field-group {min-inline-size:0;margin:0 0 1rem;padding:0;border:0}
.gm-outlined-group {border:1px solid rgba(var(--v-border-color),.22);border-radius:.65rem;padding:1rem}
legend {max-inline-size:100%;padding-inline:.4rem;font-size:.9rem;font-weight:600;overflow-wrap:anywhere}
.gm-group-grip {cursor:grab;padding:.4rem;font-size:1.35rem}
.gm-group-grip:active {cursor:grabbing}
.gm-form-columns {display:grid;grid-template-columns:repeat(var(--columns),minmax(0,1fr));gap:.5rem 1rem}
.gm-field-tile {padding:.6rem;border:1px dashed rgba(var(--v-border-color),.32);border-radius:6px;cursor:grab}
@media(max-width:700px){.gm-form-columns{grid-template-columns:1fr}}
</style>
