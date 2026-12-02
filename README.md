# Gomnium Vue

A TypeScript client with Vue 3 and Vuetify 4 components for the Gomnium Grid v1 API. The library exports a login form, a grid, an editor, individual fields and a headless grid composable.

## Run the example application

Clone or fork [Gomnium Skeleton](https://github.com/gomnium/Skeleton) for a working Go API, Vue application, database setup and Air workflow. Its `frontend/` directory owns the navigation, branding, resource routes and employee forms.

Sortable headers cycle through ascending, descending and cleared. Click another header to add a sort. Numbered badges show priority, and removing a sort renumbers the remaining fields.

The **Quick filter** button opens a row under the column headings. Filters apply together as you type. Dates accept an inclusive From/To range, numeric fields use numeric inputs, and choice fields use dropdowns. Hiding the row preserves its filters. **Clear quick filters** resets the column inputs. Resource actions sit below the heading on the left and filter controls sit on the right. Data rows expose `gm-row-odd` and `gm-row-even` classes for application styling.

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

For the skeleton's exact write DTO, also pass the `prepareForm` adapter in the skeleton’s `frontend/App.vue`. When switching resources, key the grid by resource ID. The mounted grid owns its pending requests and form state.

The package exports the Go wire types, `GridSource`, `FormContext`, `GridSlots`, and mutation hook types.
Custom cells receive a typed row and an `unknown` value because each backend schema can describe different fields.
The consuming skeleton imports these declarations from the package. It owns its application in `frontend/` and its `make frontend` target builds the browser assets for the Go server.

### Extension points

| API | Use |
| --- | --- |
| `quick-filter-<id>` | Replace a column’s filter input using its field, draft input and setter. |
| `heading`, `toolbar`, `empty` | Add navigation, app-specific tools or empty states. |
| `cell-<id>`, `detail-<id>` | Format one value with access to its row or full record. |
| `row-actions` | Render the advertised actions and invoke `run(action)`. |
| `field-<id>` | Override one editor. The slot receives `field`, `draft`, `value`, `set` and `mode`. |
| `before-fields`, `after-fields`, `form-actions` | Add sections or replace the form buttons. A submit button uses the same validation and save path. |
| `filters` | Submit a Gomnium filter expression with `apply(expression)`. An optional application-provided UI can submit nested `and` / `or` expressions. |
| `confirmation` | Customize confirmation text for deletes and actions marked `confirm`. |
| `renderers` | Map an allowed schema component hint or a field type to an app-owned Vue component. It receives `field`, `source` and `v-model`. |
| `prepareForm({ fields, record, schema, mode })` | Return the field list and record used by an editor. Narrow to the backend write DTO, or map an explicitly authorized relation input. |
| `beforeSave(body, editor)` | Return a transformed payload or throw a validation error. Supports async validation. |
| `handlers` | Map an action ID to an async function receiving `{ action, row, selected, source, signal }`. The grid checks advertised availability before invoking it and refreshes after success. Selected values are row keys on the current page. |
| `label(key, fallback)` | Resolve grid headings, column labels and action captions through the application's translations. |
| `saved`, `deleted`, `action` events | Handle completed mutations or custom actions in the app. |
| `useGrid(source)` | Own the full layout. The composable exposes schema, rows through `page`, headers, query, actions, loading/error state and `load(changes, fresh)`. |
| `GomniumLogin` | Supply a `login(credentials)` function and handle `authenticated`. Slots include `heading`, `before-fields`, `submit` and `footer`. |

For a two-level sidebar, pass `applications: NavigationApplication[]` to `GomniumLayout`. Each entry supplies an `id`, `title`, `icon` and a nested `items` tree. Bind `v-model:application` to select the application and handle `@select` to navigate to a page. The desktop toggle hides the contextual menu while keeping application icons available. On mobile, both levels share a temporary drawer.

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
| Discover a grid | GET `/api/grids/{resource}/schema`. Honor the user's field views, presentation flags, named actions and available operators. |
| Query | POST `/api/grids/{resource}/query` with one-based `page`, `pageSize`, `q`, `sort` and optional `filters`. Headers use the API projection, and rows use `row.values`. |
| Execute an action | Intersect schema and page descriptors with row availability for row actions, then resolve the route name through the application registry. |
| Edit | GET the bound detail route, allow fields from `views.update`, PATCH changed fields. Explicit null clears a nullable value and omission preserves it. |
| Create | Use `views.create` and schema defaults, then POST accepted fields. |
| Options | POST the relation's bound options route with `{page,q}`. The target grid chooses its default page size. |

In the reviewed backend, the schema publishes route **names**. Resource navigation, HTTP methods, path templates and write DTO mappings live in the skeleton’s `frontend/resources.ts`. The generic package treats row keys as opaque. Only the skeleton adapter decodes its integer identity. The controller grants project assignment writes separately and expects `project_ids`. The adapter checks the corresponding session permission and excludes the control if an existing collection is incomplete. Edits to unrelated fields then preserve all assignments.

The transport and projection helpers are plain ES modules, available from `@gomnium/vue/core`. A React or Angular implementation can consume the same API and these helpers. The Go backend has no dependency on the UI toolkit.

## Version 0.2 scope

The implementation targets local Gomnium revision `716a36b` and skeleton revision `06e3677`. It provides the built-in local account flow and column quick filters used by the skeleton. Applications supply additional login providers, compound filter UIs, custom action handlers, and translations as needed. The legacy gofer-vue interface is a design reference. Its component and router APIs are independent of this package.

## Keeping the skeleton in sync

When the public API changes, build this package and run the frontend tests in the sibling skeleton checkout. Pin the reviewed library commit in the skeleton’s CI configuration.
