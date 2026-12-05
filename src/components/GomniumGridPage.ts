import { computed, defineComponent, h, type PropType, type SlotsType } from 'vue'
import { gridPageResource, gridSource, resolveGridPage } from '../core.js'
import { useTranslate } from '../locale.js'
import type { GridSlots } from '../slots.js'
import type { Client, GridPageResource, Session } from '../types.js'
import GomniumGrid from './GomniumGrid.vue'

export default defineComponent({
  name: 'GomniumGridPage',
  inheritAttrs: false,
  props: {
    client: { type: Object as PropType<Client>, required: true },
    session: { type: Object as PropType<Session>, required: true },
    page: { type: String, required: true },
    application: String,
    routePath: String,
    resource: Object as PropType<GridPageResource>,
  },
  slots: Object as SlotsType<GridSlots>,
  setup(props, { attrs, slots }) {
    const t = useTranslate()
    const target = computed(() => resolveGridPage(props.session, props.page, props.application))
    const descriptor = computed(() => props.resource ?? target.value?.gridResource)
    const id = computed(() => target.value?.grid ?? props.page.split('|')[0].replace(/^grid:/, ''))
    const source = computed(() => {
      if (!descriptor.value) return
      const resource = gridPageResource(id.value, descriptor.value)
      const source = gridSource(props.client, resource)
      if (!resource.viewSchemas) {
        const schema = source.schema
        source.schema = async signal => {
          const table = await schema(signal)
          return { ...table, grid: { ...table.grid, rowActions: false, rowSelection: false }, actions: [] }
        }
      }
      return source
    })
    return () => source.value
      ? h(GomniumGrid, { key: props.session.user.id, source: source.value, detailRoute: descriptor.value?.detail,
          routePath: props.routePath, editorPresentation: 'page', editorLayoutUser: props.session.user.id, panel: true, ...attrs }, slots)
      : h('p', { role: 'status' }, t('ui.grid_unavailable', 'This grid is unavailable.'))
  }
})
