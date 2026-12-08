# tmpl-rbpricedisplay-v4 — template field values

v4 = v3.0.3 plus the **Add-on Style** setting (fields `addOnStyle`, `simpleAddOnJson`, `simpleAddOnPaths`, `simpleNameFormat`, `simpleWeightFormat`). Every v3 field and value below carries over unchanged.

Paste these campaign values into the template fields in Optimizely after confirming the prices and copy. These are not all schema defaults: `pricingJson` and `addOnJson` both default to `{}` in form-schema.json. The sample files are not loaded automatically.

See the [author and developer guide](README.md) for setup, all fields, calculations, segment behavior, code architecture, troubleshooting, and QA. It also explains differences between historical descriptions here and the current implementation.

### pricingJson  
Base Price Data (JSON, keyed by item number) — bundle Red Label base prices (V4.1 sheet row 8, plus 80231 = 250 and 80246 = 169 added later). Bundles only; add-ons go in addOnJson below.

```json
{"80066":215,"80068":210,"80124":169,"80160":258,"80196":135,"80197":160,"80226":268,"80227":329,"80231":250,"80242":167,"80246":169}
```

### pricingUrl  
Base Price Data URL (optional, same JSON shape; merged over the JSON above)

(leave blank)

### addOnJson  
Add-on Regular Prices (JSON, keyed by item number) — the same for every customer (no member/subscriber tiers). Cards, detail pages and the shelf show "Regular Price $X" in black and the site's price as the red "Black Friday Sale Price". Prices updated 2026-11-25.

```json
{"80252":23.85,"80253":17.49,"80250":31.49,"80251":22.49,"80248":11.49,"80249":8.49}
```
(80252 / 80253 NY Strip 14 / 10 oz · 80250 / 80251 Filet 8 / 6 oz · 80248 / 80249 Sirloin 8 / 6 oz)

### addOnRegularLabel  
Add-on: Regular Price label

`Regular Price`

### addOnSaleLabel  
Add-on: Sale Price label (shown on its own line above the sale price; blank = none). Change after Black Friday.

`Black Friday Sale Price:`

### addOnSaleColor  
Style: Add-on Sale Price Color (the sale label and price)

`#c00000`

### addOnStyle  
Add-on Style. `blackfriday` = the v3 display above (Regular Price + red sale price, uses addOnJson). `simple` = add-on category cards show NAME / "Min. X oz each" / the site's price (from ERP) / Select; the long title, "1 item" and any price data are not used. addOnJson is ignored in Simple; detail pages and the shelf show nothing extra for add-ons.

`simple`

### simpleAddOnJson  
Simple add-on cards (JSON): which item numbers get the Simple card. A list is enough; name and weight come from the card title ("Riverbend Ranch Black Label: Filet Mignon Steak - 6 oz" -> "FILET MIGNON STEAK(S)" / "Min. 6 oz each"). To override per SKU: `{"80251":{"name":"Filet Mignon Steak(s)","weight":"Min. 6 oz each","es":{"name":"...","weight":"..."}}}`.

```json
{"80252":{"es":{"weight":"Mín. 14 oz c/u"}},"80253":{"es":{"weight":"Mín. 10 oz c/u"}},"80250":{"es":{"weight":"Mín. 8 oz c/u"}},"80251":{"es":{"weight":"Mín. 6 oz c/u"}},"80248":{"es":{"weight":"Mín. 8 oz c/u"}},"80249":{"es":{"weight":"Mín. 6 oz c/u"}},"80255":{"weight":"Min. 16 oz each","es":{"weight":"Mín. 16 oz c/u"}}}
```
80255 has no weight in its title, so its weight is set here (2026-12-03: "Min. 16 oz each"). Its name still comes from the title.
Spanish titles on UAT have NO weight (e.g. "Filetes miñón" for both 8 oz and 6 oz), so every SKU needs an `es` weight; without it, Spanish cards show no weight line. Spanish wording "Mín. X oz c/u" is an unapproved placeholder.

### simpleAddOnPaths  
Simple add-on pages (comma list; the page path must contain one). Limits Simple to Holiday Gifting even if the campaign targets other pages.

`/holiday-gifting`

### simpleNameFormat  
Simple add-on: name format (`{name}` = title without the brand prefix and weight). Shown in uppercase.

`{name}(s)`

### simpleWeightFormat  
Simple add-on: weight format (`{weight}` = e.g. "6 oz"; blank = no weight line)

`Min. {weight} each`

### memberKey  
Segment: Member dataLayer key

`customerPriceType`

### memberValues  
Segment: Member values (comma list; anything else = Direct/non-member)

`Preferred`

### subscriberKey  
Segment: Subscriber dataLayer key

`hasRiverbendSubscription`

### subscriberValues  
Segment: Subscriber values (comma list; anything else = Non-Subscriber)

`true`

### segmentJson  
Segment settings (JSON). Keys: member-sub, member-nonsub, direct-sub, direct-nonsub, unknown, default. Props: tag (text for {tag}), hide (true = show nothing). No tag = plain "Discount".

```json
{"member-sub":{"tag":"Melaleuca Subscriber"},"member-nonsub":{"tag":"Member"},"direct-sub":{"tag":"Subscriber"},"direct-nonsub":{"tag":"Subscriber"},"unknown":{},"default":{}}
```

Keep `direct-nonsub` tagged `Subscriber` in English. This matches the running configuration; the owner confirmed on 2026-12-03 that “Your Subscriber Discount” should remain for this segment. The tag controls display copy, not subscription eligibility. The current Spanish locale leaves this segment's tag empty and shows `Descuento`.

### localeJson  
Locale text (JSON by language code, e.g. es). Overrides the English labels when uiCulture is that language.

```json
{"es":{"discountLabel":"Su descuento de {tag}","discountLabelNoTag":"Descuento","cardBaseLabel":"Precio regular","cardPriceLabel":"Su precio:","detailBaseLabel":"Precio regular","detailPriceLabel":"Su precio:","tags":{"member-sub":"suscriptor Melaleuca","member-nonsub":"socio","direct-sub":"suscriptor","direct-nonsub":"","unknown":""},"shelfSaveLabel":"Ahorre","addOnRegularLabel":"Precio regular","addOnSaleLabel":"Precio de oferta de Viernes Negro:","simpleNameFormat":"{name}","simpleWeightFormat":"Mín. {weight} c/u"}}
```
v4: `simpleNameFormat` / `simpleWeightFormat` for Spanish are unapproved placeholders.

### layout  
Layout

`final`

### rowOrder  
Row Order

`base-first`

### discountLabel  
Discount Label (tokens: {tag} segment tag, {percent}, {amount}). A per-SKU "label" in the data overrides this.

`Your {tag} Discount`

### discountLabelNoTag  
Discount Label when there is no segment tag (for example, unknown). English `direct-nonsub` has the `Subscriber` tag in the current configuration, so it uses `discountLabel` instead.

`Discount`

### cardBaseLabel  
Card: Base Price Label

`Regular Price`

### cardPriceLabel  
Card: Price Label (blank = none)

`Your price:`

### detailBaseLabel  
Detail Page: Base Price Label

`Regular Price`

### detailPriceLabel  
Detail Page: Price Label (blank = none)

`Your price:`

### showIcon  
Tag Icon

`yes`

### iconType  
Tag Icon Style

`tags`

### strikeBase  
Strike-through

`no`

### baseColor  
Style: Base Price Color

`#252525`

### discountColor  
Style: Discount Color

`#c00000`

### iconColor  
Style: Tag Icon Color

`#E01010`

### priceColor  
Style: Price Color (final layout; applied to prices that show a discount)

`#30862D`

### labelColor  
Style: Small Label Color

`#252525`

### fontSize  
Style: Font Size

`16px`

### shelfEnabled  
Show on Add to Cart shelf — `on` adds a compact line to the "You May Also Like" cards in the cart shelf: struck base price, "Save $X", tag icon; the price turns green. Uses the same Base Price Data and segment settings.

`off`

### shelfSaveLabel  
Shelf: Save label — text before the discount amount ("Save $30.00"); blank = amount only. Spanish comes from `shelfSaveLabel` in Locale text (placeholder "Ahorre", not yet approved).

`Save`

### shelfCardSelector  
Shelf Card Selector (leave as is)

`.o-featuredProducts.-shelf article.m-rbProdCard`

### debug  
Debug logging Use `on` in preview/QA; keep `off` for launch.

`off`

### cardSelector  
Product Card Selector

`article.m-rbProdCard`

### cardPriceSelector  
Card Price Block (inserted before this)

`.m-rbProdCard__priceTwoLines`

### detailPriceSelector  
Detail Page Price Block (inserted before this)

`.m-productDetailPrice`

## Decisions (as of 2026-10-28)

- **Current English direct-nonsub wording (retained 2026-12-03):** Keep `"direct-nonsub":{"tag":"Subscriber"}` and the resulting “Your Subscriber Discount” label, as confirmed by the owner for the running configuration. This records the current wording decision separately from the historical approvals below. Spanish locale tags remain unchanged.

- **Approved discount labels (2026-10-29):** Member + subscriber → "Your Melaleuca Subscriber Discount"; Member only → "Your Member Discount"; Subscriber only (Riverbend-only) → "Your Subscriber Discount". Neither/unknown ("Discount") was not part of the approval.
- **Approved es-US discount labels (2026-10-29):** "Su descuento de suscriptor Melaleuca", "Su descuento de socio", "Su descuento de suscriptor". Still placeholder (not yet translated/approved): "Precio regular", "Su precio:", "Descuento".
- **Finalized card design (2026-10-29):** `final` layout — "Regular Price $X", "Your … Discount $X [tag icon]" in red, "Your price:" + green price; same labels on detail pages.

- **Unknown customers** (no price type signal) see a plain "Discount" — `"unknown":{}` in Segment settings.
- **No max-discount cap.** Placeholder or wrong base prices are not blocked automatically; review the pricing JSON before publishing.
- **Multi-option products (v2.2.0, 2026-10-30):** base prices are per option SKU (e.g. Prime Rib 80160/80226/80227). When the page shows a price range, the block shows a Regular Price range and a discount range (lowest price paired with lowest base, highest with highest), e.g. "Regular Price $258.00 - $329.00 / Discount $30.00 - $38.00". Option SKUs come from the category API on cards and the embedded product data on detail pages. Every option needs a base in Base Price Data, otherwise the block is hidden on that product. After an option is selected on the detail page, that option's single base and discount show.
- **API Regular price** is not used as the base price for now; possible future feature.

