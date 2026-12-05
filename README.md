# Gomnium Vue

A TypeScript client with Vue 3 and Vuetify 4 components for the Gomnium Grid v1 API. The library exports a login form, a grid, an editor, individual fields and a headless grid composable.

## Run the example application

Clone or fork [Gomnium Skeleton](https://github.com/gomnium/Skeleton) for a working Go API, Vue application, database setup and Air workflow. Its `frontend/` directory supplies branding, module registration and employee-specific display choices.

Sortable headers cycle through ascending, descending and cleared. Click another header to add a sort. Numbered badges show priority, and removing a sort renumbers the remaining fields.

The **Quick filter** button opens a row under the column headings. Filters apply together as you type. Dates accept an inclusive From/To range, numeric fields use numeric inputs, and choice fields use dropdowns. Hiding the row clears its filters. When a grid keeps its filter row visible, **Clear quick filters** resets the inputs. Resource actions sit below the heading on the left and filter controls sit on the right. Data rows expose `gm-row-odd` and `gm-row-even` classes for application styling.

## Build and check the library

Use Node 22.12+ and npm.

```sh
npm install
npm test
npm run build
npm pack
```

The build typechecks the Vue components and produces JavaScript, styles and TypeScript declarations in `dist/`. The skeleton runs the application adapter and browser tests against those package exports.

## Application layout

`GomniumLayout` accepts an `items: NavigationEntry[]` tree, the `active` item ID and an optional `v-model:rail`. Handle `@select` in your app to switch views or navigate with your router. Supply the `brand` and `bar-actions` slots for the app bar, and put page content in the default slot. The `navigation` slot can replace the default tree. The optional `panel` prop on `GomniumGrid` adds the compact bordered surface used by the skeleton.

## Use it in another application

Install the built package alongside Vue and Vuetify. Register Vuetify with the app, import `vuetify/styles` and `@gomnium/vue/style.css`, and mount your page inside `VApp`. The example includes Material Design SVG icons for Vuetify controls.

```vue
<script setup lang="ts">
import { GomniumGrid, createClient, gridSource } from '@gomnium/vue'
import { resources } from './resources' // application's named HTTP routes

const employees = resources.find(r => r.id === 'employees')
const source = gridSource(createClient(), employees)
</script>

<template>
  <GomniumGrid :source="source" :detail-route="employees.detailRoute">
    <template #cell-status="{ value }">
      <strong>{{ value }}</strong>
    </template>
    <template #field-first_name="{ field, value, set }">
      <label>{{ field.label }}
        <input :value="value" :required="field.required" :maxlength="field.maxLength"
          @input="set(($event.target as HTMLInputElement).value)">
      </label>
    </template>
    <template #toolbar="{ reload }">
      <button type="button" @click="reload()">Refresh</button>
    </template>
  </GomniumGrid>
</template>
```

### Use a grid registered on the server

In an application that publishes grid page descriptors, pass the host's page properties to `GomniumGridPage`. It looks up the component in the current application's authorized pages. The server determines the route names, URL, key format, available actions and writable fields. You can also pass an explicit `resource`.

```vue
<script setup lang="ts">
import { GomniumGridPage, type ApplicationViewProps } from '@gomnium/vue'
const props = defineProps<ApplicationViewProps>()
</script>

<template>
  <GomniumGridPage v-bind="props">
    <template #cell-status="{ value }"><strong>{{ value }}</strong></template>
  </GomniumGridPage>
</template>
```

The page forwards the grid's slots and attributes. To show an email input for a string field, declare `grid.FieldOptions{ID: "contact", Component: "email"}` on the server. This hint changes the input control only. Keep address validation in the write handler. A registered custom renderer takes precedence. Unknown component names fall back to the standard control for the field type.

Use `prepareForm` or `beforeSave` for additional domain rules. The standard form already handles authorized single and multiple relation assignments. Changing the source cancels outstanding reads and clears the previous editor and query.

The package exports the Go wire types, `GridSource`, `FormContext`, `GridSlots`, and mutation hook types.
Custom cells receive a typed row and an `unknown` value because each backend schema can describe different fields.
The consuming skeleton imports these declarations from the package. It owns its application in `frontend/` and its `make frontend` target builds the browser assets for the Go server.

### Custom action destinations

Set `ViewRoute` on a Go grid action to open an application view. Keep the existing controller binding and set `LabelKey` to the translated button caption. Register each destination once in the Vue app. For example, an action with `ViewRoute: "employees.onboarding"` can use Vue Router through this adapter:

```ts
import { gridViewRoutes, type ActionHandler } from '@gomnium/vue'

app.provide(gridViewRoutes, new Map<string, ActionHandler>([
  ['employees.onboarding', async () => { await router.push({ name: 'employees.onboarding' }) }],
]))
```

Row destinations also receive `row.key`. A named destination takes precedence over the action handler and built-in dialog. If the destination is missing, the button is disabled.

### Group fields in the shared editor

This example groups the employee name fields, then renders the remaining fields in schema order. The layout receives the fields prepared for the current create or update action.

```vue
<GomniumGrid :source="source" editor-fullscreen>
  <template #form-layout="{ fields, renderField }">
    <VRow>
      <VCol v-for="f in fields.filter(f => ['first_name', 'last_name'].includes(f.id))"
        :key="f.id" cols="12" md="6">
        <component :is="renderField" :field="f" />
      </VCol>
    </VRow>
    <template v-for="f in fields.filter(f => !['first_name', 'last_name'].includes(f.id))" :key="f.id">
      <component :is="renderField" :field="f" />
    </template>
  </template>
</GomniumGrid>
```

### Extension points

| API | Use |
| --- | --- |
| `quick-filter-<id>` | Replace a column’s filter input using its field, draft input and setter. |
| `heading`, `toolbar`, `empty` | Add navigation, app-specific tools or empty states. |
| `cell-<id>`, `detail-<id>` | Format one value with access to its row or full record. |
| `primary-actions`, `after-primary-actions` | Insert controls immediately before or after the configured toolbar actions. The latter receives `schema`, `query` and `reload`. |
| `editor-fullscreen` | Open the shared Create and Edit forms in a fullscreen Vuetify dialog. |
| `form-layout` | Arrange authorized editor fields in custom sections. Receives `fields`, `mode`, `draft` and `renderField`. The shared form handles validation, cancel and save. |
| `row-actions` | Render the advertised actions and invoke `run(action)`. |
| `field-<id>` | Override one editor. The slot receives `field`, `draft`, `value`, `set` and `mode`. |
| `before-fields`, `after-fields`, `form-actions` | Add sections or replace the form buttons. A submit button uses the same validation and save path. |
| `filters` | Submit a Gomnium filter expression with `apply(expression)`. An optional application-provided UI can submit nested `and` / `or` expressions. |
| `confirmation` | Customize confirmation text for deletes and actions marked `confirm`. |
| `renderers` | Map an allowed schema component hint or a field type to an app-owned Vue component. It receives `field`, `source` and `v-model`. |
| `prepareForm({ fields, record, schema, mode })` | Customize the authorized field list and record after standard relation projection. |
| `beforeSave(body, editor)` | Return a transformed payload or throw a validation error. Supports async validation. |
| `handlers` | Map an action ID to an async function receiving `{ action, row, selected, source, signal }`. The grid checks advertised availability before invoking it and refreshes after success. Selected values are row keys on the current page. |
| `label(key, fallback)` | Resolve grid headings, column labels and action captions through the application's translations. |
| `saved`, `deleted`, `action` events | Handle completed mutations or custom actions in the app. |
| `useGrid(source)` | Own the full layout. The composable exposes schema, rows through `page`, headers, query, actions, loading/error state, `load(changes, fresh)` and `replaceSource(next)`. |
| `GomniumLogin` | Supply a `login(credentials)` function and handle `authenticated`. Slots include `heading`, `before-fields`, `submit` and `footer`. |

Use `<GomniumPageActions :refresh="reload" :busy="loading" />` in a page header to align Refresh at the trailing edge. Place an overflow menu in its default slot to render it immediately after Refresh.

For another view that needs regular reads, use `usePolling(async ({ signal }) => { ... }, { interval: 10000 })` inside setup. The interval is in milliseconds. Check `signal.aborted` before displaying a result. Ticks skip hidden tabs, paused views and outstanding requests. Call `refresh()` to supersede a pending read. The optional `active` and `paused` callbacks control scheduling. The returned `error` ref captures failed reads. Use this helper for reads only.

Use `compact-header` for a 48px app bar with a bottom divider. Use the `rail-brand` slot for the application mark and the `brand` slot for the active page title.

Enable `initials-rail` on `GomniumLayout` to keep a 48px menu beside the application rail when collapsed on desktop. Entries display their configured `icon` or the first letter of their title.

For a two-level sidebar, pass `applications: NavigationApplication[]` to `GomniumLayout`. Each entry supplies an `id`, `title`, `icon` and a nested `items` tree. Bind `v-model:application` to select the application and handle `@select` to navigate to a page. The desktop toggle hides the contextual menu while keeping application icons available. On mobile, both levels share a temporary drawer. Set `full-width-header` on `GomniumLayout` to place the app bar above the drawer. The bar uses the active theme and displays the `drawer-brand` slot beside the application title on larger screens.

Use the `drawer-brand` slot for a logo at the top of the contextual drawer. It receives the selected `application` and defaults to its title. Every `items` or `children` array accepts ordinary pages, section headers and dividers in display order. For example:

```ts
const items: NavigationEntry[] = [
  { type: 'header', id: 'people-heading', title: 'People' },
  { id: 'employees', title: 'Employees' },
  { type: 'divider', id: 'directory-divider' },
  { type: 'header', id: 'organization-heading', title: 'Organization' },
  { id: 'departments', title: 'Departments' }
]
```

The grid reads `grid.rowActionsPosition` from the backend schema. An optional `row-actions-position` prop overrides it. Built-in row actions appear in View, Edit, Delete order. Additional actions retain their relative order.

Install `createGomniumLocale(loadPublication, baseURL)` on your Vue app, then call `locale.select()` to load the browser's preferred available language. Pass Gomnium's neutral Locale client as `loadPublication`. Use `GomniumLanguageMenu` in the app bar or login view, and `useTranslate()` for application-owned messages. `GomniumAccountMenu` accepts the current session and emits `logout`. Its Profile entry shows the signed-in identity and granted permissions.

For a split sign-in screen, supply `brand`, `logo` or `image` to `GomniumLogin`. Use `appearance="seamless"` for a continuous canvas with theme-colored index cards or your own artwork. The visual defaults to the left. Set `image-side="right"` to reverse it. Set `notice` to display a status message or use the `brand`, `visual` and `notice` slots. Pass `providers` with an ID, label and backend sign-in URL (`href`) for each enabled provider. Supply `login` for password authentication. Both methods can appear together.

Pass `:delete-message="(row) => ..."` to use row-specific plain text for deletion. The `confirmation` slot takes precedence for custom markup. Page sizes come from the schema. The footer displays row ranges and available totals, and supports first, previous, next and last page. The `pagination` slot receives `page`, `schema` and `reload`.

A date field uses the browser's calendar through Vuetify. Enums and sets use selects, booleans use controls with nullable support, and decimals retain their string representation. Relation selectors search and paginate options on the server. To change all dates to a branded popup calendar, register one `date` renderer. To change just one date, supply its field slot.

## Wire contract and application bindings

| Operation | Skeleton contract |
| --- | --- |
| Authenticate | POST `/api/auth/login` with `{identifier,password}`, then GET `/api/auth/me`. Logout uses POST `/api/auth/logout`. |
| Discover a grid | GET `/api/{resource}/grid/schema`. Honor the user's field views, presentation flags, named actions and available operators. |
| Query | POST `/api/{resource}/grid/query` with one-based `page`, `pageSize`, `q`, `sort` and optional `filters`. Headers use the API projection, and rows use `row.values`. |
| Execute an action | Intersect schema and page descriptors with row availability for row actions, then resolve the route name through the application registry. |
| Edit | GET the bound detail route, allow fields from `views.update`, PATCH changed fields. Explicit null clears a nullable value and omission preserves it. |
| Create | Use `views.create` and schema defaults, then POST accepted fields. |
| Options | POST the relation's bound options route with `{page,q}`. The target grid chooses its default page size. |

Use `resolveGridPage(session, page, application)` to find a built-in page by its component ID. Omit `application` for standalone pages. Pass the returned page's `grid` and `gridResource` to `gridPageResource` to build named bindings for `gridSource`.

- A standard descriptor with `viewSchemas: true` supports operation-specific schemas. For `keyFormat: "g1"`, the client validates the tuple size and each key type before building a record path. Integer IDs stay strings. For `"raw"`, the client accepts one opaque path segment.
- The stock page renders custom, table-only descriptors without editor actions. Older descriptors with a keyed GET `record` detail route and no capability fields retain the original typed-key behavior.
- `projectAssignments` uses the assignment's input, value and label fields and its permissions for the current operation. Editing a collection requires a complete projection with `hasMore: false`. Missing or malformed summaries stay read-only. Clearing all selections submits an empty list. Leaving the field unchanged preserves the assignment.

The transport and projection helpers are plain ES modules, available from `@gomnium/vue/core`. A React or Angular implementation can consume the same API and these helpers. The Go backend has no dependency on the UI toolkit.

## Version 0.2 scope

The implementation provides the built-in local account flow and column quick filters used by the skeleton. Applications supply additional login providers, compound filter UIs, custom action handlers, and translations as needed. The legacy gofer-vue interface is a design reference. Its component and router APIs are independent of this package.

### Page editors and personal layouts

Use `editor-presentation="page"` on `GomniumGrid` to open its schema-driven create and edit forms in the grid's content area. The default presentation is a dialog. Both presentations validate and submit through the same grid action. Save becomes available when the update payload contains a writable change. Reverting the edit disables it again.

```vue
<GomniumGrid :source="source" :detail-route="detailRoute"
  editor-presentation="page" :editor-layout-user="session.user.id" />
```

Open the three-dot menu in the editor header and choose **Arrange fields** to name groups, choose one to three columns and move fields by dragging or using the move controls. Drag a group by its grip or use its up and down buttons to move all its fields together. Use the arrangement toolbar to add groups or choose **Done** to apply the layout. In arrangement mode, confirming **Restore default layout** clears this layout preference and returns the fields to their original schema order in one column. Any unsaved record edits are kept. With an editor layout user ID it is remembered in this browser per user, grid and editor mode. Layout preferences store field IDs and group settings. Form values stay in the normal record draft. Keyboard navigation follows the displayed order, including when columns stack on narrow screens.

To supply a custom form body, use the `editor-fields` slot with `fields`, `mode` and the mutable `draft`. For example, render your own component with `<template #editor-fields="{ fields, draft }"><EmployeeFields :fields="fields" :draft="draft" /></template>`. The surrounding editor still owns validation, cancel and save. For a completely separate page, a host can also handle the edit action and call its configured grid source directly.

Use `GomniumNotice` for persistent inline notices. Its `type` controls the severity icon, the default slot contains the message, and the optional `append` slot holds the action.

The application host uses browser history for page URLs such as `/directory/departments`. Configure your web server to serve the application shell for frontend paths. For a subdirectory deployment, pass its mount path after the browser argument to `useApplicationHost`. Existing `?page=` bookmarks are updated in place once the session makes the page available.
