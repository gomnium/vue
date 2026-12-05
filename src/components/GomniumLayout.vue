<script setup lang="ts">
import { computed, ref, useId, watch } from 'vue'
import { provideFilterMemory } from '../filterMemory.js'
import { useTranslate } from '../locale.js'
import { useDisplay } from 'vuetify'
import { VApp, VAppBar, VBtn, VDivider, VList, VMain, VNavigationDrawer } from 'vuetify/components'
import type { NavigationApplication, NavigationEntry, NavigationItem } from '../types.js'
import GomniumNavigationItems from './GomniumNavigationItems.vue'

import { provideNavigationGuard, type NavigationGuard } from '../navigationGuard.js'
import GomniumConfirmDialog from './GomniumConfirmDialog.vue'

const t = useTranslate()
const props = withDefaults(defineProps<{ navigationGuard?: NavigationGuard; items?: NavigationEntry[]; applications?: NavigationApplication[]; active?: string; barColor?: string; fullWidthHeader?: boolean; initialsRail?: boolean; compactHeader?: boolean }>(), { items: () => [], applications: () => [] })
const { open: confirmLeave, request, discard } = provideNavigationGuard(props.navigationGuard)
const emit = defineEmits<{ select: [id: string] }>()
const { smAndDown } = useDisplay()
const rail = defineModel<boolean>('rail', { default: false })
const mobileOpen = ref(false)
const compact = computed(() => !smAndDown.value && rail.value)
const drawerFirst = computed(() => !!currentApp.value && !smAndDown.value && !props.fullWidthHeader)
const drawerId = useId()
const application = defineModel<string>('application')
provideFilterMemory(() => JSON.stringify([application.value, props.active]))
const currentApp = computed(() => props.applications.find(app => app.id === application.value) ?? props.applications[0])
const showInitials = computed(() => compact.value && !!currentApp.value && props.initialsRail)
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
  if (currentApp.value?.id === app.id) {
    rail.value = false
    return
  }
  request(() => {
    application.value = app.id
    rail.value = false
    const first = firstPage(app.items)
    if (first) emit('select', first.id)
  })
}
function toggleNavigation() {
  if (smAndDown.value) mobileOpen.value = !mobileOpen.value
  else rail.value = !rail.value
}
function select(id: string) {
  request(() => {
    mobileOpen.value = false
    emit('select', id)
  })
}
</script>
<template>
  <VApp>
    <VAppBar :order="drawerFirst ? 1 : 0" :color="barColor ?? (currentApp ? 'surface' : 'primary')" flat :height="compactHeader ? 48 : 64" :class="{ 'gm-compact-bar': compactHeader }">
      <div class="gm-app-bar">
        <VBtn v-if="hasNavigation && (!currentApp || smAndDown)" icon="$menu" variant="text" :aria-label="toggleLabel"
          :aria-expanded="smAndDown ? mobileOpen : !compact" :aria-controls="drawerId" @click="toggleNavigation" />
        <div v-if="fullWidthHeader && $slots['drawer-brand']" class="gm-header-brand">
          <slot name="drawer-brand" :application="currentApp" />
        </div>
        <slot name="brand" :application="currentApp" />
        <div class="gm-bar-actions"><slot name="bar-actions" /></div>
      </div>
    </VAppBar>
    <VNavigationDrawer v-if="hasNavigation" :id="drawerId" class="gm-navigation" :order="drawerFirst ? 0 : 1"
      location="start" :aria-label="t('ui.nav', 'Main navigation')" :model-value="smAndDown ? mobileOpen : true" :mobile="smAndDown"
      :permanent="!smAndDown" :temporary="smAndDown" :rail="compact && !showInitials" :width="showInitials ? 112 : currentApp ? 304 : 240" :rail-width="64"
      @update:model-value="mobileOpen = $event">
      <div class="gm-drawers">
        <div v-if="currentApp" class="gm-app-rail" role="group" :aria-label="t('ui.apps', 'Applications')">
          <div v-if="$slots['rail-brand']" class="gm-rail-brand">
            <slot name="rail-brand" />
            <VDivider class="gm-rail-brand-divider" />
          </div>
          <VBtn v-if="!showInitials && (!$slots['rail-brand'] || compact)" class="gm-rail-toggle" :icon="smAndDown ? '$close' : compact ? '$next' : '$prev'" variant="text"
            :aria-label="toggleLabel" :title="toggleLabel" :aria-expanded="smAndDown ? mobileOpen : !compact"
            :aria-controls="drawerId + '-menu'" @click="toggleNavigation" />
          <VBtn v-for="app in applications" :key="app.id" :icon="app.icon"
            :variant="currentApp.id === app.id ? 'flat' : 'text'" :color="currentApp.id === app.id ? 'primary' : undefined"
            :aria-pressed="currentApp.id === app.id" :aria-label="app.title" :title="app.title" @click="chooseApp(app)" />
        </div>
        <div v-show="!currentApp || !compact || showInitials" :id="drawerId + '-menu'" class="gm-menu">
          <div v-if="(!fullWidthHeader || $slots['rail-brand']) && !compact && ($slots['drawer-brand'] || currentApp)" class="gm-menu-title">
            <slot name="drawer-brand" :application="currentApp">{{ currentApp?.title }}</slot>
            <VBtn v-if="$slots['rail-brand'] && currentApp" class="ms-auto" :icon="smAndDown ? '$close' : '$prev'"
              variant="text" size="small" :aria-label="toggleLabel" :title="toggleLabel" :aria-expanded="true"
              :aria-controls="drawerId + '-menu'" @click="toggleNavigation" />
          </div>
          <div v-if="showInitials" class="gm-expand-menu">
            <VBtn icon="$next" variant="text" size="small" :aria-label="toggleLabel" :title="toggleLabel"
              :aria-expanded="false" :aria-controls="drawerId + '-menu'" @click="toggleNavigation" />
          </div>
          <slot name="navigation" :initials="showInitials" :items="visibleItems" :rail="compact" :select="select" :application="currentApp">
            <VList density="comfortable" nav :class="{ 'px-1': showInitials }">
              <GomniumNavigationItems :key="currentApp?.id" :items="visibleItems" :active="active" :initials="showInitials" :rail="compact" @select="select" />
            </VList>
          </slot>
        </div>
      </div>
    </VNavigationDrawer>
    <VMain class="gm-main"><div class="gm-content"><slot /></div></VMain>
    <GomniumConfirmDialog v-if="confirmLeave" v-model="confirmLeave" :title="t('ui.discard_title','Discard changes?')"
      :cancel-label="t('ui.keep_editing','Keep editing')" :confirm-label="t('ui.discard','Discard changes')" destructive @confirm="discard">
      {{ t('ui.discard_message','Your edits have not been saved.') }}
    </GomniumConfirmDialog>
  </VApp>
</template>
<style scoped>
.gm-compact-bar { border-block-end:1px solid rgba(var(--v-border-color),var(--v-border-opacity)); }
.gm-rail-brand { position:relative; width:100%; min-height:48px; box-sizing:border-box; padding-block:4px 10px; display:grid; place-items:center; }
.gm-navigation:has(.gm-rail-brand) .gm-menu-title { min-height:48px; }
.gm-compact-bar .gm-app-bar { padding-inline:clamp(.75rem,1.5vw,1.5rem); }

.gm-app-bar { display:flex; align-items:center; gap:.7rem; width:100%; padding-inline:clamp(.75rem,2vw,2rem); }
.gm-header-brand { display:flex; align-items:center; padding-inline-end:.9rem; border-inline-end:1px solid rgba(var(--v-border-color),var(--v-border-opacity)); }
@media (max-width: 600px) { .gm-header-brand { display:none; } }
.gm-bar-actions { margin-inline-start:auto; }
.gm-expand-menu { min-height:48px; display:grid; place-items:center; }
.gm-main { min-width:0; }
.gm-content { margin:clamp(.75rem,1.5vw,1.5rem); }
.gm-navigation.v-navigation-drawer--rail :deep(.v-list-item__content) { display:none; }
.gm-drawers { height:100%; display:flex; }
.gm-app-rail { width:64px; flex:none; display:flex; align-items:center; flex-direction:column; gap:.4rem; overflow-y:auto;
  background:color-mix(in srgb,rgb(var(--v-theme-surface)),rgb(var(--v-theme-primary)) 7%); }
.gm-app-rail .v-btn { width:2.75rem; height:2.75rem; flex:none; border-radius:.75rem; }
.gm-app-rail .gm-rail-toggle { margin-block:.625rem; }
.gm-menu { flex:1; min-width:0; overflow:auto; }
.gm-rail-brand-divider { position:absolute; inset-inline:12px; inset-block-end:0; }
.gm-menu-title { position:sticky; top:0; z-index:1; background:rgb(var(--v-theme-surface)); min-height:64px; padding-inline:1rem; display:flex; align-items:center; font-size:1.1rem; font-weight:650; }
</style>
