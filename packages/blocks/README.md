# @kn/blocks

Kelta Next's record blocks (spec kn-dev `specs/p1/11-catalog-shell.md`): `RecordList`,
`RecordDetail`, `RecordForm`, the record page blocks, `FieldValue`, `FieldControl` and their dialogs. Render them inside
`BlocksProvider`, `ApiProvider` (`@kn/sdk`), `QueryClientProvider` and `I18nProvider` (`@kn/ui`).

## Record list

`RecordList`'s route-data props beyond the collection, `routes`, `columns`, `filters` and
`rowActions` (spec kn-dev `specs/p2/11-security-audit-log.md` → Pages):

- `defaultSort`: one field, `-` first for descending, used until the user sorts. The header shows
  it. A field the list cannot sort is left out.
- `fixedFilters`: `{field, op, value}` pairs sent with every request and never shown; a user's
  filter or search on the same field and operator cannot replace one. One that cannot be sent as
  written (unknown operator, an operator the field refuses, a value the operator cannot take)
  shows `list-misconfigured` and requests nothing, so the list never shows more than the route
  asks for.
- `title`: the `h1`, for two lists of one collection; default the collection's name. In a view it
  may be bound to `$message` (`x-kn-bindable`), so the heading is copy.
- `rowParams`: more link parameters, each a route parameter filled from a field of the row: an
  attribute, or a to-one relationship's related id (`fieldValue`). It may fill `collection` and
  `id` too, for rows that point at another record: the approvals inbox opens each request's
  record with `{"collection": "collection", "id": "record"}` (kn-dev spec p3/12 C11).
  The field name `id` is the row's own id, so a child row links under its parent:
  `{"id": "tenantModule", "letter": "id"}` fills `/modules/:id/dead-letters/:letter` (kn-dev
  spec p4/09).

`fixedFilters` values may be the token `{"$user": "id"}`: the list sends the signed-in user's id
(`BlocksProvider`'s `userId`) in its place. With nobody signed in the list shows `empty-state` and
reads no record. The token is a literal, not a view binding: in a view, the view runtime passes it
to the list untouched, and only a prop whose schema takes an object accepts it (`isUserToken`,
`withUser`; spec p3/12 D4).

A `fixedFilters` value may also be `{"$route": "<param>"}`: the current route's parameter (kn-dev
spec p4/09 C13), for a page that lists one record's children, such as
`[{"field": "tenantModule", "op": "eq", "value": {"$route": "id"}}]` on a detail route
`/modules/:id`. In a view it is the view runtime's `$route` binding (the value is
`x-kn-bindable`), resolved before the list sees it; on a route that targets the list directly, the
list reads the parameter from `BlocksNavigation.current()`. A route without that parameter shows
`list-misconfigured` and requests nothing. The value stays out of the user's hands like any fixed
filter.

Wherever a `RecordList` renders (a route page, a view or a slot) it holds its collection on
`BlocksProvider`'s `realtime` registry while mounted (`useHeldCollection`), so the shell refetches
it on the collection's events: a list in a view is live as a route page's is.

## Field renderers

A field's look is data: its type's `field-types` entry names it.

- **`FieldControl`** picks the control by the entry's `renderer`.
- **`FieldValue`** picks the display by the entry's `formatter ?? renderer` (spec p2/05 D12): a
  `formatter` is set only where display and control differ (a tenant type over `string` shown as
  `email`).
- An unknown key, or a type the catalog does not list, falls back to `text` with a console
  warning.

| Key | Control | Display |
|---|---|---|
| `text` | text input | the value |
| `textarea` | textarea | the value, line breaks kept |
| `integer` | number input, step 1 | locale number |
| `number` | number input, any step | locale number |
| `checkbox` | checkbox | Yes / No |
| `date` | date input | locale date (UTC) |
| `datetime` | date-time input (browser time zone) | locale date and time |
| `json` | monospace textarea | formatted JSON |
| `reference` | combobox over the target | the target's display value, linked by `navigation.recordRoute` |
| `currency` | amount (step 0.01) and a 3-letter code per companion | 2 decimals; with a code, the locale's currency format |
| `percent` | decimal input | 2 decimals and `%` |
| `phone` | `tel` input | `tel:` link |
| `email` | `email` input | `mailto:` link |
| `url` | `url` input | link in a new tab, `rel="noopener noreferrer"` (`http`, `https`, `ftp` only) |
| `rich_text` | Lexical editor reading and writing HTML (loaded lazily) | its text without markup; never HTML |
| `geolocation` | latitude (−90 to 90) and longitude (−180 to 180) | `lat, lng` with a pin; on a record's detail, a static map (below) |

**Companions** (spec p2/05): an entry's `companions` are attributes served beside the field as
`<field>_<suffix>`. The `currency` control binds its code input to them and `FieldValue` reads
the code from them (pass the record's `attributes`), by the entry's suffix, never by the type
key. `fromControlValue` returns them in `companions`; the forms write them with the field.

**Rich text** is read by an inert tokenizer (`html.ts`), never by `DOMParser` or `innerHTML`:
both are Trusted Types sinks the shell refuses.

**Map** (spec p2/05 D11): with `map` (the record detail sets it), a geolocation shows the image
of the client setting `ui.map.image-url`, a URL template with `{lat}`, `{lng}`, `{zoom}`
(`ui.map.zoom`, default 14), `{width}`, `{height}` (600×300), `{style}` (`ui.map.style`) and
`{token}` (`ui.map.access-token`), each filled URL-encoded. It shows only when the template has
a value and every placeholder it names has one, and falls back to the coordinates when the image
fails to load (the CSP's `edge.image-origins` does not list its origin). The settings come from
`BlocksProvider`'s `settings` (`/api/me/settings` by key).

## Formula metadata editor (p2/16)

`FormulaEditor` edits a controlled `{expression, returnType}` definition inside the normal
API and translation providers. Pass the collection ID, current immutable `fieldSchema`, and
`onChange`; for an existing field, also pass `fieldId` to lock its return type. Saving the
field remains the parent's job and always runs Core's authoritative validation.

**Check formula** posts the current definition and optional caller-supplied `sampleValues`
to `/api/formula-checks` through the shared JSON:API client. Invalid definitions show ordered
diagnostics with expression focus positions; errors preserve the draft. Samples never trigger
a record fetch. Update metadata and samples by replacing their immutable snapshots, which
invalidates previous checks and ignores pending responses from an older context.

**Preview** initializes `@kn/formula` lazily, using the check's explicit time, tenant zone,
limits, engine version and tzdb version. Exact decimal results remain strings. Supply
`computedFields` from collection metadata: previews referencing those fields use Core's
checked dependency graph rather than trusting supplied computed values. Every local preview
also must match the authoritative server result and diagnostic; absent or stale computed
classification cannot make a forged computed sample appear as a valid preview. Unavailable or
mismatched engines leave the draft editable. The blocks package requires the matching formula
peer, but mounting or checking the editor does not fetch WASM.

The descriptor and eight stories cover the public component. Browser checks exercise the
real shipped WASM under the shell CSP and Trusted Types and verify its manifest hash. This
shared editor does not complete the shell's field setup integration or the full slice gate.

## Computed record values (p2/16)

`computed`, `readOnly` and `returnType` in the generated collection descriptor drive shared
rendering and editing; no field-type key selects this behavior. Computed scalar values come
from Core, with exact decimal strings displayed verbatim. `FieldValue` accepts the generated
optional `FormulaDiagnostic` as `diagnostic`; list/detail pass each resource's
`meta.formulaErrors[field.name]`. Runtime errors display typed null plus an accessible diagnostic,
while ordinary null has no diagnostic. An absent/suppressed attribute never exposes an orphan
error. Reading a record never imports or initializes the WASM engine.

Computed/read-only fields have no controls in record forms or inline editors and never enter
writes. A standalone `FieldControl` renders computed fields as labelled static values; ordinary
read-only composite fields retain their original disabled control/parts representation. Query affordances
honor descriptor metadata: computed fields cannot be list search/filter/sort targets.

For an unsaved collection, omit `FormulaEditor.collectionId`: expression/result type remain
editable, Check/Preview remain disabled with an explanation, and no check request is sent.
The parent must validate the prospective collection through its normal atomic save; the editor
does not fabricate an existing collection or provision hidden metadata.

DECIMAL storage values keep their exact decimal wire strings through amount and companion edits;
`useRenderers().storageTypeOf` reads the catalog rather than inferring storage from a renderer or
a logical field-type key. Decimal controls use a text input with a decimal keyboard so the browser
does not round the typed coefficient. FLOAT-backed controls continue to send numbers. Currency
formatting passes decimal strings directly to modern Intl; an engine lacking exact string support
shows the exact source amount with its currency code instead of rounding it. Number and percent
formatters use the same exact-string path for tenant DECIMAL types. Editing an unrelated field omits the amount.

## Validation rules in forms (p2/26)

`RecordForm` reads the definition's `validationRules` and `formulaTimeZone`. With rules listed it
loads `@kn/formula` and, on submit, evaluates each rule of the event over the record as stage 8a
will see it: on an update, the loaded record merged with the form. An `ERROR` shows at its
`errorField`, or in the summary, and nothing is sent. A `WARNING` shows as a toast and the record
is sent; `meta.validationWarnings` from the answer shows the same way, once per rule. A rule the
form cannot run (the engine does not load, the rule does not compile or fails) is skipped: the
server evaluates every rule regardless, and its `422` lands in the same places.

## The record timeline (p2/30, p3/12)

`RecordActivity` merges every `activity-sources` row the reader may read. An `entries` row's
title is, in order: the message `<titleMessage>.<variant>` (the `titleVariant` attribute's value)
when the catalog has it, else `<titleMessage>`, each `{name}` placeholder filled with the result's
attribute as text (a missing one renders empty); then the `titleField` value; then the source's
name (`entryTitle`). `detailField` adds a second line of plain text. The catalog is the
`I18nProvider`'s (`useMessages`), so tenant copy (`ui-messages`) titles the entries. Each entry is
`activity-entry` inside `record-activity`.

## Approval state (p3/12)

`approvalState(record)` reads a single-record read's `meta.approval` (`{submittable, pending}`,
kn-dev spec p3/12 C1), or null. `RecordDetail` shows `record-approval-badge` while `pending` is
set, with a lock icon when `pending.locked.update`; that lock also hides Edit (`edit-button`) and
turns inline editing off, and `pending.locked.delete` leaves Delete out of the menu. The server
still enforces the lock (`409 RECORD_LOCKED`). A record action's `visible` reads the same helper.

## Record pages (p2/34)

`RecordDetail` and `RecordForm` are the default record pages and the root blocks of a view that
rearranges one. In a view, `kn.record-detail` has the slots `header`, `body`, `tabs` and `rail`,
`kn.record-form` has `sections`; each is the default while empty. The blocks in them read the
parent's record, never their own:

| Key | What it does |
| --- | --- |
| `kn.record-section` | A titled, collapsible grid (`columns` 1 to 4). It shows nothing when no child shows; in `tabs` it is a tab. Collapse is kept per tenant, view and node id |
| `kn.record-field` | One field with its formatter and inline edit. `label`, `help`, `span`, `readOnly`, `required` |
| `kn.record-control` | One field's control in a form view; the same props |
| `kn.record-header` | The `h1` from `titleFields`, `avatarField`, `metaFields` |
| `kn.related-list` | Child records, a list filter on `field`; nothing for a caller without read |
| `kn.action-button` | A link to a route by name |
| `kn.module-route-button` | A button that calls a module route and opens the page it answers with (below) |

Layout never widens access: `visibleFields` decides what renders, `readOnly` only narrows, and
`required` only adds a client check.

A host route gives its blocks route names and slot items through `RecordPageProvider`, so a view
names no route. `slotActions` join More actions, `tabs` follow the view's own (`tab` and
`onTabChange` carry `?tab=`), `rail` stacks beside the record, `toolbar` sits in the list's
toolbar, `sections` follow the form's fields. A slot's own view gets none of them, so it cannot
nest itself.

`defaultRecordView(schema)` is the default page as a view definition, for a builder to start from.

## View runtime (p2/29)

`@kn/blocks/view-runtime` renders a declarative view. The host reads and admits the document, then
hands it over:

```tsx
const read = await readView(client, name, { signal });
if (read.kind === 'view') {
  return <ViewRuntime view={read.view} routeParams={params} principalKey={principal} />;
}
```

`routeParams` feeds `$route`. `principalKey` must change with the signed-in principal: a change
clears the tree, its state and its reads before the next paint. Optional props: `message` resolves
`$message` (without it the key shows), `adapters` installs `invoke` operations, `drafts` keeps form
drafts outside the tree, `setupRoute` allows `bundle: setup` components, and `registry` adds
components with `createViewRegistry`.

An adapter is `(input, context) => Promise<unknown>`: `context.client` is the view's client and
`context.confirm(prompt)` asks the user in the runtime's own dialog (`<testId>-dialog`, the title
and buttons as message keys, the server's `name` as text in `<testId>-name`, outside any message).
A rejection is the action's failure (Retry and Cancel, never resubmitted); resolving with
`ADAPTER_CANCELLED` ends the event's action list with no error.

**The `flow` adapter** (kn-dev spec p3/12 C13): `adapters={{ flow: createFlowAdapter() }}` installs
`flow.launch`, input `{flow, collection?, id?, input?}`. `flow` is a flow's name and must be a
literal (`check.ts`: missing or bound is `VIEW_ACTION_INVALID` at `/actions/<id>/input/flow`);
`collection` and `id` name a record together (literals or bindings such as `$route`); `input` is
the run input (an object, default `{}`). It reads
`GET /api/flows?filter[name][eq]=<flow>&fields[flows]=displayName` (a member's `403` fails here,
before any dialog), confirms in `flow-launch-dialog` (copy `core.flows.launch.title`, `.run` on
`flow-launch-confirm`, `.cancel` on `flow-launch-cancel`; the `displayName` in `flow-launch-name`),
then `POST /api/flow-runs` with the relationships `flow` and, with a record, `record`. It resolves
on the launch's answer and never waits for the run.

`previewViewUpgrade` runs pure component upgraders over a definition; `applyViewUpgrade` saves the
result with `If-Match`, and a concurrent edit reaches the caller as `412`.

## `kn.module-route-button`

`ModuleRouteButton` (kn-dev spec p4/12 C20; `src/module-route-button/`, a security path) calls a
module route and sends the window to the page it answers with: a hosted checkout, a consent page.

- Props: `module` (a module id), `route` (the route's key), `label`, `type` (the JSON:API
  `data.type`), `body` (sent as `data.attributes`; each value may be a binding such as
  `{"$route": "id"}`) and an optional `confirm` (a message key: the button asks first).
- It shows only when `BlocksProvider`'s `moduleRoutes` lists the route with `POST`. The shell
  passes the UI manifest's `moduleRoutes` there (`GET /api/ui/manifest`, spec p4/12 C34), which
  holds only the routes the user may call.
- A click sends `POST /{slug}/modules/{module}{path}` through the client's `moduleRoute`, with
  `Content-Type: application/vnd.api+json` and a fresh `Idempotency-Key`. The button is disabled
  until the answer.
- On `200` it navigates to `data.attributes.url` only when that is an `https` URL with no
  userinfo and no port, on a host the route's `answer` declares with `kind: redirect`
  (`redirect.ts`). Anything else shows the generic error and navigates nowhere.
- An error document shows the message `module.<module>.error.<CODE>` of the first error's code,
  with each `_` of the code as `-` (a `ui-messages` key holds no underscore), when the catalog has
  one; else the error's `detail` as plain text; else the generic `blocks.moduleRoute.failed`.
- `BlocksNavigation.openUrl`, when the shell gives one, does the navigation; otherwise the block
  assigns `window.location`.

