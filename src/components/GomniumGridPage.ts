import { computed, defineComponent, h, type PropType } from 'vue'
import { gridSource } from '../core.js'
import type { Client, GridPageResource, GridRow, Resource, Session } from '../types.js'
import GomniumGrid from './GomniumGrid.vue'

function resourceFor(id: string, descriptor: GridPageResource): Resource {
  const routes: Resource['routes'] = {}
  for (const [name, binding] of Object.entries(descriptor.routes)) {
    const path = descriptor.base + '/' + binding.operation
    const keys = binding.keys ?? []
    routes[name] = { method: binding.method, path: keys.length ? (row: GridRow) => {
      const identity = row.key?.startsWith('g1:') && JSON.parse(row.key.slice(3))
      if (!Array.isArray(identity) || identity.length !== keys.length) throw new Error('Missing grid record identity')
      return keys.reduce((url, key, index) => url + '/' + encodeURIComponent(key) + '/' + encodeURIComponent(identity[index][1]), path)
    } : path }
  }
  return { id, base: descriptor.base, viewSchemas: true, routes }
}

export default defineComponent({
  name: 'GomniumGridPage',
  inheritAttrs: false,
  props: {
    client: { type: Object as PropType<Client>, required: true },
    session: { type: Object as PropType<Session>, required: true },
    page: { type: String, required: true },
    routePath: String,
    resource: Object as PropType<GridPageResource>,
  },
  setup(props, { attrs, slots }) {
    const descriptor = computed(() => props.resource ?? props.session.pages?._frontend?.find(p => p.component === props.page)?.gridResource)
    const source = computed(() => descriptor.value && gridSource(props.client, resourceFor(props.page.split('|')[0].replace(/^grid:/, ''), descriptor.value)))
    return () => source.value && h(GomniumGrid, { source: source.value, detailRoute: descriptor.value?.detail,
      routePath: props.routePath, editorPresentation: 'page', editorLayoutUser: props.session.user.id, panel: true, ...attrs }, slots)
  }
})
