# @kn/blocks

Kelta Next's record blocks (spec kn-dev `specs/p1/11-catalog-shell.md`): `RecordList`,
`RecordDetail`, `RecordForm`, `FieldValue`, `FieldControl` and their dialogs. Render them inside
`BlocksProvider`, `ApiProvider` (`@kn/sdk`), `QueryClientProvider` and `I18nProvider` (`@kn/ui`).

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
