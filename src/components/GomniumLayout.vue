<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { useTranslate } from '../locale.js'
import { useDisplay } from 'vuetify'
import { VApp, VAppBar, VBtn, VList, VMain, VNavigationDrawer } from 'vuetify/components'
import type { NavigationApplication, NavigationEntry, NavigationItem } from '../types.js'
import GomniumNavigationItems from './GomniumNavigationItems.vue'

const t = useTranslate()
const props = withDefaults(defineProps<{ items?: NavigationEntry[]; applications?: NavigationApplication[]; active?: string; barColor?: string }>(), { items: () => [], applications: () => [] })
const emit = defineEmits<{ select: [id: string] }>()
const { smAndDown } = useDisplay()
const rail = defineModel<boolean>('rail', { default: false })
const mobileOpen = ref(false)
const compact = computed(() => !smAndDown.value && rail.value)
const drawerId = useId()
const application = defineModel<string>('application')
const currentApp = computed(() => props.applications.find(app => app.id === application.value) ?? props.applications[0])
const hasNavigation = computed(() => !!currentApp.value || !!props.items.length)
const visibleItems = computed(() => currentApp.value?.items ?? props.items)
const toggleLabel = computed(() => smAndDown.value ? (mobileOpen.value ? t('ui.close_navigation', 'Close navigation') : t('ui.open_navigation', 'Open navigation'))
  : compact.value ? t('ui.expand_navigation', 'Expand navigation') : t('ui.collapse_navigation', 'Collapse navigation'))
watch(hasNavigation, available => { if (!available) mobileOpen.value = false })
function firstPage(items: NavigationEntry[]): NavigationItem | undefined {
  for (const item of items) {
    if (item.type === 'header' || item.type === 'divider') continue
    const leaf = item.children?.length ? firstPage(item.children) : item
    if (leaf) return leaf
  }
}
function chooseApp(app: NavigationApplication) {
  if (currentApp.value?.id !== app.id) {
    application.value = app.id
    const first = firstPage(app.items)
    if (first) emit('select', first.id)
  }
  rail.value = false
}
function toggleNavigation() {
  if (smAndDown.value) mobileOpen.value = !mobileOpen.value
  else rail.value = !rail.value
}
function select(id: string) {
  mobileOpen.value = false
  emit('select', id)
}
</script>
<template>
  <VApp>
    <VAppBar :order="currentApp && !smAndDown ? 1 : 0" :color="barColor ?? (currentApp ? 'surface' : 'primary')" flat height="64">
      <div class="gm-app-bar">
        <VBtn v-if="hasNavigation && (!currentApp || smAndDown)" icon="$menu" variant="text" :aria-label="toggleLabel"
          :aria-expanded="smAndDown ? mobileOpen : !compact" :aria-controls="drawerId" @click="toggleNavigation" />
        <slot name="brand" :application="currentApp" />
        <div class="gm-bar-actions"><slot name="bar-actions" /></div>
      </div>
    </VAppBar>
    <VNavigationDrawer v-if="hasNavigation" :id="drawerId" class="gm-navigation" :order="currentApp && !smAndDown ? 0 : 1"
      location="start" :aria-label="t('ui.nav', 'Main navigation')" :model-value="smAndDown ? mobileOpen : true" :mobile="smAndDown"
      :permanent="!smAndDown" :temporary="smAndDown" :rail="compact" :width="currentApp ? 304 : 240" :rail-width="64"
      @update:model-value="mobileOpen = $event">
      <div class="gm-drawers">
        <div v-if="currentApp" class="gm-app-rail" role="group" :aria-label="t('ui.apps', 'Applications')">
          <VBtn class="gm-rail-toggle" :icon="smAndDown ? '$close' : compact ? '$next' : '$prev'" variant="text"
            :aria-label="toggleLabel" :title="toggleLabel" :aria-expanded="smAndDown ? mobileOpen : !compact"
            :aria-controls="drawerId + '-menu'" @click="toggleNavigation" />
          <VBtn v-for="app in applications" :key="app.id" :icon="app.icon"
            :variant="currentApp.id === app.id ? 'flat' : 'text'" :color="currentApp.id === app.id ? 'primary' : undefined"
            :aria-pressed="currentApp.id === app.id" :aria-label="app.title" :title="app.title" @click="chooseApp(app)" />
        </div>
        <div v-show="!currentApp || !compact" :id="drawerId + '-menu'" class="gm-menu">
          <div v-if="!compact && ($slots['drawer-brand'] || currentApp)" class="gm-menu-title">
            <slot name="drawer-brand" :application="currentApp">{{ currentApp?.title }}</slot>
          </div>
          <slot name="navigation" :items="visibleItems" :rail="compact" :select="select" :application="currentApp">
            <VList density="comfortable" nav>
              <GomniumNavigationItems :key="currentApp?.id" :items="visibleItems" :active="active" :rail="compact" @select="select" />
            </VList>
          </slot>
        </div>
      </div>
    </VNavigationDrawer>
    <VMain class="gm-main"><div class="gm-content"><slot /></div></VMain>
  </VApp>
</template>
<style scoped>
.gm-app-bar { display:flex; align-items:center; gap:.7rem; width:100%; padding-inline:clamp(.75rem,2vw,2rem); }
.gm-bar-actions { margin-inline-start:auto; }
.gm-main { min-width:0; }
.gm-content { margin:clamp(.75rem,1.5vw,1.5rem); }
.gm-navigation.v-navigation-drawer--rail :deep(.v-list-item__content) { display:none; }
.gm-drawers { height:100%; display:flex; }
.gm-app-rail { width:64px; flex:none; display:flex; align-items:center; flex-direction:column; gap:.4rem; overflow-y:auto;
  background:color-mix(in srgb,rgb(var(--v-theme-surface)),rgb(var(--v-theme-primary)) 7%); }
.gm-app-rail .v-btn { width:2.75rem; height:2.75rem; flex:none; border-radius:.75rem; }
.gm-app-rail .gm-rail-toggle { margin-block:.625rem; }
.gm-menu { flex:1; min-width:0; overflow:auto; }
.gm-menu-title { position:sticky; top:0; z-index:1; background:rgb(var(--v-theme-surface)); min-height:64px; padding-inline:1rem; display:flex; align-items:center; font-size:1.1rem; font-weight:650; }
</style>
