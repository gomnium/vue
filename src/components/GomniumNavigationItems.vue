<script setup lang="ts">
import { ref, useId } from 'vue'
import { VBadge, VDivider, VIcon, VListItem, VTooltip } from 'vuetify/components'
import type { NavigationEntry } from '../types.js'

defineProps<{ items: NavigationEntry[]; active?: string; rail: boolean; initials?: boolean }>()
const emit = defineEmits<{ select: [id: string] }>()
const toggled = ref(new Set<string>())
const prefix = useId()
function initial(title: string) { return Array.from(title.trim())[0]?.toLocaleUpperCase() }
function collapsed(item: { id:string; initiallyCollapsed?:boolean }) {
  return !!item.initiallyCollapsed !== toggled.value.has(item.id)
}
function toggle(id: string) {
  if (toggled.value.has(id)) toggled.value.delete(id)
  else toggled.value.add(id)
}
</script>
<template>
  <template v-for="(item, index) in items" :key="item.id">
    <template v-if="item.type === 'header'">
      <VDivider v-if="index > 0 && items[index - 1]?.type !== 'divider'" class="gm-nav-section-divider" />
      <h2 v-if="!rail" class="gm-nav-header">{{ item.title }}</h2>
    </template>
    <hr v-else-if="item.type === 'divider'" class="gm-nav-divider" />
    <template v-else-if="item.children?.length">
      <VListItem tag="button" :title="initials ? initial(item.title) : item.title" :class="{ 'gm-initial': initials }" :aria-label="item.title" :prepend-icon="initials ? undefined : item.icon"
        :aria-expanded="!collapsed(item)" :aria-controls="prefix + '-' + item.id" @click="toggle(item.id); if(item.linkedGroup) emit('select', item.id)">
        <template v-if="initials && item.icon" #title><VIcon :icon="item.icon" size="20" /></template>
        <VTooltip v-if="initials" activator="parent" location="end" :text="item.title" />
        <template #append><VIcon v-if="!rail" :icon="collapsed(item) ? '$next' : '$expand'" size="18" /></template>
      </VListItem>
      <div v-show="!collapsed(item)" :id="prefix + '-' + item.id" :class="{ 'gm-nav-children': !rail }">
        <GomniumNavigationItems :items="item.children" :active="active" :rail="rail" :initials="initials" @select="emit('select', $event)" />
      </div>
    </template>
    <VListItem v-else tag="button" :title="initials ? initial(item.title) : item.title" :class="{ 'gm-initial': initials }" :aria-label="item.badge?.count ? item.title + ' (' + item.badge.count + ')' : item.title" :prepend-icon="initials ? undefined : item.icon"
      :active="active === item.id" color="primary" :aria-current="active === item.id ? 'page' : undefined" @click="emit('select', item.id)">
      <template v-if="initials && item.icon" #title><VIcon :icon="item.icon" size="20" /></template>
      <VTooltip v-if="initials" activator="parent" location="end" :text="item.title" />
      <template v-if="!initials && item.badge && item.badge.count > 0" #append>
        <VBadge inline :color="item.badge.color" :content="item.badge.count" />
      </template>
    </VListItem>
  </template>
</template>
<style scoped>
.gm-nav-header { margin:0; padding:.5rem .65rem .25rem; font-size:.75rem; line-height:1.4; font-weight:700;
  letter-spacing:.075em; text-transform:uppercase; color:rgba(var(--v-theme-on-surface),.82); }
.gm-nav-section-divider { margin:1rem .65rem .25rem; opacity:.3; }
.gm-nav-divider { margin:.75rem .65rem .15rem; border:0; border-block-start:1px solid rgba(var(--v-border-color),.16); }
.gm-nav-children { padding-inline-start:1rem; }
.v-list-item { width:100%; text-align:start; }
.v-list-item.gm-initial { padding-inline:0; text-align:center; font-weight:650; }
</style>
