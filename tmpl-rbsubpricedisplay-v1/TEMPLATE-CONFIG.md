# tmpl-rbsubpricedisplay-v1 — template field values

Subscription page price display (`/subscription?step=Choose`). This is a separate template from `tmpl-rbpricedisplay` (category pages), and both can run on the site at once.

**On each subscription bundle card,** right below the Frequency dropdown and above the Select button (moved there in v1.2 after feedback; v1.0–1.1 put it under the weight line), it shows the following for the **selected frequency**:

- Regular Price $125.00
- Your Melaleuca Subscriber Discount $22.00 [tag]
- Your price: $103.00

These update when the frequency changes. Each frequency is its own SKU (1 / 2 / 3-month). The template reads them from the page's inline data `#riverbend-subscriptionProducts`. The customer price comes from the selected Frequency option.

**Campaign:** target the URL path containing `/subscription` (path only, no host, so it works with and without www). Use one copy of the template per page.

### pricingJson
Base Price Data (JSON), keyed by **frequency SKU**. Every frequency that should show a block needs its own base. A 0 or a missing SKU means no block for that frequency. The real Red Label prices are still **pending**; see `sample-subscription-pricing-data.json` for the full SKU list with 0 placeholders.

| Bundle | 1 month | 2 months | 3 months |
|---|---|---|---|
| Griller's Delight | 80110 | 80111 | 80184 |
| Ranchers Choice | 80096 | 80097 | 80183 |
| New York Strip+ | 80019 | 80020 | 80179 |
| Ribeye+ | 80043 | 80044 | 80182 |
| Ribeye++ (not shown as a card on UAT) | 80023 | 80024 | — |
| Filet and Sirloin+ | 80021 | 80022 | 80180 |
| 81/19 Ground Beef | 80015 | 80016 | 80177 |
| Essentials | 80017 | 80018 | 80178 |
| Smokers | 80025 | 80026 | 80181 |
| The Cowboy | 80147 | 80148 | 80189 |

Shape: `{"80110": 125, "80111": 133}` or `{"80110": {"base": 125, "label": "optional full discount label"}}`.

### Segment fields (memberKey, memberValues, subscriberKey, subscriberValues, segmentJson)
These are the same values and behavior as the bundle template:
- `customerPriceType`, `Preferred`, `hasRiverbendSubscription`, `true`
- `{"member-sub":{"tag":"Melaleuca Subscriber"},"member-nonsub":{"tag":"Member"},"direct-sub":{"tag":"Subscriber"},"direct-nonsub":{"tag":"Subscriber"},"unknown":{},"default":{}}`

Unknown or untagged customers see a plain "Discount".

### localeJson
```json
{"es":{"baseLabel":"Precio regular","discountLabel":"Su descuento de {tag}","discountLabelNoTag":"Descuento","priceLabel":"Su precio:","optionSaveFormat":"{text} (Ahorre {amount})","tags":{"member-sub":"suscriptor Melaleuca","member-nonsub":"socio","direct-sub":"suscriptor","direct-nonsub":"","unknown":""}}}
```
"Precio regular", "Su precio:" and "Descuento" are unapproved placeholders, as on the bundles.

### Labels and style (defaults match the bundle cards)
- `baseLabel`: `Regular Price`
- `discountLabel`: `Your {tag} Discount`
- `discountLabelNoTag`: `Discount`
- `priceLabel`: `Your price:`
- `showIcon`: yes · `iconType`: tags · `strikeBase`: no
- Colors: base `#252525`, discount `#c00000`, icon `#E01010`, price `#30862D`, label `#252525`
- `fontSize`: `16px`

### optionSaveEnabled (v1.1)
Show savings in the Frequency dropdown. `off` (default) or `on`. When on, each option that has a discount gets the savings appended, e.g. "Every 1 Month - $103.00 (Save $22.00)". Options without a discount, and segments set to hide, keep the site's text. The block above the dropdown still shows the full breakdown for the selected frequency. Reset restores the site's text.

`off`

### optionSaveFormat (v1.1)
Dropdown savings format. `{text}` = the site's option text, `{amount}` = that frequency's discount. Spanish is set in localeJson as `optionSaveFormat`, with the placeholder "{text} (Ahorre {amount})". Keep it short: on 270px cards the closed dropdown can cut off text past about 210–240px. A shorter alternative is `{text} (-{amount})`.

`{text} (Save {amount})`

### Advanced (leave at defaults)
- `cardSelector`: `article.m-rbProdCard.-subscriptionPage`
- `selectSelector`: `select.m-rbProdCard__select`
- `dataScriptId`: `riverbend-subscriptionProducts`
- `debug`: `off`. When on, the console logs `[rbsub] card 80110@2=80111 — shown/skipped: reason` for each card and frequency.

## Open items
- Red Label base prices for all frequency SKUs.
- Whether subscription-page labels should differ from the bundles (everyone on this page is subscribing).
- Spanish label approval.
