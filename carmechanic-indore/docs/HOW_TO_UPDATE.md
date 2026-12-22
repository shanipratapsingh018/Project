> v1.7.0: run `npm run build` after content edits. Add only genuine Car Repair Wala customer reviews with owner approval and customer permission. Reviews and ratings from other garages are removed. The location link follows the owner-supplied Google Business Profile; a full-address Maps search is retained as a fallback.

# How to update prices, PIN codes, gallery photos and reviews

## 0. Prices — `rate-card.js`
Two ways:
- **In Excel / Google Sheets:** open `docs/rate-card/proposed_rate_card.csv`, change `labour_low`, `labour_high`,
  `parts_low`, `parts_high`, the three `*_factor` columns or `inspection_required`, save as CSV, then run
  `npm run import-rates -- docs/rate-card/proposed_rate_card.csv`.
  Blank labour → "Price on request"; blank parts → "parts quoted by model"; blank luxury factor → "Quote after inspection".
- **Directly:** edit the numbers in `public/assets/js/rate-card.js` (one line per service, IDs match the workbook).

Then run `npm test` and `npm run build`. The rate-card test compares the site with the CSV, so if you edited
`rate-card.js` directly, export the same numbers into the CSV too (or the test will tell you which figures differ).

PIN codes, photos and reviews live in their own data files in `public/assets/js/`. Edit, save, upload the file.
Run `npm run build` after changing gallery photos (the cards are part of the pages) or the number of covered PINs
(quoted in the homepage/pickup text). Reviews need no rebuild.

## 1. Pickup & drop PIN codes — `service-areas.js`
- **Add a covered PIN:** add it to `coveredPins` (6 digits, in quotes). Remove it from `pendingPins` if it is there.
- **Remove a PIN:** delete it from `coveredPins`. Customers entering it then see
  "Your location is not in our confirmed service list yet. Contact us to check availability."
- **Locality names** (what customers can type instead of a PIN): add `["Name", "452xxx"]` to `localities`.
- **Pickup charge:** set `freePickupInCoveredArea: false` if covered areas are no longer free;
  the estimator then shows "Pickup charge to be confirmed".
- **Messages:** all checker texts are in `messages`.
- After editing, run `npm test` — the area tests check every covered PIN is a valid 6-digit code.

Currently covered (16, from India Post data): 452001, 452002, 452003, 452005, 452006, 452007,
452009, 452010, 452011, 452012, 452013, 452014, 452015, 452016, 452018, 452020.

**Still to verify**
- `452004` and `452008` appear in one directory only, not in the India Post post-office list. They sit in `pendingPins` and are shown as "not in confirmed list".
- `452016` and `452020` include outlying villages (e.g. Sanawadia, Kanadia, Palda, Tillor, Datoda, Kelod Kartal). Confirm the garage really picks up from the furthest of these; if not, remove the PIN or tell customers at booking.
- `452017` and `452019` are not listed by any source and are treated as not covered.
- The rest of Indore district (453xxx: Mhow, Sanwer, Depalpur, Hatod) and Pithampur are deliberately not covered.
- Re-check any PIN on the official India Post search: https://www.indiapost.gov.in

## 1b. Stock photos — `tools/photos.json`
- Run `npm run photos` once (on a computer with normal internet) to download them into `public/assets/img/photos/`.
- Replace any with your own: save as `public/assets/img/photos/<id>-800.jpg` and `<id>-1600.jpg`, set `"own": true`, run `npm run build`.
- Credits and licence: `docs/PHOTO_CREDITS.md`.

## 2. Before & After photos — `gallery.js`
1. Take before and after photos of the **same car** from the same angle, with the owner's permission. Blur number plates.
2. Resize to about 1200 × 900 px (4:3) and save as WebP or JPG under 200 KB, e.g.
   `public/assets/img/gallery/real/2026-11-swift-door-before.webp` and `…-after.webp`.
3. In `gallery.js`, copy any entry and change:
   - `id` (unique), `kind: "real"`, `group` (`body`, `clean` or `mech`), `serviceId` (an ID from rate-card.js, e.g. `BD-01`)
   - `before.src`, `after.src`, and descriptive `alt` text for each
   - `vehicle`, `duration`, `price` — only if accurate; leave `null` otherwise
   - `featured: true` to show it on the homepage
4. Real jobs automatically appear first and are labelled "Work done at our workshop" instead of "Illustrative example".
5. To retire an illustration, set its `show: false`.

The current sample pairs are in `public/assets/img/gallery/samples/` (from the owner's zip of 29 Oct 2026).
Square-ish photos work best: gallery tiles are shown 1:1 and cropped to fill.

## 3. Customer reviews — `reviews.js`

1. Customers can fill in the form at `reviews.html#write-review` and send the prepared message
   on WhatsApp. The website does not automatically save or publish a submission.
2. Publication permission is **optional and unchecked**. If the message says private feedback,
   do not publish it. All ratings follow the same process; do not redirect unhappy customers
   away from the public-review option.
3. After checking a genuine Car Repair Wala review and the customer's permission, add an entry:
   `name`, `rating` (1–5), `service`, optional `vehicle` and `date`, `text` (their words),
   `source` (for this form, "Website via WhatsApp"), `isSample: false`, `approved: true`, `consent: true`.
   Remove personal contact details and keep `showSamples: false`.
4. The owner-supplied Google sharing link is in `config.js → business.googleBusinessProfileUrl`; `googleProfileUrl` is an optional override. The separate Google button
   is labelled "Car Repair Wala on Google". It is not assumed to open the review composer.
5. Put an actual Google Business Profile → Ask for reviews URL in `googleReviewUrl` to enable
   the separate "Review on Google" action. Website feedback remains available.

6. Reviews posted on our own Google Maps listing: copy the words exactly, use `source: "Google"`,
   `isSample: false`, `approved: true`, the name shown there, and optionally `date` and `url` (https link to
   the review or the reviewer). `consent` is not needed because the review is already public on Google.
   Add every review, not only the good ones, newest first: the homepage shows the first 3 and the
   Reviews page shows all. Update `snapshot` (rating, count, date) at the same time.

Never copy another garage's reviews or publish feedback without customer permission.
Do not add unsupported ratings or counts to structured data.

## Google Analytics

`config.js → business.googleAnalyticsId` takes the GA4 Measurement ID (`G-…`); run `npm run build`
afterwards so the privacy page mentions it. Only the live domain is counted. Events: `call_click`,
`whatsapp_click` (button taps, not sent messages) and `booking_request` (accepted online bookings).

**Before turning it on:** in Google Analytics → Admin → Data streams → Web → Enhanced measurement,
switch off **Outbound clicks** and **Form interactions**. WhatsApp links carry the customer's name and
number in the link, and Outbound clicks would send that link to Google.

## 4. Hours

`business.hours` uses `days: "Mo-Su"`, `open: "07:00"`, `close: "23:30"` and a readable label.
Run `npm run build` after changing hours so Contact, homepage, footer and structured data agree.

## 5. Homepage service slider

Edit `tools/workshop-photos.json` (twenty service scenes), place the corresponding `-800.webp`
and `-1600.webp` files under `public/assets/img/workshop/`, and run `npm run build`. Titles
are shown below each picture; source information remains in the manifest and alt text.
Use `npm run test:gallery` to check navigation, wrapping, mobile widths and gallery actions.
The gallery page keeps its `gallery.html` URL and comparison filters under its new name.
Visible image example labels are removed by owner request; do not change source kinds or
claim the pictured sample jobs were actually performed at Car Repair Wala.

In v1.9.0 the homepage slider is a direct child of the hero grid and spans both columns.
The separate hero photo is removed. Home navigation uses the same orange colour on all pages.
