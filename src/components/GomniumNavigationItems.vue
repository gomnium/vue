<script setup lang="ts">
import { ref, useId } from 'vue'
import { VBadge, VIcon, VListItem } from 'vuetify/components'
import type { NavigationEntry } from '../types.js'

defineProps<{ items: NavigationEntry[]; active?: string; rail: boolean }>()
const emit = defineEmits<{ select: [id: string] }>()
const collapsed = ref(new Set<string>())
const prefix = useId()
function toggle(id: string) {
  if (collapsed.value.has(id)) collapsed.value.delete(id)
  else collapsed.value.add(id)
}
</script>
<template>
  <template v-for="item in items" :key="item.id">
    <template v-if="item.type === 'header'">
      <h2 v-if="!rail" class="gm-nav-header">{{ item.title }}</h2>
    </template>
    <hr v-else-if="item.type === 'divider'" class="gm-nav-divider" />
    <template v-else-if="item.children?.length">
      <VListItem tag="button" :title="item.title" :aria-label="item.title" :prepend-icon="item.icon"
        :aria-expanded="!collapsed.has(item.id)" :aria-controls="prefix + '-' + item.id" @click="toggle(item.id)">
        <template #append><VIcon v-if="!rail" :icon="collapsed.has(item.id) ? '$next' : '$expand'" size="18" /></template>
      </VListItem>
      <div v-show="!collapsed.has(item.id)" :id="prefix + '-' + item.id" :class="{ 'gm-nav-children': !rail }">
        <GomniumNavigationItems :items="item.children" :active="active" :rail="rail" @select="emit('select', $event)" />
      </div>
    </template>
    <VListItem v-else tag="button" :title="item.title" :aria-label="item.badge?.count ? item.title + ' (' + item.badge.count + ')' : item.title" :prepend-icon="item.icon"
      :active="active === item.id" color="primary" :aria-current="active === item.id ? 'page' : undefined" @click="emit('select', item.id)">
      <template v-if="item.badge && item.badge.count > 0" #append>
        <VBadge inline :color="item.badge.color" :content="item.badge.count" />
      </template>
    </VListItem>
  </template>
</template>
<style scoped>
.gm-nav-header { margin:0; padding:.85rem .65rem .35rem; font-size:.7rem; line-height:1.4; font-weight:650;
  letter-spacing:.09em; text-transform:uppercase; color:rgba(var(--v-theme-on-surface),.68); }
.gm-nav-divider { margin:.75rem .65rem .15rem; border:0; border-block-start:1px solid rgba(var(--v-border-color),.16); }
.gm-nav-children { padding-inline-start:1rem; }
.v-list-item { width:100%; text-align:start; }
</style>
