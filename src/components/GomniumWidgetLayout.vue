<script setup lang="ts" generic="T extends { id: string; label: string }">
import { computed, ref, watch } from 'vue'
import { VBtn, VIcon } from 'vuetify/components'
import { useTranslate } from '../locale.js'

const props = defineProps<{ widgets: T[]; userId: string; viewId: string }>()
const editing = defineModel<boolean>('editing')
const t = useTranslate()
const storageKey = computed(() => 'gomnium.widgets.' + JSON.stringify([props.userId, props.viewId]))
const order = ref<string[]>([])
const hidden = ref<string[]>([])
const strings = (value: unknown): string[] => Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === 'string'))] : []
watch(storageKey, key => {
  let saved
  try { saved = JSON.parse(localStorage.getItem(key) ?? '{}') } catch { /* Storage is optional. */ }
  order.value = strings(saved?.order)
  hidden.value = strings(saved?.hidden)
}, { immediate: true })
const sorted = computed(() => {
  const available = new Map(props.widgets.map(widget => [widget.id, widget]))
  return [...new Set([...order.value, ...available.keys()])].flatMap(id => available.has(id) ? [available.get(id)!] : [])
})
const visible = computed(() => sorted.value.filter(w => !hidden.value.includes(w.id)))
const disabled = computed(() => sorted.value.filter(w => hidden.value.includes(w.id)))
function save() {
  try { localStorage.setItem(storageKey.value, JSON.stringify({ order: order.value, hidden: hidden.value })) } catch { /* Still usable in memory. */ }
}
function toggle(id: string) {
  hidden.value = hidden.value.includes(id) ? hidden.value.filter(key => key !== id) : [...hidden.value, id]
  save()
}
const dragging = ref('')
const target = ref('')
const offset = ref({x: 0, y: 0})
let pointer: {id: number; widget: string; card: HTMLElement; x: number; y: number} | undefined
function endDrag() {
  const active = pointer
  pointer = undefined
  if (active?.card.hasPointerCapture(active.id)) active.card.releasePointerCapture(active.id)
  offset.value = {x: 0, y: 0}
  dragging.value = ''
  target.value = ''
}
watch(editing, endDrag)
function move(id: string, destination: string) {
  const ids = sorted.value.map(widget => widget.id)
  const from = ids.indexOf(id), to = ids.indexOf(destination)
  if (from < 0 || to < 0 || from === to || hidden.value.includes(id) || hidden.value.includes(destination)) return
  ids.splice(from, 1)
  ids.splice(to, 0, id)
  order.value = ids
  save()
}
function startPointer(event: PointerEvent, widget: string) {
  if (pointer || !event.isPrimary || event.button !== 0 || hidden.value.includes(widget)) return
  if ((event.target as Element).closest('button')) return
  const card = event.currentTarget as HTMLElement
  pointer = {id: event.pointerId, widget, card, x: event.clientX, y: event.clientY}
  card.setPointerCapture(event.pointerId)
}
function destinationAt(event: PointerEvent, card: HTMLElement) {
  const hit = document.elementsFromPoint(event.clientX, event.clientY)
    .map(element => element.closest<HTMLElement>('[data-gm-widget]'))
    .find(element => element && element !== card && element.parentElement === card.parentElement)
  return hit?.dataset.gmWidget ?? ''
}
function movePointer(event: PointerEvent) {
  if (!pointer || event.pointerId !== pointer.id) return
  const x = event.clientX - pointer.x, y = event.clientY - pointer.y
  if (!dragging.value && Math.hypot(x, y) < 4) return
  dragging.value = pointer.widget
  offset.value = {x, y}
  target.value = destinationAt(event, pointer.card)
}
function finishPointer(event: PointerEvent) {
  if (!pointer || event.pointerId !== pointer.id) return
  if (dragging.value) move(pointer.widget, destinationAt(event, pointer.card))
  endDrag()
}
function keyMove(event: KeyboardEvent, index: number) {
  const delta = ({ ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 })[event.key]
  if (!delta) return
  event.preventDefault()
  const destination = visible.value[index + delta]
  if (destination) move(visible.value[index].id, destination.id)
}
</script>
<template>
  <template v-if="!editing"><slot v-for="widget in visible" :key="widget.id" :widget="widget" /></template>
  <template v-else>
    <header class="gm-widget-tools">
      <strong>{{ t('ui.widgets','Widgets') }}</strong>
      <VBtn color="primary" variant="tonal" size="small" @click="editing = false">{{ t('ui.done','Done') }}</VBtn>
    </header>
    <section v-for="(widget,index) in [...visible,...disabled]" :key="widget.id"
      class="gm-widget-edit" :data-gm-widget="widget.id"
      :class="{ 'gm-widget-hidden': hidden.includes(widget.id), 'gm-widget-moving': dragging === widget.id,
        'gm-widget-target': target === widget.id && !hidden.includes(widget.id) }"
      :style="dragging === widget.id ? { transform: 'translate('+offset.x+'px,'+offset.y+'px)' } : undefined"
      @pointerdown="startPointer($event, widget.id)" @pointermove="movePointer" @pointerup="finishPointer"
      @pointercancel="endDrag" @lostpointercapture="endDrag" @keydown.esc="endDrag">
      <div class="gm-widget-controls">
        <span v-if="!hidden.includes(widget.id)" tabindex="0" role="group"
          :aria-label="widget.label + ' · ' + t('ui.move_widget','Drag or use arrow keys to move')"
          :title="t('ui.move_widget','Drag or use arrow keys to move')" @keydown="keyMove($event,index)">
          <VIcon icon="svg:M7,19V17H9V19H7M11,19V17H13V19H11M15,19V17H17V19H15M7,15V13H9V15H7M11,15V13H13V15H11M15,15V13H17V15H15M7,11V9H9V11H7M11,11V9H13V11H11M15,11V9H17V11H15M7,7V5H9V7H7M11,7V5H13V7H11M15,7V5H17V7H15Z" />
        </span>
        <span class="gm-widget-label">{{ widget.label }}</span>
        <VBtn size="small" variant="text" :icon="hidden.includes(widget.id) ? 'svg:M11.83,9L15,12.16C15,12.11 15,12.05 15,12A3,3 0 0,0 12,9C11.94,9 11.89,9 11.83,9M7.53,9.8L9.08,11.35C9.03,11.56 9,11.77 9,12A3,3 0 0,0 12,15C12.22,15 12.44,14.97 12.65,14.92L14.2,16.47C13.53,16.8 12.79,17 12,17A5,5 0 0,1 7,12C7,11.21 7.2,10.47 7.53,9.8M2,4.27L4.28,6.55L4.73,7C3.08,8.3 1.78,10 1,12C2.73,16.39 7,19.5 12,19.5C13.55,19.5 15.03,19.2 16.38,18.66L16.81,19.08L19.73,22L21,20.73L3.27,3M12,7A5,5 0 0,1 17,12C17,12.64 16.87,13.26 16.64,13.82L19.57,16.75C21.07,15.5 22.27,13.86 23,12C21.27,7.61 17,4.5 12,4.5C10.6,4.5 9.26,4.75 8,5.2L10.17,7.35C10.74,7.13 11.35,7 12,7Z' : 'svg:M12,9A3,3 0 0,0 9,12A3,3 0 0,0 12,15A3,3 0 0,0 15,12A3,3 0 0,0 12,9M12,17A5,5 0 0,1 7,12A5,5 0 0,1 12,7A5,5 0 0,1 17,12A5,5 0 0,1 12,17M12,4.5C7,4.5 2.73,7.61 1,12C2.73,16.39 7,19.5 12,19.5C17,19.5 21.27,16.39 23,12C21.27,7.61 17,4.5 12,4.5Z'"
          :aria-pressed="!hidden.includes(widget.id)" :aria-label="t('ui.widget_visibility','Widget visibility')+' · '+widget.label"
          :title="t('ui.widget_visibility','Widget visibility')" @click="toggle(widget.id)" />
      </div>
      <div class="gm-widget-preview" inert><slot :widget="widget" /></div>
    </section>
  </template>
</template>
<style scoped>
.gm-widget-tools, .gm-widget-controls { display:flex; align-items:center; gap:.5rem; }
.gm-widget-tools { grid-column:1/-1; justify-content:space-between; }
.gm-widget-edit { min-width:0; border:1px dashed rgba(var(--v-theme-primary),.5); border-radius:.75rem; overflow:hidden; }
.gm-widget-edit { position:relative; background:rgb(var(--v-theme-surface)); }
.gm-widget-edit:not(.gm-widget-hidden) { cursor:grab; user-select:none; }
.gm-widget-controls { touch-action:none; }
.gm-widget-moving { z-index:4; cursor:grabbing; box-shadow:0 8px 24px rgba(0,0,0,.2); }
.gm-widget-controls { padding:.3rem .6rem; background:rgba(var(--v-theme-primary),.08); }
.gm-widget-label { flex:1; font-weight:600; }
.gm-widget-hidden .gm-widget-label, .gm-widget-hidden .gm-widget-preview { opacity:.5; }
.gm-widget-target { outline:2px solid rgb(var(--v-theme-primary)); }
.gm-widget-preview { pointer-events:none; }
</style>
