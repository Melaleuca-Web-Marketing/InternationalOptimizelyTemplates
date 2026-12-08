# Riverbend pricing display v3 author and developer guide

`tmpl-rbpricedisplay-v3` adds regular-price and savings information beside Riverbend's existing customer prices. Content authors control reference prices, labels, customer segment wording, colors, and optional cart-shelf coverage through Optimizely fields. Developers maintain the matching, calculation, rendering, and cleanup code in this folder.

This guide describes the checked-in implementation, whose runtime version is **3.0.3**, reviewed on December 3, 2026. It describes repository behavior; values saved in an existing Optimizely instance can differ from the template defaults.

## Find what you need

- **Content authors:** start with [What shoppers see](#what-shoppers-see), then [Set up an instance in Optimizely](#set-up-an-instance-in-optimizely) and the [field reference](#optimizely-field-reference).
- **Pricing and localization owners:** read [Price data formats](#price-data-formats), [Customer segments](#customer-segments), and [Language and label selection](#language-and-label-selection).
- **Developers:** start with [Source files and build workflow](#source-files-and-build-workflow), then [Runtime walkthrough](#runtime-walkthrough) and [Maintenance considerations](#maintenance-considerations).
- **QA and support:** use [Preview checklist](#preview-checklist) and [Troubleshooting](#troubleshooting).
- **Visual examples:** see the [UAT screenshots](#uat-screenshots) for bundle, range, and add-on displays on cards and detail pages.

## What shoppers see

The template reads the customer's price from the rendered website. It adds information above that price and uses CSS to label or recolor the existing price. It does **not** change the amount charged, cart calculations, subscription eligibility, or the site's pricing service.

There are two display modes. An item number present in the add-on price data takes precedence over bundle price data.

### Bundles

For a hypothetical member with a configured base price of $250 and a website price of $220, the default `final` layout shows:

```text
Regular Price $250.00
Your Member Discount $30.00 [tag icon]
Your price: $220.00
```

Savings equal **configured base price minus website price**. The discount amount is red by default, the tag icon has its own red color, and the website price becomes green. In the final layout, label text uses `labelColor`, so the discount label itself is dark by default. A segment tag changes the wording, not the calculation.

A bundle block appears only when the website price is positive and the configured base is higher. A missing base, equal price, or higher website price removes the added block. A segment can also hide bundle displays.

### Add-ons

For a hypothetical configured regular price of $23.85 and website price of $20:

```text
Regular Price $23.85
Black Friday Sale Price:
$20.00
```

Add-ons use their own regular-price data and labels. The sale label and website price are red by default. The block appears only when the configured regular price is above a positive website price. Add-ons ignore segment tags and segment `hide` settings; they do not show a discount row or tag icon. The comparison value is the same for every customer; the displayed sale amount is still whatever price the website renders.

There is no date-based promotion switch. Change the sale label and its translations when campaign wording changes, and remove or update add-on price entries when the promotion ends. Simply clearing the sale label leaves the regular-price comparison and sale color active.

### Where it appears

| Surface | Bundle display | Add-on display |
| --- | --- | --- |
| Product/category cards | Base and discount rows above the existing price | Regular price above the sale label and existing price |
| Product detail page | Same information, using detail-page label fields | Regular price above the sale label and existing price |
| Add to Cart “You May Also Like” shelf | Optional compact line: struck base, `Save $X`, icon; website price colored green | Optional compact regular-price line; website price in sale color, without the sale label |

Shelf coverage defaults to **off** for both modes. Shelf cards are excluded from ordinary card processing even when shelf coverage is off. Related cards on other pages depend on the same markup and SKU data as category cards; some lack the category API context needed for option or add-on identification.

## UAT screenshots

Captured in **Chrome on December 3, 2026**, starting from [UAT Holiday Gifting](https://riverbendsteaks2-uatus.melaleuca.com/productstore/holiday-gifting). These are cropped screenshots of the rendered UAT experience, using the existing signed-in session and English language. Bundle labels show the **Melaleuca Subscriber** segment. They illustrate that session's prices and campaign copy, rather than prices to enter into a new instance or evidence of other segment/language states.

### Bundle cards

![Three UAT bundle cards showing regular prices, Melaleuca Subscriber discounts, and green customer prices](screenshots/uat-bundle-cards-en.jpg)

Read each card from top to bottom: configured regular price, calculated savings, then the website's customer price. For **The Cowboy**, `$215.00 - $189.00 = $26.00`. The discount amount and trailing tag icon are red; “Your price” is green. The regular price is not struck through in this configuration.

### Multi option range card

![UAT Prime Rib Roast card with three options, a regular-price range of 258 to 329 dollars, and savings of 30 to 38 dollars](screenshots/uat-range-card-en.jpg)

**Prime Rib Roast** shows three options. The regular range is `$258.00 - $329.00`, the customer-price range is `$228.00 - $291.00`, and endpoint savings are `$30.00 - $38.00`. The savings amount and icon wrap together; “Your price” occupies a separate line above the native range. See [Bundle option ranges](#bundle-option-ranges) for the calculation's assumptions.

### Add on cards

![Three UAT add-on cards showing dark regular prices and red Black Friday sale labels and prices](screenshots/uat-addon-cards-en.jpg)

Add-ons use a regular-price comparison instead of a segment discount row. The **14 oz New York Strip** shows regular price `$23.85` and the website's `$19.99` sale price. “Black Friday Sale Price” and the sale amount are red; no subscriber tag or savings icon is shown. This seasonal label is the copy active at capture time.

### Bundle detail page

![UAT Choice Tomahawk Bundle detail page showing item 80231, regular price 250 dollars, subscriber savings 75 dollars, and customer price 175 dollars](screenshots/uat-bundle-detail-en.jpg)

On the [Choice Tomahawk Bundle detail page](https://riverbendsteaks2-uatus.melaleuca.com/productstore/holiday-gifting/tomahawk-bundle), item `80231` shows a `$250.00` regular price and `$75.00` Melaleuca Subscriber discount above the native `$175.00` customer price. This is the same comparison model as the category cards, inserted before the detail-price block.

### Add on detail page

![UAT New York Strip Steak detail page showing item 80252 with regular price 23 dollars 85 cents and Black Friday sale price 19 dollars 99 cents](screenshots/uat-addon-detail-en.jpg)

On the [14 oz New York Strip detail page](https://riverbendsteaks2-uatus.melaleuca.com/productstore/holiday-gifting/riverbend-ranch-black-label-new-york-strip-steak---14-oz), item `80252` shows the same `$23.85` regular price and `$19.99` sale price as its card. The template adds the regular-price block and sale caption/color around the native price. The quantity and Add to Cart controls belong to the website.

These captures cover English cards and detail pages. The optional cart shelf, Spanish localization, and other customer segments remain covered by the [preview checklist](#preview-checklist), without screenshot examples here. When replacing images, preserve the filenames or update their links and record the new capture date and session context. Screenshot assets live in `screenshots/` and are not included in the Optimizely import JSON.

## Set up an instance in Optimizely

1. Use the `tmpl-rbpricedisplay-v3` extension in the intended variation. Developers importing the extension should use the generated `tmpl-rbpricedisplay-v3-optimizely-import.json` file.
2. Enter confirmed bundle reference prices in **Base Price Data** (`pricingJson`) and/or confirmed add-on regular prices in **Add-on Regular Prices** (`addOnJson`). Both fields default to `{}`: a new instance has no reference prices to display.
3. Keep bundle entries in the base-price field and add-ons in the add-on field. Include every option SKU for bundles that display a price range.
4. Keep **Segment settings** aligned with the current configuration below, including the English `Subscriber` tag for `direct-nonsub`. Check English and Spanish labels separately.
5. Use `final` layout and `base-first` row order for the current design. Enable the shelf only if it is part of the intended experience.
6. Leave the selectors and dataLayer keys at their defaults unless a developer has confirmed a website change.
7. Turn **Debug logging** on in preview, complete the preview checklist, then return it to off for launch.
8. Save and publish through your normal Optimizely experiment/change process, with the intended page targeting and audiences. The template contains no page-path targeting or promotion schedule of its own.

[TEMPLATE-CONFIG.md](TEMPLATE-CONFIG.md) contains copyable campaign values and historical wording decisions. Those values are examples/configuration records, not a list of schema defaults. The sample JSON files also hold reference values; they are **not automatically loaded** by the template. Confirm prices and seasonal copy before reusing them.

## Price data formats

### Bundle base prices

Use a JSON object with quoted item-number keys and numeric values:

```json
{
  "80231": 250,
  "80160": 258,
  "80226": 268,
  "80227": 329
}
```

These numbers illustrate the format and match entries in the repository sample; they do not establish current selling prices. Use numbers without currency symbols. JSON does not allow comments or trailing commas.

A bundle entry can also supply a complete discount-label override:

```json
{
  "80231": {
    "base": 250,
    "label": {
      "en": "Holiday Savings {percent}",
      "es": "Ahorro de temporada {percent}"
    }
  }
}
```

`label` accepts either plain text or a language-keyed object. Tokens are `{tag}`, `{percent}`, and `{amount}`. For a single base of $250 and website price of $220, they become the segment tag, `12%`, and `$30.00`. The amount is still rendered in its normal amount position, so using `{amount}` in a label repeats it.

Positive numeric entries and objects with a positive `base` are accepted. A plain string value such as `"250"` is ignored; an object's `base` is converted with `Number()`. Keys may also be product URL slugs when that slug is among the resolved identifiers. Option ranges require SKU keys. A `_note` entry without a valid base is ignored.

The base-price sources merge in this order, with later valid entries replacing earlier entries for the same key:

1. The instance's `pricingJson` field.
2. JSON fetched from optional `pricingUrl`.
3. Developer-provided `window.rbBasePrices`.

The global is merged at startup and again after a successful URL fetch. It is not continuously watched. Invalid or zero overrides do not delete an earlier valid price. The URL must return the same JSON shape and be accessible to the shopper's browser. A failed request or JSON parse warns in the console and leaves locally available data in place. Rendering can begin with local data before the response arrives.

### Add-on regular prices

```json
{
  "80252": 23.85,
  "80253": { "regular": 17.49 }
}
```

The add-on parser accepts a positive number or an object with a positive `regular` property. `base` and `label` are not add-on properties. Zero, negative, or unusable values are ignored. There is no add-on URL or global override source.

If an item is found in add-on data, that mode wins even when bundle data also contains the item. If the add-on regular price fails the comparison, the template hides the block instead of falling back to bundle mode. Add-ons displaying a genuine price range are skipped.

### Bundle option ranges

For a product whose website price is `$228.00 - $291.00` and whose option bases span `$258.00 - $329.00`, the display is:

```text
Regular Price $258.00 - $329.00
Your Member Discount $30.00 - $38.00 [tag icon]
Your price:
$228.00 - $291.00
```

The calculation pairs the lowest base with the lowest displayed price and the highest base with the highest displayed price. It sorts the two resulting savings for display. **It does not compute savings for every option.** This assumes the more expensive option also has the higher base and does not account for intermediate options' savings.

Every resolved option must have a base price, and both endpoint bases must exceed their corresponding prices. Otherwise no block appears. `{percent}` for a range uses the larger endpoint saving divided by the highest base, rounded to a whole percent; it is not a percent range. The first nonempty label encountered in the option list supplies a range's label override.

When selection changes the detail page to a single price, matching uses the detail page identifiers. Check that the site's selected-item ID updates along with its price.

## Customer segments

The template searches `window.dataLayer` from newest to oldest for each configured top-level key. The newest object containing a key wins, even if its value is empty. These are literal key names, not dotted property paths. Matching trims whitespace and ignores case; boolean `true` and string `"true"` both match the default subscriber value.

| Segment | Default detection | Default English tag | Default Spanish tag |
| --- | --- | --- | --- |
| `member-sub` | `customerPriceType=Preferred`, subscription matches `true` | `Melaleuca Subscriber` | `suscriptor Melaleuca` |
| `member-nonsub` | Preferred, subscription absent or does not match | `Member` | `socio` |
| `direct-sub` | Known nonmatching member value, subscription matches | `Subscriber` | `suscriptor` |
| `direct-nonsub` | Known nonmatching member value, subscription absent or does not match | `Subscriber` | Empty |
| `unknown` | Member value missing, `null`, or empty string, regardless of subscription | Empty | Empty |

**Keep the English `direct-nonsub` tag as `Subscriber`.** The current running configuration intentionally shows “Your Subscriber Discount” for this segment, and the owner confirmed on December 3, 2026 that this wording should remain. The segment name describes detection from dataLayer; the displayed tag is configurable marketing copy and does not establish subscription eligibility. Spanish continues to use an empty tag for this segment, producing `Descuento` with the current locale settings.

The `discountLabelNoTag` field description mentions neither member nor subscriber, but the current English `direct-nonsub` configuration has a tag and therefore uses `discountLabel`. An empty tag, such as the default `unknown` configuration, uses `Discount` in English.

`segmentJson` looks up the exact segment, then `default`, then `{}`. It selects one whole object; it does not merge a segment object with `default`.

```json
{
  "member-sub": { "tag": "Melaleuca Subscriber" },
  "member-nonsub": { "tag": "Member" },
  "direct-sub": { "tag": "Subscriber" },
  "direct-nonsub": { "tag": "Subscriber" },
  "unknown": {},
  "default": {}
}
```

This is the current running configuration and matches the shipped segment defaults. To hide bundle comparisons for a segment in a future configuration, add `"hide": true` to that segment's object. Only boolean `true` activates `hide`; `"true"` does not. Hiding a segment leaves the native price visible and does not hide add-on comparisons.

## Language and label selection

Language comes from the newest dataLayer `uiCulture`, falling back to `<html lang>` and then English. Only the first two lowercase characters matter: `es-US` becomes `es`. English uses the individual editor fields; other languages can override them through `localeJson`. Numbers always use `$` and US formatting, such as `$1,000.00`, including Spanish.

For discount wording, the selection order is:

1. A per-item `label`, using the current language then `en` if the label is an object.
2. If no tag is available and the no-tag label is nonempty, `discountLabelNoTag` or its locale override.
3. Otherwise, `discountLabel` or its locale override.

Tokens are substituted after selecting the label. Text is inserted as text, not interpreted as HTML.

Locale objects can override `discountLabel`, `discountLabelNoTag`, `cardBaseLabel`, `cardPriceLabel`, `detailBaseLabel`, `detailPriceLabel`, `shelfSaveLabel`, `addOnRegularLabel`, `addOnSaleLabel`, and `tags`.

When a locale has a `tags` object, missing segment tags become empty; they do not fall back to English. A configured non-English locale without `tags` also suppresses English tags. Without any locale entry, English fields and tags are used. Change both English and locale copy when updating a promotion. Historical approval notes in TEMPLATE-CONFIG identify some Spanish labels as placeholders; their presence in defaults does not establish approval.

## Optimizely field reference

Defaults below come from [form-schema.json](form-schema.json). Changes to schema defaults should be checked against any previously saved instance values.

### Prices and customer detection

| Field name | Default | Purpose |
| --- | --- | --- |
| `pricingJson` | `{}` | Bundle base-price object. No bundled sample prices are loaded automatically. |
| `pricingUrl` | Empty | Optional JSON endpoint overriding local bundle entries. |
| `addOnJson` | `{}` | Add-on regular-price object; enables add-on matching when it contains valid entries. |
| `memberKey` | `customerPriceType` | Top-level dataLayer key for membership. |
| `memberValues` | `Preferred` | Comma-separated membership matches. |
| `subscriberKey` | `hasRiverbendSubscription` | Top-level dataLayer key for subscription. |
| `subscriberValues` | `true` | Comma-separated subscriber matches. |
| `segmentJson` | Tags shown in the segment table; `unknown` and `default` are `{}` | Segment-specific `tag` and `hide`. |
| `localeJson` | Spanish labels and tags described above | Language-specific labels; inspect the schema for the full JSON string. |

### Labels and layout

| Field name | Default | Purpose |
| --- | --- | --- |
| `layout` | `final` | Bundle layout: `final`, `compact`, `mockup`, or `stacked`. |
| `rowOrder` | `base-first` | Bundle base/discount row order; alternative `discount-first`. |
| `discountLabel` | `Your {tag} Discount` | Bundle discount text with optional tokens. |
| `discountLabelNoTag` | `Discount` | Bundle discount text when the segment has no tag. |
| `cardBaseLabel` | `Regular Price` | Bundle base label on cards. |
| `cardPriceLabel` | `Your price:` | Bundle native-price label on cards; empty hides the label. |
| `detailBaseLabel` | `Regular Price` | Bundle base label on detail pages. |
| `detailPriceLabel` | `Your price:` | Bundle native-price label on detail pages; empty hides the label. |
| `addOnRegularLabel` | `Regular Price` | Add-on comparison label on cards, detail pages, and enabled shelf. |
| `addOnSaleLabel` | `Black Friday Sale Price:` | Own line above native add-on price on cards/detail; empty hides only this label. |
| `showIcon` | `yes` | Bundle icon in final/compact/mockup and shelf displays; `no` removes it. Stacked and add-on displays have no icon. |
| `iconType` | `tags` | Double tag; `tag` selects a single tag. |
| `strikeBase` | `no` | Bundle base strike-through. Shelf bundle bases are always struck; add-ons are never struck. |
| `shelfEnabled` | `off` | `on` enables both pricing modes on matching shelf cards. |
| `shelfSaveLabel` | `Save` | Text before bundle shelf savings; empty shows amount only. |

`final` puts labels before amounts and colors the native price. `compact` puts values before small trailing labels and an icon before savings. `mockup` supports an enlarged base amount and leading discount icon. `stacked` places labels and amounts on opposite sides and adds a price caption inside the injected block. Row order applies to all four bundle layouts. Compact/mockup add native-price labels after the price; their native prices retain site styling. Shelf and add-on displays use their own layouts regardless of `layout`.

### Appearance and developer selectors

| Field name | Default | Purpose |
| --- | --- | --- |
| `baseColor` | `#252525` | Comparison amounts; also the bundle shelf struck price. |
| `discountColor` | `#c00000` | Bundle discount amounts/row styling and shelf savings. Final/compact labels use `labelColor`. |
| `iconColor` | `#E01010` | Bundle icon color where its layout provides an explicit icon color. |
| `priceColor` | `#30862D` | Native bundle prices in final layout and enabled shelf. |
| `labelColor` | `#252525` | Small/final labels, native-price captions, and add-on regular labels. |
| `addOnSaleColor` | `#c00000` | Native add-on sale price and sale label. |
| `fontSize` | `16px` | Injected block font size; bundle discount and shelf sizes scale down from it. |
| `debug` | `off` | `on` logs context and shown/skipped decisions, prefixed `[rbpd]`. |
| `cardSelector` | `article.m-rbProdCard` | Cards to process, excluding shelf matches. |
| `cardPriceSelector` | `.m-rbProdCard__priceTwoLines` | Insertion anchor within a card; also used in injected CSS. |
| `detailPriceSelector` | `.m-productDetailPrice` | First matching detail-price insertion anchor; also used in CSS. |
| `shelfCardSelector` | `.o-featuredProducts.-shelf article.m-rbProdCard` | Shelf cards to process or exclude from ordinary processing. |

Use valid CSS values such as `16px` and `#c00000`. The code filters style strings but does not fully validate CSS. Leave selectors simple unless the resulting query and adjacent-sibling CSS have both been checked. Invalid selectors can stop execution.

## Source files and build workflow

| File | Responsibility |
| --- | --- |
| [template-meta.json](template-meta.json) | Widget name, description, and editor page URL. The UAT URL is an editing aid, not runtime targeting. |
| [form-schema.json](form-schema.json) | Author-facing field definitions, choices, and defaults. |
| [tmpl-rbpricedisplay-v3-html.html](tmpl-rbpricedisplay-v3-html.html) | Intentionally empty: JavaScript constructs display nodes. |
| [tmpl-rbpricedisplay-v3-css.css](tmpl-rbpricedisplay-v3-css.css) | Shared block/layout styles plus card layout adjustments. |
| [tmpl-rbpricedisplay-v3-applyJS.js](tmpl-rbpricedisplay-v3-applyJS.js) | Configuration parsing, data lookup, calculations, DOM rendering, dynamic CSS, and update lifecycle. |
| [tmpl-rbpricedisplay-v3-resetJS.js](tmpl-rbpricedisplay-v3-resetJS.js) | Observer/timer cleanup and removal of injected nodes/styles. |
| [tmpl-rbpricedisplay-v3-optimizely-import.json](tmpl-rbpricedisplay-v3-optimizely-import.json) | Generated consolidated widget; the file to import. |
| [sample-pricing-data.json](sample-pricing-data.json), [sample-addon-pricing-data.json](sample-addon-pricing-data.json) | Reference price data with provenance notes; not runtime inputs. |
| [TEMPLATE-CONFIG.md](TEMPLATE-CONFIG.md) | Copyable campaign field values and historical decisions. |

Edit component files, then run from the repository root:

```powershell
node --check tmpl-rbpricedisplay-v3/tmpl-rbpricedisplay-v3-applyJS.js
node --check tmpl-rbpricedisplay-v3/tmpl-rbpricedisplay-v3-resetJS.js
node build.js tmpl-rbpricedisplay-v3
```

There is currently no Riverbend v3 npm build shortcut. The root build script requires the metadata, schema, and all four component files, normalizes CRLF to LF, and writes the import JSON. It does not embed documentation or sample files. Commit source changes together with regenerated import JSON. Import into the intended Optimizely environment and complete browser preview QA before publishing.

Do not edit only the generated JSON: the next build will replace those changes. The root `decompose.js` can split an exported widget into components, but overwrites files in the export's directory; use a separate folder when comparing a live export against repository source.

## Runtime walkthrough

### Startup and shared state

The apply script is a self-contained function using the Optimizely-provided `extension` object. It stores state under `window.__ovw[String(extension.$instance)]`. `window.__rbpdOwner` allows one active instance per page; a different active instance warns and exits. Reapplying the same instance disconnects its old observer, clears its timers, replaces its async token, and removes existing injected displays/styles.

`parseJson()` warns on malformed JSON and falls back to an empty object. Price parsers ignore invalid entries. Valid JSON is not full schema validation; fields should contain objects of the documented shape.

### Identify a product

The ordered identifiers matter: bundle lookup uses the first identifier with a base; add-on lookup searches the same list for an add-on entry before bundle lookup occurs.

| Surface | Identifier order and dependencies |
| --- | --- |
| Card | Number from the first image's `/products/<digits>` URL; slug from the first link; then API SKUs when add-ons are configured. API matching uses link slug, then normalized `.m-rbProdCard__title`. |
| Detail | Newest `ecommerce.detail.products[0].id` in dataLayer; `Item: <digits>` text in `.o-productDetails__details, .o-productDetails`; first product image number in `.o-productDetails`; pathname slug; then a single embedded PDP SKU when add-ons are configured. |
| Shelf | `data-productid` first, followed by card identifiers. |

Add-ons can reuse older product images, which is why API/PDP identifiers are important. Detail option SKUs come from `#data-configurator-pdp`, parsed as `Data.Products[].Sku`. A bundle range card gets option SKUs from its link slug in the category lookup; unlike add-on card identification, that range lookup does not fall back to title.

### Load category SKU groups

`loadGroups()` finds an `application/json` script whose ID starts with `RiverbendCategory-Listing` and reads `Data.CategoryPageId`. It requests:

```text
/api/riverbendcategory/search/<category-id-without-dashes>
  ?isLvipPromotion=false
  &sc_itemid=<encoded-braced-category-guid>
  &sc_lang=<dataLayer-uiCulture-or-en-US>
  &sc_site=riverbendsteaksUs
```

The actual URL is one line. Fetch includes credentials and checks HTTP success. The response contract is `Cards[].InnerData.Data` containing `Products[].Sku`, `PdpLink`, and `Title`.

Groups are cached in `sessionStorage` under `rbpd-groups2:<lowercase-category-hex>:<culture>` for 30 minutes. Storage failures are ignored. The current instance store also retains group state; it does not automatically refresh it on language or client-side category changes. A failed lookup is not retried by `loadGroups()` while that state remains set.

Bundle range cards trigger lookup when needed. Configured add-ons trigger lookup for cards even without ranges, and ordinary card processing waits while the request is loading, for up to about three seconds. Detail and shelf processing continue during that wait. The hold is evaluated on subsequent runs; it is not a fetch timeout or cancellation. A later successful response can still update cards.

### Decide and render

`run()` selects segment and language, injects language-dependent CSS, scans cards, processes the first detail block, and optionally scans the shelf. Native price text comes from `.m-rbProdCard__price.-primary`, `.m-productDetailPrice__primaryPrice`, or shelf `.m-rbProdCard__text.-price`, with insertion-container fallbacks.

`parsePrices()` strips commas and reads numbers from that text. A range is recognized when the last number exceeds the first. `decide()` chooses add-on, single bundle, or range bundle mode and returns display values or a skip reason. `apply()` then applies bundle segment hiding and inserts/replaces/removes the display immediately before the native price anchor.

Generated blocks carry `data-rbpd`; their `data-rbpd-price` signature combines base display, discount display, segment, surface, and language. An unchanged signature avoids unnecessary replacement. Layout/configuration changes require reapplication; the signature does not contain every label, style, identifier, or mode.

`build()`, `buildShelf()`, and `buildAddOn()` create text nodes and decorative SVG icons (`aria-hidden="true"`). Block colors and sizing use CSS custom properties. `injectStyle()` creates a `<style data-rbpd-style>` for native-price colors and `::before`/`::after` labels. Those selectors depend on the injected block remaining the native price anchor's immediate previous sibling.

### Respond to page changes and reset

A `MutationObserver` watches the whole document for child additions/removals, text changes, and `src` attribute changes. Runs are debounced by 50 ms. A separate 500 ms interval runs 40 times, covering approximately the first 20 seconds while prices and dataLayer signals arrive. The observer continues afterward.

Changing only dataLayer or `<html lang>` after that polling window does not itself trigger a run: neither is directly subscribed to. Another observed DOM change or a fresh apply is needed. Successful asynchronous price/group responses call `run()` only if their instance/token is still active.

Reset disconnects the current store's observer, clears timeout/interval, removes **all** `[data-rbpd]` and `[data-rbpd-style]` nodes, deletes the instance store, and releases ownership if that instance owns it. Native amounts need no restoration because the script never rewrites them. The JavaScript reset does not explicitly remove the separately supplied static extension stylesheet; test Optimizely's extension CSS removal in preview. Session group caches and `window.rbBasePrices` remain.

## Maintenance considerations

- **Page-specific contracts:** Image paths, English `Item:` text, dataLayer product IDs, embedded JSON, API response properties, and internal price selectors are hardcoded in addition to the four editable selectors. Update and test these together after site changes.
- **US pricing assumptions:** Parsing expects US-style positive price text. It strips commas and does not distinguish negative signs or unrelated numbers in fallback containers. Formatting always adds `$`; there is no currency conversion.
- **Comparison validation:** There is no maximum-discount cap, authoritative-price check, or full data schema validation. Incorrect but positive reference prices can produce misleading savings.
- **Range assumptions:** Endpoint pairing is an approximation, as explained above. Resolve actual per-option prices if future requirements need accurate savings extrema or percent ranges.
- **Lifecycle state:** Group lookup state survives same-instance reapplication because the store is reused. Category/language changes and API failure recovery may require resetting/reinitializing that state. Reset is a full teardown, including deletion of the instance store.
- **Shared cleanup:** Injected node/style markers are page-wide. Resetting a second instance that was blocked by ownership can still remove the active owner's blocks/styles. Avoid overlapping instances; if concurrent copies become a requirement, scope markers and cleanup by instance and revisit ownership.
- **Rendering signature:** Include mode, labels, and relevant configuration/data identity if future updates must replace a block when displayed numbers stay the same. Async data can otherwise change a label or mode without changing the current signature.
- **Static CSS scope:** The grid flex alignment rules apply to all matching grid cards, even those without a comparison block. The `:has()` rule tightens spacing under option links when a display follows. Verify both decorated and undecorated cards across supported browsers.
- **Accessibility:** Some labels are CSS-generated content. Check the rendered experience with supported assistive technology; visible labels are not dedicated DOM text nodes next to the native amount.
- **Remote base data:** The optional price fetch calls `r.json()` without an HTTP-status check, timeout, or explicit credentials option. It differs from the category fetch. Add those behaviors deliberately if needed.
- **Version wording:** `VERSION` is `3.0.3`, while the apply script's opening comment still says v2 and some schema descriptions reflect older behavior. Use executable branches and current schema defaults when reconciling changes.

## Preview checklist

Use representative test products and account states; syntax/build checks alone cannot verify website data contracts.

| Check | Expected result |
| --- | --- |
| New instance with both price fields `{}` | Native prices remain; no comparison blocks. |
| Bundle base 250, native price 220 | Base `$250.00`, savings `$30.00`, native amount unchanged. |
| Missing base, base equal to price, base below price, or no positive native price | No injected comparison or associated native-price caption/color. |
| All five segment outcomes | Correct tags, no-tag text, and bundle hide behavior; English `direct-nonsub` shows “Your Subscriber Discount,” while Spanish uses `Descuento` with current locale settings. |
| Add-on with valid regular price; bundle segment hidden | Add-on still displays; sale color/label correct; native amount unchanged. |
| Same identifier in both datasets | Add-on rules win, including when they cause the display to be skipped. |
| Range product with all bases, then one missing base | Correct endpoint comparison; missing option suppresses entire block. |
| Detail option selection | Correct selected SKU/base and savings after native price changes. |
| English and Spanish | Correct labels/tags, no unintended English tags, US money formatting. |
| Shelf off, then on | Off leaves shelf undecorated; on uses compact layouts; add-on shelf has no sale caption. |
| Add-on card with reused image or no product link | API slug/title matching finds the intended SKU. |
| API slow/failing, blocked storage, warm and expired cache | Expected delayed/skipped cards; native site remains usable; inspect console reasons. |
| Late rendering, lazy-loaded images, filtering, and navigation | Displays update without duplicates; verify category/locale state on client-side navigation. |
| Narrow mobile and desktop, short and long labels | Amounts and icons stay legible; title/item spacing and card alignment hold. |
| Reapply and undo in preview | No duplicate blocks, obsolete captions, active timers, or persistent extension CSS effects. |
| Two overlapping extension instances | Second warns; verify reset interactions before allowing overlap. |

## Troubleshooting

Turn `debug` to `on`, open the browser console, and filter for `[rbpd]`. Logs include runtime version, segment, language, base-price count, resolved identifiers, and changes in shown/skipped decisions. Identical outcomes are deduplicated. Warnings for malformed JSON, failed fetches, or competing instances appear even with debug off.

| Symptom or log | Likely cause and next check |
| --- | --- |
| Nothing displays anywhere | Both datasets may still be `{}`. Check saved fields, page targeting, anchors, and whether another instance owns the page. |
| `skipped: no base price in data` | Compare the logged identifiers against JSON keys; inspect image number versus real SKU. |
| `skipped: price not found on page` | Check native price markup and the hardcoded primary-price selectors/fallback text. |
| `is not above price` | The configured reference is equal to or below the native price. Verify both values. |
| `segment ... is set to hide` | Review the selected segment object and boolean `hide`. Add-ons should bypass this rule. |
| Range option unknown or missing a base | Check embedded PDP data/category API and provide bases for every option SKU. |
| Bundle blocks appear before add-ons or are delayed | Inspect group lookup timing and the three-second card hold; check API/cache resolution. |
| Add-on shows nothing despite correct regular price | Confirm its real SKU is resolved. Reused photo IDs and missing category context can prevent matching; genuine ranges are skipped. |
| Unexpected subscriber wording | Inspect newest top-level dataLayer values, accepted value lists, and locale tags. English `direct-nonsub` intentionally uses `Subscriber`. |
| Spanish retains seasonal wording | Update `localeJson.addOnSaleLabel` under `es` as well as the English field. |
| Price/label does not update after customer or language change | Check the 20-second polling limit and whether an observed DOM mutation occurred; reapply if necessary. |
| API results remain stale | In QA, reset/reapply and clear the relevant `rbpd-groups2:` session cache entry if needed; inspect retained group state. |
| Comparison appears but native price lacks label/color | Check immediate-sibling relationships, nested price selectors, injected style, and overriding site CSS. |

Return debug logging to `off` after QA. Keep this guide, schema defaults, campaign field reference, and generated import JSON aligned when behavior changes.
