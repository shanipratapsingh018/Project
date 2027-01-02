/* CarMechanic Indore — front-end behaviour (no framework, no build step).
   Depends on config.js and pricing.js loaded first. */
(function () {
  "use strict";
  const C = window.CMI_CONFIG, PR = window.CMI_PRICING;
  if (!C || !PR) return;
  const B = C.business, F = window.CMI_FORMS;
  const today = () => F.today(B.timeZone || "Asia/Kolkata");
  const NAME_MSG = "Enter your full name (at least 2 letters).";
  const lastDay = () => F.addDays(today(), F.maxDaysAhead);
  function dateIssue(el) { el.min = today(); el.max = lastDay(); return F.dateError(el.value, el.min, el.validity.badInput, el.max); }
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    remove(k) { try { sessionStorage.removeItem(k); } catch (e) {} },
    lget(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    lset(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  const svcById = Object.fromEntries(C.services.map((s) => [s.id, s]));
  const brandById = Object.fromEntries(C.brands.map((b) => [b.id, b]));
  // Hindi search: a query typed in Devanagari is matched against the Hindi service names (hi.js loads on demand).
  const HINDI = /[\u0900-\u097f]/;
  function hindiSearchText(id) {
    const hi = window.CMI_HI || {}, s = svcById[id];
    return s ? [hi[s.name], hi[s.group], ...(s.includes || []).map((t) => hi[t])].filter(Boolean).join(" ") : "";
  }
  function needHindi(q, rerun) {
    if (!HINDI.test(q) || window.CMI_HI || !window.CMI_I18N || !window.CMI_I18N.load) return false;
    window.CMI_I18N.load().then(rerun, () => {});
    return true;
  }
  const LUX = ["bmw", "mercedes", "audi", "jaguar", "landrover", "lexus", "porsche", "volvo", "mini"];
  const RATE_V = (window.CMI_RATE_CARD && window.CMI_RATE_CARD.version) || "";
  function errorBox(el) {
    const parent = el.closest(".field, .qty-item") || el.parentElement;
    let box = $(".err", parent);
    if (!box) { box = document.createElement("p"); box.className = "err"; box.hidden = true; parent.appendChild(box); }
    if (!box.id) box.id = (el.id || el.name || "field") + "-error";
    box.setAttribute("aria-live", "polite");
    const ids = new Set((el.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean));
    ids.add(box.id); el.setAttribute("aria-describedby", [...ids].join(" "));
    return box;
  }
  function fieldError(el, message) {
    const box = errorBox(el); box.textContent = message || ""; box.hidden = !message;
    message ? el.setAttribute("aria-invalid", "true") : el.removeAttribute("aria-invalid");
    return !message;
  }
  function focusStep(step) {
    const heading = $(".step-title h3, .step-title h2, legend h2", step) || $("legend", step);
    if (heading) { heading.tabIndex = -1; heading.focus({ preventScroll: true }); }
  }

  /* ---------- Google Analytics (off until business.googleAnalyticsId is set) ----------
     Counts actions only. Never pass names, numbers, car details or message text to track(). */
  function track(event, params) { if (window.gtag) window.gtag("event", event, params || {}); }
  function mountAnalytics() {
    // Only the live site is counted, so local previews and tests never reach the reports.
    if (!/^G-[A-Z0-9]+$/.test(B.googleAnalyticsId || "") || location.origin !== new URL(B.siteUrl).origin) return;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag("js", new Date());
    window.gtag("config", B.googleAnalyticsId, { allow_google_signals: false, allow_ad_personalization_signals: false });
    const s = document.createElement("script"); s.async = true; s.src = "https://www.googletagmanager.com/gtag/js?id=" + B.googleAnalyticsId; document.head.appendChild(s);
    document.addEventListener("click", (e) => {
      const a = e.target.closest && e.target.closest("a[href]"); if (!a) return;
      if (a.protocol === "tel:") track("call_click");
      else if (a.hostname === "wa.me") track("whatsapp_click");
    }, true);
  }

  /* ---------- WhatsApp ---------- */
  function waUrl(text) { return "https://wa.me/" + B.whatsapp + (text ? "?text=" + encodeURIComponent(text) : ""); }
  window.CMI_waUrl = waUrl;
  function wireWhatsApp(root = document) {
    $$("[data-wa]", root).forEach((a) => {
      const svc = a.getAttribute("data-wa");
      const msg = a.getAttribute("data-wa-text") || (svc && svc !== "general"
        ? `Hello ${B.name}, I'd like a quote for: ${svc}.\nCar (make/model/year): \nArea / PIN: `
        : `Hello ${B.name}, I'd like to book a car service.\nCar (make/model/year): \nService needed: \nArea / PIN: `);
      a.href = waUrl(msg);
      a.target = "_blank"; a.rel = "noopener";
    });
    $$("[data-tel]", root).forEach((a) => { a.href = "tel:" + B.phoneE164; });
  }

  /* ---------- Footer "Open now / Closed now" from config hours, in the garage's time zone ---------- */
  function openStatus(hours, timeZone, now = new Date()) {
    const DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
    const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now).map((p) => [p.type, p.value]));
    const day = DAYS.indexOf(parts.weekday.slice(0, 2)), mins = Number(parts.hour) * 60 + Number(parts.minute);
    const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
    const covers = (spec) => String(spec).split(",").some((r) => {
      const [a, b] = r.trim().split("-").map((d) => DAYS.indexOf(d.slice(0, 2)));
      return b === undefined || b < 0 ? a === day : (a <= b ? day >= a && day <= b : day >= a || day <= b);
    });
    return (hours || []).some((h) => covers(h.days) && mins >= toMin(h.open) && mins < toMin(h.close));
  }
  function renderOpenStatus() {
    const els = $$("[data-open-status]");
    if (!els.length || !B.hours) return;
    let open;
    try { open = openStatus(B.hours, B.timeZone || "Asia/Kolkata"); } catch (e) { return; }
    els.forEach((el) => { el.textContent = open ? "Open now" : "Closed now"; el.classList.toggle("is-open", open); el.hidden = false; });
  }

  /* ---------- Service-area check (logic in area-check.js, data in service-areas.js) ---------- */
  const AREAS = window.CMI_AREAS, AREA = window.CMI_AREA;
  function checkArea(raw) { return AREA.checkArea(AREAS, raw); }
  function pickupWaText(r, query) {
    const where = r && r.pin ? `PIN ${r.pin}${r.locality ? " (" + r.locality + ")" : ""}` : r && r.locality ? r.locality : (query ? `"${query}"` : "my area");
    return `Hello ${B.name}, please confirm if pickup and drop is available for ${where}.\nCar (make/model): \nPreferred date: `;
  }
  function areaMessage(r, query, opts = {}) {
    if (!r) return "";
    const tone = r.status === "covered" ? "ok" : r.status === "not-listed" || r.status === "city" ? "warn" : "bad";
    const icon = r.status === "covered" ? "check" : r.status === "not-listed" || r.status === "city" ? "pin" : "info";
    const where = r.pin ? `<span class="status-pin">PIN ${esc(r.pin)}${r.locality ? " · " + esc(r.locality) : ""}</span>` : "";
    const extra = r.status === "covered" && r.free ? `<span>Free pickup &amp; drop within our confirmed Indore service area.</span>` : "";
    const btn = opts.noButton ? "" : `<a class="btn btn--wa btn--sm" data-area-wa target="_blank" rel="noopener" href="${waUrl(pickupWaText(r, query))}">${ICON.wa} ${r.status === "covered" ? "Request pickup on WhatsApp" : "Ask us on WhatsApp"}</a>`;
    return `<div class="status status--${tone}" role="status" data-area-status="${r.status}"><svg viewBox="0 0 24 24" aria-hidden="true" class="status-ico"><use href="#i-${icon}"/></svg><div>${where}<strong>${esc(r.message)}</strong>${extra}</div></div>${btn}`;
  }
  function renderAreas() {
    const byPin = {};
    AREAS.localities.forEach(([n, pin]) => { (byPin[pin] = byPin[pin] || []).push(n); });
    $$("[data-area-list]").forEach((ul) => {
      ul.innerHTML = AREAS.coveredPins.map((pin) => `<li><b>${pin}</b>${byPin[pin] ? " " + esc(byPin[pin].slice(0, 2).join(", ")) : ""}</li>`).join("");
    });
    $$("[data-pin-count]").forEach((el) => { el.textContent = AREAS.coveredPins.length; });
    $$("form[data-area-check]").forEach((f) => {
      const input = f.querySelector("input");
      const out = f.parentElement.querySelector("[data-area-result]");
      const show = () => { out.innerHTML = areaMessage(checkArea(input.value), input.value.trim()); };
      // WhatsApp stays visible before any check too
      out.innerHTML = `<a class="btn btn--wa btn--sm" data-area-wa target="_blank" rel="noopener" href="${waUrl(pickupWaText(null, ""))}">${ICON.wa} Ask about pickup on WhatsApp</a>`;
      f.addEventListener("submit", (e) => { e.preventDefault(); show(); });
      input.addEventListener("input", () => { if (/^\s*\d{6}\s*$/.test(input.value)) show(); });
    });
  }

  /* ---------- Icons used by JS ---------- */
  const ICON = {
    wa: '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-wa"/></svg>',
    calendar: '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-calendar"/></svg>',
    phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-phone"/></svg>',
    star: '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-star"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-arrow"/></svg>'
  };

  /* ---------- Shared vehicle helpers ---------- */
  // Two dropdowns: brand, then model (current and older models), with "My model isn't listed" → a text box.
  const MODEL_OTHER = "__other";
  function fillBrands(sel) {
    sel.innerHTML = '<option value="">Select brand</option>' + C.brands.map((b) => `<option value="${b.id}">${esc(b.name)}</option>`).join("");
  }
  function fillModels(sel, brandId) {
    const b = brandById[brandId];
    const opts = (list) => list.map((m) => `<option value="${esc(m[0])}">${esc(m[0])}</option>`).join("");
    const current = b ? b.models.filter((m) => !(m[2] || "").includes("o")) : [], older = b ? b.models.filter((m) => (m[2] || "").includes("o")) : [];
    sel.innerHTML = '<option value="">' + (b ? "Select model" : "Select brand first") + "</option>" +
      (current.length ? (older.length ? `<optgroup label="Current models">${opts(current)}</optgroup>` : opts(current)) : "") +
      (older.length ? `<optgroup label="Older models">${opts(older)}</optgroup>` : "") +
      (b ? `<option value="${MODEL_OTHER}">My model isn't listed</option>` : "");
    sel.disabled = !b;
  }
  function carPicker(brandSel, modelSel, otherInput, onChange) {
    fillBrands(brandSel); fillModels(modelSel, "");
    const unlisted = () => brandSel.value === "other" || modelSel.value === MODEL_OTHER;
    function update(moved, silent) {
      const other = brandSel.value === "other";
      modelSel.hidden = other;
      otherInput.hidden = !unlisted();
      if (moved && !otherInput.hidden) otherInput.focus();
      if (onChange && !silent) onChange();
    }
    brandSel.addEventListener("change", () => { fillModels(modelSel, brandSel.value); otherInput.value = ""; update(brandSel.value === "other"); });
    modelSel.addEventListener("change", () => update(modelSel.value === MODEL_OTHER));
    otherInput.addEventListener("input", () => { if (onChange) onChange(); });
    return {
      get() {
        const b = brandById[brandSel.value];
        const m = b && !unlisted() ? b.models.find((x) => x[0] === modelSel.value) : null;
        return {
          brandId: brandSel.value, brandName: b && b.id !== "other" ? b.name : "",
          model: unlisted() ? otherInput.value.trim().slice(0, 80) : modelSel.value,
          category: m ? m[1] : LUX.includes(brandSel.value) ? "luxury" : "", flags: m ? m[2] || "" : "", listed: !!m
        };
      },
      set(brandId, model) {
        const b = brandById[brandId]; if (!b) return;
        brandSel.value = brandId; fillModels(modelSel, brandId);
        if (brandId === "other") otherInput.value = model || "";
        else if (model && b.models.some((m) => m[0] === model)) modelSel.value = model;
        else if (model) { modelSel.value = MODEL_OTHER; otherInput.value = model; }
        update(false, true);
      },
      reset() { brandSel.value = ""; fillModels(modelSel, ""); otherInput.value = ""; update(false, true); },
      // The control that needs attention: brand, then model, then the typed model.
      missing() { return !brandSel.value ? brandSel : unlisted() ? (otherInput.value.trim().length < 2 ? otherInput : null) : !modelSel.value ? modelSel : null; },
      focus() { brandSel.focus({ preventScroll: true }); }
    };
  }
  function fillYears(sel) {
    const now = new Date().getFullYear();
    let h = '<option value="">Select year</option>';
    for (let y = now; y >= C.yearRange.from; y--) h += `<option>${y}</option>`;
    sel.innerHTML = h;
  }
  function chipsHtml(name, items, type = "radio") {
    return items.map((i) => `<label class="chip"><input type="${type}" name="${name}" value="${i.id}"><span>${esc(i.label)}</span></label>`).join("");
  }
  function cleanMobile(v) {
    let d = String(v || "").replace(/\D/g, "");
    if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
    if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
    return /^[6-9]\d{9}$/.test(d) ? d : null;
  }

  /* ---------- Estimator (one screen: jobs + car → running price → book) ---------- */
  // Popular jobs shown as tiles; each one ticks the matching service in the full list.
  const EST_TILES = [["GS-01", "Car service", "service"], ["AC-03", "AC service", "ac"], ["BR-01", "Brake check", "brake"], ["BD-01", "Dent & paint", "paint"], ["TB-05", "Battery", "battery"], ["GS-04", "Oil change", "oil"]];
  const svgUse = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true"><use href="#i-${n}"/></svg>`;
  function rateDate() {
    try { return new Date(RATE_V + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }); } catch (e) { return RATE_V; }
  }
  function mountEstimator(root) {
    const headingTag = root.dataset.headingLevel === "2" ? "h2" : "h3";
    const subHeadingTag = headingTag === "h2" ? "h3" : "h4";
    const state = { partsGrade: "standard", qty: {}, services: new Set() };
    const preset = (root.getAttribute("data-preset") || "").split(",").filter(Boolean);
    const groups = {};
    const calcServices = C.services.filter((s) => s.inCalculator !== false);
    calcServices.forEach((s) => { (groups[s.group] = groups[s.group] || []).push(s); });
    const catLabel = (id) => ((C.categories.find((c) => c.id === id) || {}).label || "Hatchback");
    const fuelLabel = (id) => ((C.fuels.find((f) => f.id === id) || {}).label || "");
    const fromText = (s, category = "hatchback", fuel = "petrol") => {
      const q = PR.quickRange(C, s.id, category, fuel);
      if (q.status === "priced") return catLabel(category) + " " + PR.formatINR(q.range[0]) + "–" + PR.formatINR(q.range[1]).slice(1) + (q.partsQuoted ? " + parts" : "") + (s.qty ? " · per " + s.unit.replace(/^per /, "") : "");
      if (q.status === "not-applicable") return "Not for " + fuelLabel(fuel).toLowerCase() + " cars";
      if (q.status === "inspection" || /inspection/i.test(q.text || "")) return "Quote after inspection";
      return "Price on request";
    };
    const tileText = (id, category = "hatchback", fuel = "petrol") => {
      const s = svcById[id], q = PR.quickRange(C, id, category, fuel);
      if (q.status === "priced") return "from " + PR.formatINR(q.range[0]) + (s.qty ? " / " + s.unit.replace(/^per /, "") : "");
      if (q.status === "not-applicable") return "Not for " + fuelLabel(fuel).toLowerCase() + " cars";
      return q.status === "inspection" ? "Quote after inspection" : "Price on request";
    };
    const tiles = EST_TILES.filter(([id]) => svcById[id]);

    root.innerHTML = `
      <div class="jobcard-head"><span><b>Get a price in 30 seconds</b></span><span>${C.pricing.isDemo ? '<span class="tag tag--demo">Demo prices</span>' : ''}</span></div>
      <div class="est-stepline"><span>Free · no sign-up</span></div>
      <form class="jobcard-body" novalidate>
        <section data-step="1">
          <div class="step-title"><${headingTag} data-i18n="est.need">What does your car need?</${headingTag}></div>
          <div class="est-tiles" role="group" aria-label="Popular jobs">${tiles.map(([id, label, icon]) => `<label class="est-tile"><input type="checkbox" data-tile="${id}"><span>${svgUse(icon)}<b>${esc(label)}</b><small data-tile-price="${id}">${esc(tileText(id))}</small></span></label>`).join("")}</div>
          <details class="est-all" data-all-services>
            <summary><span>Search all ${calcServices.length} services</span> <span class="small muted" data-all-count></span></summary>
            <p class="hint muted small" style="margin:10px 0" data-svc-hint>Select one or more. Overlapping jobs are counted once. Prices shown are for a hatchback; your estimate adjusts for your car.</p>
            <div class="field svc-search"><label class="sr-only" for="e-search">Search services</label><input id="e-search" type="search" placeholder="Search, e.g. brake, AC, battery, dent" autocomplete="off"></div>
            <div class="svc-groups">${Object.entries(groups).map(([g, list]) => `
              <div class="svc-group" data-group="${esc(g)}"><${subHeadingTag} class="svc-group-title">${esc(g)}</${subHeadingTag}><div class="svc-list">${list.map((s) => `
                <label class="svc-opt" data-svc="${s.id}" data-search="${esc((s.name + " " + g + " " + (s.includes || []).join(" ")).toLowerCase())}"><input type="checkbox" value="${s.id}"><span><span class="t">${esc(s.name)}</span><span class="s">${esc(fromText(s))}</span></span></label>`).join("")}
              </div></div>`).join("")}
              <p class="muted small" data-search-empty hidden>No service matches. Choose "Other / custom repair" and describe the problem.</p>
            </div>
          </details>
          <div class="qty-row" data-qty hidden></div>
          <p class="err" data-err="2" hidden></p>
          <div class="est-car">
            <${subHeadingTag} class="est-sub">Your car</${subHeadingTag}>
            <div class="grid-2 est-carpick">
              <div class="field"><label for="e-brand">Car brand</label><select id="e-brand"></select></div>
              <div class="field"><label for="e-model">Model</label><select id="e-model" disabled></select><input id="e-model-other" hidden maxlength="80" autocapitalize="words" placeholder="Type your car model" aria-label="Car model"></div>
            </div>
            <p class="hint est-carhint">${C.brands.length - 1} brands, current and older models. Not listed? Choose “My model isn't listed”.</p>
            <p class="est-auto" data-cat-auto hidden>Car type: <b data-cat-label></b> (auto) · <button type="button" class="linkish" data-cat-change>change</button></p>
            <div class="field" data-cat-field hidden><span class="label" id="l-cat">Car type</span><div class="chips" role="radiogroup" aria-labelledby="l-cat">${chipsHtml("cat", C.categories)}</div></div>
            <div class="field"><span class="label" id="l-fuel">Fuel</span><div class="chips" role="radiogroup" aria-labelledby="l-fuel">${chipsHtml("fuel", C.fuels)}</div></div>
            <div class="field est-grade"><span class="label" id="l-grade">Parts quality <span class="hint">Standard suits most cars</span></span><div class="chips" role="radiogroup" aria-labelledby="l-grade">${Object.entries(C.pricing.partsGrade).map(([id, g]) => `<label class="chip"><input type="radio" name="grade" value="${id}"${id === "standard" ? " checked" : ""}><span>${esc({ economy: "Economy", standard: "Standard", genuine: "Genuine (OEM)" }[id] || g.label)}</span></label>`).join("")}</div></div>
          </div>
          <p class="err" data-err="1" hidden></p>
        </section>
        <div class="est-detail" data-res-body id="${esc(root.id || "est")}-detail" tabindex="-1" hidden></div>
        <div class="est-foot" data-foot>
          <div class="est-run" data-run><small data-run-k>Your estimate</small><b data-run-v>Pick a job and your car</b></div>
          <button type="submit" class="btn" data-next><span data-next-label>Book at this price</span> ${ICON.arrow}</button>
          <p class="est-links" data-est-links hidden><button type="button" class="linkish" data-est-detail aria-expanded="false" aria-controls="${esc(root.id || "est")}-detail">See breakdown</button><a class="est-links-wa" data-book-wa target="_blank" rel="noopener" href="#">WhatsApp</a><button type="button" class="linkish" data-share-est>Share</button></p>
          <p class="est-status" data-copy-status aria-live="polite"></p>
        </div>
      </form>`;

    const form = $("form", root);
    function setRadio(name, val) { const r = form.querySelector(`input[name="${name}"][value="${val}"]`); if (r) r.checked = true; }
    function radio(name) { const r = form.querySelector(`input[name="${name}"]:checked`); return r ? r.value : ""; }
    // No "car age" question: the estimate doesn't add an older-car surcharge (the "Older models" list also holds
    // recently discontinued cars). Extra labour on a very old car is part of the inspection quote.
    const yearForAge = () => "";

    // Brand + model → car type and, for EV / hybrid models, the fuel. Unlisted cars ask for the car type.
    let catManual = false, fuelAuto = false, manualFuel = "petrol";
    const picker = carPicker($("#e-brand", root), $("#e-model", root), $("#e-model-other", root), () => { catManual = false; readCar(); refreshPrices(); });
    function readCar() {
      const v = picker.get();
      if (v.category && !catManual) setRadio("cat", v.category);
      if (!v.category && !catManual) $$('input[name="cat"]', root).forEach((r) => { r.checked = false; });
      const fuel = v.flags.includes("e") ? "electric" : v.flags.includes("y") ? "hybrid" : "";
      if (fuel) { setRadio("fuel", fuel); fuelAuto = true; }
      else if (fuelAuto) { setRadio("fuel", manualFuel); fuelAuto = false; }
      const auto = !!v.category && !catManual;
      $("[data-cat-auto]", root).hidden = !auto;
      $("[data-cat-field]", root).hidden = auto || !v.model;
      if (auto) $("[data-cat-label]", root).textContent = catLabel(radio("cat"));
      return v;
    }
    $("[data-cat-change]", root).addEventListener("click", () => { catManual = true; $("[data-cat-auto]", root).hidden = true; $("[data-cat-field]", root).hidden = false; const r = $('input[name="cat"]:checked', root) || $('input[name="cat"]', root); if (r) r.focus(); });
    $$('input[name="cat"]', root).forEach((r) => r.addEventListener("change", () => { catManual = true; refreshPrices(); }));
    setRadio("fuel", "petrol");   // most cars here run on petrol; diesel / CNG drivers change it in one tap
    $$('input[name="fuel"]', root).forEach((r) => r.addEventListener("change", () => { manualFuel = r.value; fuelAuto = false; refreshPrices(); }));

    function renderQty() {
      const box = $("[data-qty]", root);
      const list = [...state.services].map((id) => svcById[id]).filter((s) => s && s.qty);
      box.hidden = !list.length;
      box.innerHTML = list.map((s) => `<div class="qty-item"><label for="q-${s.id}" class="label">${esc(s.name)} — how many (${esc(s.unit.replace(/^per /, ""))}s)?</label><input id="q-${s.id}" data-qty-for="${s.id}" type="number" min="1" max="${s.qty.max}" value="${state.qty[s.id] || 1}" inputmode="numeric"></div>`).join("");
      $$("[data-qty-for]", box).forEach((inp) => inp.addEventListener("input", () => {
        const s = svcById[inp.dataset.qtyFor];
        state.qty[s.id] = inp.value;
        fieldError(inp, F.quantityError(inp.value, s.qty.max));
        updateRun();
      }));
    }
    function syncTiles() {
      $$("[data-tile]", root).forEach((t) => {
        const cb = $(`.svc-opt input[value="${t.dataset.tile}"]`, root);
        t.checked = state.services.has(t.dataset.tile); t.disabled = cb.disabled;
        t.closest(".est-tile").classList.toggle("disabled", cb.disabled);
      });
      $("[data-all-count]", root).textContent = state.services.size ? "· " + state.services.size + " selected" : "";
    }
    $$(".svc-opt input", root).forEach((cb) => cb.addEventListener("change", () => {
      const s = svcById[cb.value];
      if (cb.checked && state.services.size >= F.maxServices && !state.services.has(cb.value) &&
          !(s.exclusive && [...state.services].some(id => svcById[id].exclusive === s.exclusive))) {
        cb.checked = false; err(2, `Choose up to ${F.maxServices} services per request.`); syncTiles(); return;
      }
      if (cb.checked && s.exclusive) {   // e.g. only one periodic service level at a time
        $$(".svc-opt input", root).forEach((o) => { if (o !== cb && o.checked && svcById[o.value].exclusive === s.exclusive) { o.checked = false; o.closest(".svc-opt").classList.remove("checked"); state.services.delete(o.value); } });
      }
      cb.closest(".svc-opt").classList.toggle("checked", cb.checked);
      cb.checked ? state.services.add(cb.value) : state.services.delete(cb.value);
      if (state.services.size) err(2, "");
      renderQty(); syncTiles(); updateRun();
    }));
    $$("[data-tile]", root).forEach((t) => t.addEventListener("change", () => {
      const cb = $(`.svc-opt input[value="${t.dataset.tile}"]`, root);
      if (cb && cb.checked !== t.checked) { cb.checked = t.checked; cb.dispatchEvent(new Event("change")); }
      syncTiles();
    }));
    const search = $("#e-search", root);
    const searchVocab = F.searchVocabulary($$(".svc-opt", root).map((o) => o.dataset.search));
    search.addEventListener("input", () => {
      const q = search.value.trim().toLowerCase();
      needHindi(q, () => search.dispatchEvent(new Event("input")));
      const hindi = HINDI.test(q);
      let shown = 0;
      $$(".svc-group", root).forEach((g) => {
        let any = false;
        $$(".svc-opt", g).forEach((o) => { const hit = F.searchMatch(hindi ? hindiSearchText(o.dataset.svc) : o.dataset.search, q, searchVocab); o.hidden = !hit; if (hit) any = true; });
        g.hidden = !any; if (any) shown++;
      });
      $("[data-search-empty]", root).hidden = shown > 0;
    });
    function applyPreset(ids) {
      $$(".svc-opt input", root).forEach((cb) => { const on = ids.includes(cb.value); if (cb.checked !== on) { cb.checked = on; cb.dispatchEvent(new Event("change")); } });
      // A preset job that isn't one of the tiles is visible in the full list.
      if (ids.some((id) => !tiles.some(([t]) => t === id))) $("[data-all-services]", root).open = true;
    }
    if (preset.length) applyPreset(preset);

    function carLabel() {
      const v = picker.get();
      return [v.brandName, v.model].filter(Boolean).join(" ");
    }
    function err(n, msg) { const e = $(`[data-err="${n}"]`, root); e.id = `estimate-step-${n}-error`; e.setAttribute("role", "alert"); e.textContent = msg || ""; e.hidden = !msg; }
    function validate() {
      let ok = true;
      const svcMsg = !state.services.size ? "Pick at least one job (or search all services)." : state.services.size > F.maxServices ? `Choose up to ${F.maxServices} services per request.` : "";
      err(2, svcMsg); ok = !svcMsg;
      for (const el of $$("[data-qty-for]", root)) ok = fieldError(el, F.quantityError(el.value, svcById[el.dataset.qtyFor].qty.max)) && ok;
      const v = picker.get(), carGap = picker.missing();
      const missing = [carGap && (carGap.id === "e-brand" ? "car brand" : "car model"), !radio("fuel") && "fuel", !carGap && !radio("cat") && "car type"].filter(Boolean);
      ["e-brand", "e-model", "e-model-other"].forEach((id) => { const el = $("#" + id, root); el.setAttribute("aria-describedby", "estimate-step-1-error"); el === carGap ? el.setAttribute("aria-invalid", "true") : el.removeAttribute("aria-invalid"); });
      if (v.model && !carGap && !v.category) $("[data-cat-field]", root).hidden = false;
      $$('input[name="fuel"], input[name="cat"]', root).forEach((el) => { el.setAttribute("aria-describedby", "estimate-step-1-error"); !radio(el.name) ? el.setAttribute("aria-invalid", "true") : el.removeAttribute("aria-invalid"); });
      if (missing.includes("car type")) $("[data-cat-field]", root).hidden = false;
      err(1, missing.length ? "Please add your " + missing.join(", ") + "." : "");
      ok = !missing.length && ok;
      if (!ok) {
        const target = svcMsg ? $('[data-err="2"]', root) : $('[aria-invalid="true"]', root);
        if (target) { if (!target.matches("input")) target.tabIndex = -1; target.focus(); }
      }
      return ok;
    }
    function ready() { return state.services.size > 0 && !picker.missing() && radio("fuel") && radio("cat"); }
    function compute() {
      return PR.estimate(C, {
        category: radio("cat"), fuel: radio("fuel"), year: yearForAge(), partsGrade: state.partsGrade,
        services: [...state.services].map((id) => ({ id, qty: state.qty[id] || 1 }))
      });
    }
    function bookingPayload(r) {
      return {
        brand: picker.get().brandId, model: picker.get().model,
        car: carLabel(), year: "", yearExact: false, fuel: radio("fuel"), category: radio("cat"),
        services: [...state.services], qty: Object.fromEntries(Object.entries(state.qty).map(([id, q]) => [id, Number(q)])), lights: [],
        symptoms: "",
        estimate: r.pricedJobs ? PR.formatRange(r.total) + (r.partsQuoted ? " + parts quoted by model" : "") : unpriced(r).short, partsGrade: state.partsGrade
      };
    }
    // Headline when nothing could be priced: say why.
    function unpriced(r) {
      if (r.inspection.length) return { title: "Quote after inspection", short: "Quote after inspection", text: "We'll price it after inspecting the car" };
      if (r.quotes.length) return { title: "Price on request", short: "Price on request", text: "We'll send you a quote on WhatsApp" };
      return { title: "No priced jobs", short: "No applicable jobs", text: "These jobs don't apply to your car. Go back and choose other services" };
    }
    function waMessage(p, r) {
      const svcNames = p.services.map((id) => svcById[id].name + (svcById[id].qty ? " × " + (p.qty[id] || 1) + " " + svcById[id].unit.replace(/^per /, "") + "(s)" : ""));
      return [
        `Hello ${B.name}, I'd like to book a service.`,
        `Car: ${p.car}`,
        `Fuel: ${fuelLabel(p.fuel)}`,
        `Services: ${svcNames.join(", ")}`,
        `Estimated range: ${p.estimate}${C.pricing.isDemo ? " (website demo estimate)" : ""}`,
        `Parts: ${(C.pricing.partsGrade[p.partsGrade] || {}).label || p.partsGrade}`,
        r.inspection.length ? `Needs inspection: ${r.inspection.join(", ")}` : null,
        r.quotes.length ? `Price on request: ${r.quotes.join(", ")}` : null,
        "Area / PIN: ",
        "Please confirm availability and the final quote."
      ].filter((x) => x != null).join("\n");
    }
    // Running price on step 1: updates as jobs and car details change.
    function updateRun() {
      const k = $("[data-run-k]", root), v = $("[data-run-v]", root), links = $("[data-est-links]", root), label = $("[data-next-label]", root);
      const isReady = state.services.size > 0 && ready();
      links.hidden = !isReady;
      if (!isReady) { $("[data-copy-status]", root).textContent = ""; showDetail(false); }
      label.textContent = "Book at this price";
      if (!state.services.size) { k.textContent = "Your estimate"; v.textContent = "Pick a job and your car"; return; }
      if (!isReady) { k.textContent = state.services.size + (state.services.size === 1 ? " job" : " jobs") + " selected"; v.textContent = "Add your car to see the price"; return; }
      // An invalid count (0, 2.5, 999…) shows no price until it's fixed, instead of pricing the wrong number.
      if ($$("[data-qty-for]", root).some((el) => F.quantityError(el.value, svcById[el.dataset.qtyFor].qty.max))) {
        links.hidden = true; showDetail(false); k.textContent = "Your estimate"; v.textContent = "Fix the quantity to see the price"; return;
      }
      const r = compute();
      k.textContent = "Estimate · " + state.services.size + (state.services.size === 1 ? " job" : " jobs");
      v.textContent = r.pricedJobs ? PR.formatRange(r.total) + (r.partsQuoted ? " + parts" : "") : unpriced(r).short;
      if (!r.pricedJobs) label.textContent = "Book now";
      $("[data-book-wa]", root).href = waUrl(waMessage(bookingPayload(r), r));
      if (!$("[data-res-body]", root).hidden) renderResult();
    }
    // Re-price the tiles and the service list for the chosen car; switch off jobs that don't apply (e.g. oil change on an EV).
    function refreshPrices() {
      const category = radio("cat") || "hatchback", fuel = radio("fuel") || "petrol";
      let removed = false;
      $$(".svc-opt", root).forEach((o) => {
        const s = svcById[o.dataset.svc], cb = $("input", o);
        $(".s", o).textContent = fromText(s, category, fuel);
        const na = PR.serviceStatus(s, fuel) === "not-applicable";
        o.classList.toggle("disabled", na);
        cb.disabled = na;
        if (na && cb.checked) { cb.checked = false; o.classList.remove("checked"); state.services.delete(s.id); removed = true; }
      });
      $$("[data-tile-price]", root).forEach((el) => { el.textContent = tileText(el.dataset.tilePrice, category, fuel); });
      if (removed) renderQty();
      const hint = $("[data-svc-hint]", root);
      if (hint) hint.textContent = "Select one or more. Overlapping jobs are counted once. Prices shown are for a " + catLabel(category).toLowerCase() + (fuel !== "petrol" ? " (" + fuelLabel(fuel).toLowerCase() + ")" : "") + "; your estimate also reflects parts quality." + (fuel === "electric" ? " Jobs that don't apply to electric cars are switched off." : "");
      if ($("[data-cat-label]", root)) $("[data-cat-label]", root).textContent = catLabel(radio("cat"));
      syncTiles(); updateRun();
    }
    // "See breakdown": full price details under the calculator (the old result screen, slimmed down).
    function renderResult() {
      const r = compute();
      const p = bookingPayload(r);
      const rows = r.lines.map((l) => {
        if (l.status === "priced") return `<tr><td>${esc(l.name)}${l.qty > 1 ? ` × ${l.qty} ${esc((l.unit || "").replace(/^per /, ""))}s` : ""}<br><span class="small muted">Labour ${PR.formatRange(l.labour)} · ${l.parts ? (l.parts[1] > 0 ? "Parts " + PR.formatRange(l.parts) : "No parts") : esc(l.partsNote || "Parts quoted by model")}</span></td><td>${PR.formatRange(l.total)}${l.partsQuoted ? "<br><span class=\"small muted\">+ parts</span>" : ""}</td></tr>`;
        if (l.status === "covered") return `<tr><td>${esc(l.name)} <span class="tag tag--ok">Included</span><br><span class="small muted">Part of ${esc(l.coveredBy)}</span></td><td>—</td></tr>`;
        if (l.status === "inspection") return `<tr><td>${esc(l.name)} <span class="tag tag--warn">Inspection</span><br><span class="small muted">Quote after inspection</span></td><td>Quote</td></tr>`;
        if (l.status === "quote") return `<tr><td>${esc(l.name)} <span class="tag tag--warn">On request</span><br><span class="small muted">${esc(l.reason)} — we'll quote on WhatsApp</span></td><td>Quote</td></tr>`;
        return `<tr><td>${esc(l.name)} <span class="tag tag--muted">N/A</span><br><span class="small muted">${esc(l.reason || "Not applicable")}</span></td><td>—</td></tr>`;
      }).join("");
      const priced = r.pricedJobs > 0;
      const incList = r.lines.filter((l) => l.status !== "not-applicable").map((l) => [l.name, ((svcById[l.id] || {}).includes || [])[0] || ""]);
      const summaryLine = [carLabel(), fuelLabel(p.fuel), catLabel(p.category), (C.pricing.partsGrade[state.partsGrade] || {}).label, state.services.size + (state.services.size === 1 ? " job" : " jobs")].filter(Boolean).join(" · ");
      $("[data-res-body]", root).innerHTML = `
          <div class="est-total">
            <span class="k">${esc(summaryLine)}</span>
            <span class="v">${priced ? PR.formatRange(r.total) : esc(unpriced(r).title)}</span>
            <span class="t">${priced ? "Estimated total" + (r.partsQuoted ? " + parts quoted by model" : "") + (r.tax ? " incl. " + esc(r.taxLabel) : "") + (r.inspection.length || r.quotes.length ? " · other jobs quoted separately" : "") : esc(unpriced(r).text)}${r.hours ? " · Typical time: " + PR.formatHours(r.hours) : ""}</span>
          </div>
          ${incList.length ? `<div class="est-inc"><${subHeadingTag} class="estimate-list-title">What's included</${subHeadingTag}><ul>${incList.map(([n, i]) => `<li><b>${esc(n)}</b>${i ? " — " + esc(i) : ""}</li>`).join("")}</ul></div>` : ""}
          <div class="table-scroll"><table class="est-table">
            <thead><tr><th>Job</th><th>Range</th></tr></thead>
            <tbody>${rows}
              ${priced ? `<tr><td>Estimated labour</td><td>${PR.formatRange(r.labour)}</td></tr>
              <tr><td>Estimated parts & consumables</td><td>${PR.formatRange(r.parts)}${r.partsQuoted ? "<br><span class=\"small muted\">+ parts quoted by model</span>" : ""}</td></tr>
              <tr><td>${r.tax ? esc(r.taxLabel) : "Taxes"}</td><td>${r.tax ? PR.formatRange(r.tax) : "As per final bill"}</td></tr>` : ""}
              ${priced ? `<tr class="sum"><td>Estimated total${r.partsQuoted ? " (excl. parts quoted by model)" : ""}</td><td>${PR.formatRange(r.total)}</td></tr>` : ""}
            </tbody></table></div>
          ${r.excludes.length ? `<div class="inc-exc"><div><${subHeadingTag} class="estimate-list-title">Not included</${subHeadingTag}><ul>${r.excludes.map((i) => `<li>${esc(i)}</li>`).join("")}</ul></div></div>` : ""}
          ${r.notes.map((n) => `<p class="small muted">• ${esc(n)}</p>`).join("")}
          <p class="disclaimer"><strong>This is an indicative estimate, not a final price.</strong> The final quotation is given after inspection. No additional work is done without your approval, and you get an itemised bill.${C.pricing.isDemo ? " <strong>Prices shown are demo values until the workshop publishes its rate card.</strong>" : ""}</p>
          <div class="est-tools">
            <button type="button" class="btn btn--outline btn--sm" data-copy-est>Copy estimate</button>
            <button type="button" class="btn btn--outline btn--sm" data-restart>Start over</button>
          </div>`;
      $("[data-copy-est]", root).addEventListener("click", () => copy("Estimate copied."));
      $("[data-restart]", root).addEventListener("click", startOver);
    }
    function shareText() {
      const r = compute(), p = bookingPayload(r);
      return [waMessage(p, r).replace(/^Hello[^\n]*\n/, "").replace(/\nArea \/ PIN:.*$/s, ""), "Indicative estimate — final quote after inspection.", location.origin + location.pathname.replace(/[^/]*$/, "") + "estimate.html"].join("\n");
    }
    const status = (msg) => { $("[data-copy-status]", root).textContent = msg; };
    function copy(okMsg) {
      const text = shareText();
      try { navigator.clipboard.writeText(text).then(() => status(okMsg), () => status("Couldn't copy automatically — open the breakdown and select the text.")); } catch (e) { status("Couldn't copy automatically — open the breakdown and select the text."); }
    }
    function showDetail(open) {
      const panel = $("[data-res-body]", root), btn = $("[data-est-detail]", root);
      panel.hidden = !open; btn.setAttribute("aria-expanded", String(open)); btn.textContent = open ? "Hide breakdown" : "See breakdown";
      if (open) renderResult(); else panel.innerHTML = "";
    }
    $("[data-est-detail]", root).addEventListener("click", () => {
      const open = $("[data-res-body]", root).hidden;
      showDetail(open);
      if (open) { const panel = $("[data-res-body]", root); panel.focus({ preventScroll: true }); panel.scrollIntoView({ behavior: "smooth", block: "start" }); }
    });
    $("[data-share-est]", root).addEventListener("click", () => {
      if (navigator.share) navigator.share({ title: "Car service estimate — " + B.name, text: shareText() }).catch(() => {});
      else copy("Estimate copied — paste it anywhere to share.");
    });
    function startOver() {
      store.remove("cmi-booking"); store.remove("cmi-est");
      form.reset(); state.services.clear(); state.qty = {}; state.partsGrade = "standard"; setRadio("grade", "standard"); catManual = false; fuelAuto = false; manualFuel = "petrol"; setRadio("fuel", "petrol"); picker.reset();
      $$(".svc-opt", root).forEach((o) => o.classList.remove("checked"));
      renderQty(); search.value = ""; search.dispatchEvent(new Event("input"));
      $("[data-cat-auto]", root).hidden = true; $("[data-cat-field]", root).hidden = true; $("[data-all-services]", root).open = false;
      showDetail(false); refreshPrices();
      focusStep($('section[data-step="1"]', root));
      const top = root.getBoundingClientRect().top; if (top < 0) root.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    // Remember the calculator so "← My price" on the booking page comes back to the same choices.
    function saveState() {
      const v = picker.get();
      store.set("cmi-est", { brand: v.brandId, model: v.model, cat: radio("cat"), catManual, fuel: radio("fuel"), grade: state.partsGrade, services: [...state.services], qty: { ...state.qty } });
    }
    function restoreState(saved) {
      if (!saved || typeof saved !== "object" || !Array.isArray(saved.services)) return;
      if (typeof saved.brand === "string" && brandById[saved.brand]) picker.set(saved.brand, typeof saved.model === "string" ? saved.model : "");
      readCar();
      if (saved.catManual && typeof saved.cat === "string" && C.categories.some((c) => c.id === saved.cat)) { catManual = true; setRadio("cat", saved.cat); $("[data-cat-auto]", root).hidden = true; $("[data-cat-field]", root).hidden = false; }
      if (typeof saved.fuel === "string" && C.fuels.some((x) => x.id === saved.fuel)) { setRadio("fuel", saved.fuel); manualFuel = saved.fuel; fuelAuto = false; }
      if (typeof saved.grade === "string" && Object.hasOwn(C.pricing.partsGrade, saved.grade)) { state.partsGrade = saved.grade; setRadio("grade", saved.grade); }
      refreshPrices();
      applyPreset(saved.services.filter((id) => typeof id === "string" && Object.hasOwn(svcById, id)));
      Object.entries(saved.qty || {}).forEach(([id, q]) => { const inp = $(`[data-qty-for="${CSS.escape(id)}"]`, root); if (inp && state.services.has(id)) { inp.value = q; state.qty[id] = String(q); } });
      updateRun();
    }
    $$('input[name="grade"]', root).forEach((g) => g.addEventListener("change", () => { state.partsGrade = g.value; updateRun(); }));
    // Enter / the phone's Go key in the search, panel-count or model box only closes the keyboard; booking needs the button.
    form.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" || e.isComposing || !e.target.matches('input[type="search"], input[type="number"], input[type="text"], input:not([type])')) return;
      e.preventDefault();
      e.target.blur();
    });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!validate()) return;
      const r = compute();
      store.set("cmi-booking", bookingPayload(r));
      saveState();
      store.set("cmi-est-back", (location.pathname.split("/").pop() || "index.html") + (root.id ? "#" + root.id : ""));
      location.href = "booking.html";
    });
    refreshPrices();
    if (!preset.length) restoreState(store.get("cmi-est"));
    root.cmiPreset = (ids) => { applyPreset(ids); };
    root.cmiFocusCar = () => picker.focus();
    // Test hook (also handy for owner QA in the console)
    root.cmiDebug = { compute, setRadio };
  }

  /* ---------- Package & rate tables (prices from the engine) ---------- */
  const baseCar = { category: "hatchback", fuel: "petrol", partsGrade: "standard", pickup: "none" };
  function renderPackages() {
    $$("[data-pkg]").forEach((el) => {
      const pkg = C.packages.find((p) => p.id === el.getAttribute("data-pkg"));
      if (!pkg) return;
      const r = PR.estimate(C, { ...baseCar, services: pkg.services.map((id) => ({ id })) });
      el.innerHTML = `<small>${C.pricing.isDemo ? "Demo estimate · hatchback" : "Hatchback · indicative"}</small>${r.pricedJobs ? PR.formatRange(r.total) : "Quote after inspection"}`;
    });
    $$("[data-pkg-btn]").forEach((btn) => btn.addEventListener("click", (e) => {
      const est = $("[data-estimator]");
      const pkg = C.packages.find((p) => p.id === btn.getAttribute("data-pkg-btn"));
      if (est && est.cmiPreset && pkg) { e.preventDefault(); est.cmiPreset(pkg.services); est.scrollIntoView({ behavior: "smooth", block: "start" }); }
    }));
  }
  function renderRateTables() {
    const PT = window.CMI_PRICE_TABLE; if (!PT) return;
    $$("[data-rate-table]").forEach((el) => {
      el.innerHTML = PT.rateTable(C, PR, el.getAttribute("data-rate-table").split(",")) + PT.footnote(C);
    });
    // The build already put this table in the page. It sits in a closed panel, so refresh it only when first used.
    $$("[data-price-list]").forEach((el) => {
      let done = false;
      const fill = () => {
        if (done) return;
        done = true; el.innerHTML = PT.priceList(C, PR);
        const explorer = el.closest("[data-service-explorer]");
        if (explorer && explorer.cmiFilter) explorer.cmiFilter();   // keep the customer's search and category
      };
      const panel = el.closest("details");
      if (!panel || panel.open) return fill();
      panel.addEventListener("toggle", fill);
      ["pointerdown", "keydown", "click"].forEach((type) => $("summary", panel).addEventListener(type, fill, { once: true }));
    });
    $$("[data-from-price]").forEach((el) => { const v = PT.fromPrice(C, PR, el.getAttribute("data-from-price").split(",")); if (v) el.textContent = "From " + v; });
  }


  /* ---------- Services menu: progressive search and car-specific prices ---------- */
  function mountServiceExplorer(root) {
    const search = $("[data-services-search]", root), car = $("[data-services-car]", root);
    const cards = $$("[data-service-card]", root), filters = $$("[data-service-filter]", root);
    let group = "all";
    const searchable = Object.fromEntries(C.services.map((s) => [s.id, [s.name, s.group, ...(s.includes || [])].join(" ").toLowerCase()]));
    const searchVocab = F.searchVocabulary(Object.values(searchable));
    function update() {
      const query = search.value.trim().toLowerCase(), category = car.value;
      needHindi(query, update);
      const hindi = HINDI.test(query);
      const visible = new Set();
      cards.forEach((card) => {
        const id = card.dataset.serviceCard;
        card.hidden = (group !== "all" && card.dataset.serviceGroup !== group) || !F.searchMatch(hindi ? hindiSearchText(id) : searchable[id], query, searchVocab);
        if (!card.hidden) visible.add(id);
        const price = PR.quickRange(C, id, category);
        $("[data-service-range]", card).textContent = price.text;
        $("[data-service-price-status]", card).textContent = price.status === "priced" ? "Published estimate" : price.status === "inspection" ? "Inspection first" : "Let’s talk";
        $(".service-card-footer a", card).firstChild.textContent = price.status === "priced" ? "Book service" : "Request quote";
      });
      $$("[data-svc-row]", root).forEach((row) => { row.hidden = !visible.has(row.dataset.svcRow); });
      $$(".pl-group", root).forEach((section) => { section.hidden = !$$("[data-svc-row]", section).some((row) => !row.hidden); });
      const categoryLabel = (C.categories.find((c) => c.id === category) || {}).label || category;
      $("[data-service-count]", root).textContent = `${visible.size} of ${C.services.length} services · ${categoryLabel} prices`;
      $("[data-services-empty]", root).hidden = visible.size !== 0;
      $("[data-compare-prices]", root).hidden = visible.size === 0;
      $$("[data-package-range]", root).forEach((el) => { el.textContent = PR.quickRange(C, el.dataset.packageRange, category).text; });
      $$("[data-package-car]", root).forEach((el) => { el.textContent = categoryLabel + " · standard parts"; });
    }
    filters.forEach((button) => button.addEventListener("click", () => {
      group = button.dataset.serviceFilter;
      filters.forEach((b) => { b.classList.toggle("on", b === button); b.setAttribute("aria-pressed", String(b === button)); });
      update();
    }));
    search.addEventListener("input", update); car.addEventListener("change", update);
    $("[data-clear-services]", root).addEventListener("click", () => { search.value = ""; filters[0].click(); search.focus(); });
    $("[data-explorer-tools]", root).hidden = false;
    root.cmiFilter = update;
    update();
  }

  /* ---------- Reviews (data in reviews.js) ---------- */
  const RV = window.CMI_REVIEWS || { items: [], showSamples: false };
  function stars(n) {
    const full = Math.max(0, Math.min(5, Math.round(n || 0)));
    return `<span class="stars" role="img" aria-label="${full} out of 5 stars">${[1, 2, 3, 4, 5].map((i) => `<svg viewBox="0 0 24 24" class="${i <= full ? "on" : ""}" aria-hidden="true"><use href="#i-star"/></svg>`).join("")}</span>`;
  }
  function feedbackWa() { return waUrl(`Hello ${B.name}, I'd like to share feedback about my car service.\nName: \nCar: \nService: \nMy feedback: `); }
  function renderReviews() {
    const genuine = RV.items.filter((r) => r.isSample === false && r.approved === true && (r.consent === true || r.source === "Google"));
    const samples = RV.items.filter((r) => r.isSample);
    const list = genuine.length ? genuine : RV.showSamples ? samples : [];
    $$("[data-review-summary]").forEach((el) => {
      const snap = RV.snapshot;
      el.hidden = !(genuine.length && snap && Number.isFinite(snap.rating) && snap.rating >= 0 && snap.rating <= 5 && Number.isInteger(snap.count) && snap.count > 0);
      if (!el.hidden) el.innerHTML = `<strong>${esc(snap.rating.toFixed(1))} / 5</strong> · ${esc(snap.count)} Google reviews <span class="tag">${esc(snap.businessName)}</span><p class="small muted">As shown on our Google Maps listing on ${esc(snap.asOf)}. <a href="${esc(RV.googleProfileUrl || B.googleBusinessProfileUrl)}" target="_blank" rel="noopener">Read the reviews on Google</a>.</p>`;
    });
    $$("[data-reviews]").forEach((el) => {
      const limit = Number(el.getAttribute("data-limit")) || list.length;
      if (!list.length) {
        const snap = RV.snapshot;
        const okSnap = snap && Number.isFinite(snap.rating) && snap.rating >= 0 && snap.rating <= 5 && Number.isInteger(snap.count) && snap.count > 0 && snap.asOf;
        const gUrl = RV.googleReviewUrl || RV.googleProfileUrl || B.googleBusinessProfileUrl;
        el.innerHTML = okSnap
          ? `<div class="review-empty review-empty--google"><div class="review-top">${stars(snap.rating)}<span class="tag tag--ok">Google</span></div><h3>Rated ${esc(snap.rating.toFixed(1))} out of 5 from ${esc(snap.count)} Google reviews</h3><p class="small muted">As shown on our Google Maps listing on ${esc(snap.asOf)}.${gUrl && /^https:\/\//i.test(gUrl) ? ` <a href="${esc(gUrl)}" target="_blank" rel="noopener">Read the reviews on Google</a>.` : ""}</p></div>`
          : `<div class="review-empty"><h3>Be one of our first reviewers</h3><p>Had your car serviced with us? Tell us how it went. With your permission, we'll publish your review here.</p></div>`;
        return;
      }
      el.innerHTML = list.slice(0, limit).map((r) => `
        <figure class="review${r.isSample ? " sample" : ""}">
          <div class="review-top">${stars(r.rating)}${r.isSample ? '<span class="tag tag--demo">Sample review</span>' : `<span class="tag tag--ok">${esc(r.source || "Customer")}</span>`}</div>
          <blockquote>“${esc(r.text)}”</blockquote>
          <figcaption>
            <span class="avatar" aria-hidden="true">${esc((r.name || "?").split(" ").map((w) => w[0]).join("").slice(0, 2))}</span>
            <span><cite>${/^https:\/\//i.test(r.url || "") ? `<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.name)}</a>` : esc(r.name)}</cite><span class="small muted">${[r.service, r.vehicle, r.date].filter(Boolean).map(esc).join(" · ")}</span>
            ${r.isSample ? '<span class="small sample-note">Demo content — not a real customer</span>' : ""}</span>
          </figcaption>
        </figure>`).join("");
    });
    $$("[data-google-review]").forEach((a) => {
      const googleUrl = RV.googleReviewUrl || RV.googleProfileUrl || B.googleBusinessProfileUrl;
      if (googleUrl && /^https:\/\//i.test(googleUrl)) {
        a.href = googleUrl;
        a.textContent = RV.googleReviewUrl ? "Review on Google" : "Car Repair Wala on Google";
        a.target = "_blank"; a.rel = "noopener";
        a.hidden = false;
      }
    });
    $$("[data-feedback-wa]").forEach((a) => { a.href = feedbackWa(); a.target = "_blank"; a.rel = "noopener"; });
  }

  function mountReviewForm(f) {
    f.closest("[data-review-enhanced]").hidden = false;
    const out = $("[data-review-result]", f);
    const clear = () => {
      out.replaceChildren(); out.hidden = true;
      $$("input, textarea", f).forEach(el => el.setCustomValidity(""));
    };
    f.addEventListener("input", clear);
    f.addEventListener("change", clear);
    f.addEventListener("reset", clear);
    f.addEventListener("submit", e => {
      e.preventDefault();
      const name = f.elements.name.value.trim();
      const text = f.elements.experience.value.trim();
      f.elements.name.setCustomValidity(name ? "" : "Please enter your display name.");
      f.elements.experience.setCustomValidity(text.length >= 20 ? "" : "Please write at least 20 characters about your experience.");
      if (!f.reportValidity()) return;
      const permission = f.elements.consent.checked;
      const message = [`Hello ${B.name}, here is my website feedback.`,
        `Display name: ${name}`, `Rating: ${f.elements.rating.value}/5`,
        `Car: ${f.elements.car.value.trim() || "Not specified"}`,
        `Service: ${f.elements.service.value || "Not specified"}`,
        `My experience: ${text}`,
        `Permission to publish display name, rating, car model, service and feedback on the Car Repair Wala website: ${permission ? "YES" : "NO — private feedback only"}`].join("\n");
      out.innerHTML = `<div class="notice"><strong>Ready to send — your feedback has not been sent yet.</strong><p>Open WhatsApp and press Send to deliver it to the garage. ${permission ? "Your review can be published after the garage checks it." : "You chose private feedback. It will not be published on the website."}</p><a class="btn btn--wa" data-review-send target="_blank" rel="noopener" href="${esc(waUrl(message))}">Open WhatsApp to send ${ICON.wa}</a></div>`;
      out.hidden = false;
      out.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
  }

  /* ---------- Before & After gallery (cards and filters are in the page: tools/build.mjs, data in gallery.js) ---------- */
  function mountGallery() {
    $$("[data-gallery-filters]").forEach((bar) => {
      const grid = $(bar.getAttribute("data-gallery-filters"));
      bar.addEventListener("click", (e) => {
        const b = e.target.closest("[data-filter]"); if (!b) return;
        $$("[data-filter]", bar).forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", x === b); });
        $$(".ba-card", grid).forEach((c) => { c.hidden = b.dataset.filter !== "all" && c.dataset.group !== b.dataset.filter; });
      });
    });
    // mobile swipe indicator
    $$(".ba-pair").forEach((pair) => pair.addEventListener("scroll", () => {
      const on = pair.scrollLeft > pair.clientWidth / 2 ? 1 : 0;
      $$(".ba-dots span", pair.parentElement).forEach((d, i) => d.classList.toggle("on", i === on));
    }, { passive: true }));
    document.addEventListener("click", (e) => {
      const a = e.target.closest("[data-book-similar]"); if (!a) return;
      store.set("cmi-booking", { services: [a.getAttribute("data-book-similar")] });
    });
  }

  /* ---------- Homepage service photos ---------- */
  function mountWorkshopSlider(root) {
    const track = $("[data-slide-track]", root);
    const slides = $$("[data-slide]", root);
    const controls = $("[data-slider-controls]", root);
    const count = $("[data-slide-count]", root);
    if (!track || !slides.length || !controls) return;
    let active = 0;
    const update = () => {
      if (track.clientWidth) active = Math.max(0, Math.min(slides.length - 1, Math.round(track.scrollLeft / track.getBoundingClientRect().width)));
      count.textContent = `${active + 1} / ${slides.length}`;
    };
    const go = (index) => {
      active = (index + slides.length) % slides.length;
      track.scrollTo({ left: active * track.getBoundingClientRect().width, behavior: "instant" });
      update();
    };
    controls.hidden = false;
    $("[data-slide-prev]", root).addEventListener("click", () => go(active - 1));
    $("[data-slide-next]", root).addEventListener("click", () => go(active + 1));
    track.addEventListener("scroll", update, { passive: true });
    root.addEventListener("keydown", e => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
      e.preventDefault();
      go(e.key === "Home" ? 0 : e.key === "End" ? slides.length - 1 : active + (e.key === "ArrowRight" ? 1 : -1));
    });
    if (typeof ResizeObserver !== "undefined") new ResizeObserver(() => { if (active) go(active); }).observe(track); // slide 1 needs no measuring on load
  }

  /* ---------- Quick booking form on service pages ---------- */
  function mountQuickBook(form) {
    const svc = svcById[form.getAttribute("data-quick-book")];
    const out = $("[data-qb-result]", form.parentElement);
    const err = fieldError;
    $("[name=date]", form).min = today(); $("[name=date]", form).max = lastDay();
    form.addEventListener("input", () => { out.innerHTML = ""; });
    form.addEventListener("change", () => { out.innerHTML = ""; });
    form.addEventListener("submit", (e) => {
      e.preventDefault(); out.innerHTML = "";
      const v = (n) => $(`[name=${n}]`, form).value.trim();
      let ok = err($("[name=name]", form), v("name").length >= 2 ? "" : NAME_MSG);
      ok = err($("[name=mobile]", form), cleanMobile(v("mobile")) ? "" : "Enter a valid 10-digit mobile number.") && ok;
      ok = err($("[name=car]", form), v("car").length >= 2 ? "" : "Enter your car make and model.") && ok;
      const pr = v("pin") ? checkArea(v("pin")) : null;
      ok = err($("[name=date]", form), dateIssue($("[name=date]", form))) && ok;
      ok = err($("[name=pin]", form), !v("pin") || pr.pin ? "" : pr.message) && ok;
      if (!ok) { const inv = $('[aria-invalid="true"]', form); if (inv) inv.focus(); return; }
      const pickup = $("[name=pickup]", form).checked;
      const msg = [
        `Hello ${B.name}, booking request from your website.`,
        `Service: ${svc ? svc.name : "General enquiry"}`, `Name: ${v("name")}`, `Mobile: ${cleanMobile(v("mobile"))}`, `Car: ${v("car")}`,
        v("problem") ? `Problem: ${v("problem")}` : null,
        `Pickup & drop: ${pickup ? "Yes" : "No"}${v("pin") ? ` — PIN ${pr.pin}${pr.status === "covered" ? " (in your confirmed service area)" : " (please confirm availability)"}` : ""}`,
        v("date") || v("time") ? `Preferred: ${[v("date"), v("time")].filter(Boolean).join(", ")}` : null,
        "Please confirm the slot."
      ].filter(Boolean).join("\n");
      out.innerHTML = `<div class="status status--ok"><div><strong>Ready to send.</strong>WhatsApp will open with your details. The request is placed when you press send there; the garage replies to confirm.</div></div><a class="btn btn--wa btn--block" data-qb-wa target="_blank" rel="noopener" href="${waUrl(msg)}">${ICON.wa} Send booking on WhatsApp</a>`;
      out.querySelector("[data-qb-wa]").focus();
    });
  }

  /* ---------- Booking form (2 steps) ---------- */
  function isoPlusDays(iso, days) {
    const d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
  }
  function prettyDate(iso) {
    // The year is shown only when it isn't the current year (e.g. a January date picked in December).
    const otherYear = String(iso).slice(0, 4) !== today().slice(0, 4);
    try { return new Date(iso + "T00:00:00Z").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", ...(otherYear ? { year: "numeric" } : {}), timeZone: "UTC" }); } catch (e) { return iso; }
  }
  function mountBooking(root) {
    const pre = F.draft(C, store.get("cmi-booking"));
    try { const qs = new URLSearchParams(location.search).get("service"); if (qs && Object.hasOwn(svcById, qs) && !(pre.services || []).includes(qs)) { pre.services = [qs]; delete pre.estimate; } } catch (e) {}
    const steps = $$("[data-bstep]", root);
    let step = 0, sending = false, requestSignature = "", requestId = "", backToPrice = "";
    const f = $("form", root);
    const notes = $("#b-notes", f), more = $("[data-b-more]", f);
    // A page cached from an older version can load this script; ask for a refresh instead of breaking.
    if (!$("#b-brand", f) || !more) {
      const body = $(".jobcard-body", root) || root;
      body.insertAdjacentHTML("afterbegin", `<p class="notice" data-b-stale>This booking page was updated. <a href="booking.html">Refresh the page</a> to book online, or <a href="${waUrl("")}" target="_blank" rel="noopener">book on WhatsApp</a>.</p>`);
      if (f) f.hidden = true;
      return;
    }
    const radioVal = (name) => { const r = $(`input[name="${name}"]:checked`, f); return r ? r.value : ""; };
    const setRadio = (name, value) => { const r = $$(`input[name="${name}"]`, f).find((x) => x.value === value); if (r) r.checked = true; return !!r; };
    const quickWa = $("[data-b-quick-wa]", root);
    const quickText = `Hello ${B.name}, I want to book a car service.\nCar: \nProblem: \nArea / PIN: `;
    if (quickWa) quickWa.href = waUrl(quickText);
    const quickWa2 = $("[data-b-quick-wa2]", root);
    if (quickWa2) quickWa2.href = waUrl(quickText);

    // Full service list, tucked away for customers who know the exact job.
    {
      const groups = {};
      C.services.filter((s) => s.inCalculator !== false).forEach((s) => { (groups[s.group] = groups[s.group] || []).push(s); });
      const pick = new Set(pre.services || []);
      $("[data-b-services]", f).innerHTML = Object.entries(groups).map(([g, list]) => `<details class="b-group"${list.some((s) => pick.has(s.id)) ? " open" : ""}><summary>${esc(g)} <span class="small muted" data-b-count-g></span></summary><div class="chips">${list.map((s) => `<label class="chip"><input type="checkbox" name="b-svc" value="${s.id}"><span>${esc(s.name)}</span></label>`).join("")}</div></details>`).join("");
    }
    const recount = () => {
      $$(".b-group", f).forEach((d) => { const n = $$("input:checked", d).length; $("[data-b-count-g]", d).textContent = n ? "· " + n + " selected" : ""; });
      const total = $$('input[name="b-svc"]:checked', f).length;
      $("[data-b-more-count]", f).textContent = total ? "· " + total + " selected" : "";
    };
    const svcErr = $("[data-svc-err]", f);
    const clearSvcErr = () => { svcErr.hidden = true; svcErr.textContent = ""; };
    $("[data-b-services]", f).addEventListener("change", (e) => {
      const cb = e.target;
      const svc = svcById[cb.value];
      if (cb.checked && svc && svc.exclusive) {
        $$('input[name="b-svc"]:checked', f).forEach((other) => {
          if (other !== cb && svcById[other.value].exclusive === svc.exclusive) other.checked = false;
        });
      }
      if (selectedCount() > F.maxServices) {
        cb.checked = false; svcErr.hidden = false; svcErr.textContent = `Choose up to ${F.maxServices} services per request.`;
      } else clearSvcErr();
      recount(); renderBookingQty();
    });
    $("[data-b-needs]", f).addEventListener("change", (e) => {
      if (selectedCount() > F.maxServices) { e.target.checked = false; svcErr.hidden = false; svcErr.textContent = `Choose up to ${F.maxServices} services per request.`; }
      else clearSvcErr();
    });
    function selectedCount() { return $$('input[name="b-svc"]:checked, input[name="b-need"]:checked', f).length; }

    // Prefill from the estimator (or ?service=ID).
    // Fuel: petrol by default; EV and hybrid models set it automatically (the customer can still change it).
    let fuelAuto = false;
    const autoFuel = () => {
      const flags = picker.get().flags, fuel = flags.includes("e") ? "electric" : flags.includes("y") ? "hybrid" : "";
      if (fuel) { setRadio("b-fuel", fuel); fuelAuto = true; }
      else if (fuelAuto) { setRadio("b-fuel", "petrol"); fuelAuto = false; }
    };
    $$('input[name="b-fuel"]', f).forEach((r) => r.addEventListener("change", () => { fuelAuto = false; }));
    const picker = carPicker($("#b-brand", f), $("#b-model", f), $("#b-model-other", f), () => { autoFuel(); invalidateEstimate(); ["b-brand", "b-model", "b-model-other"].forEach((id) => { const el = $("#" + id, f); if (el.getAttribute("aria-invalid") === "true") fieldError(el, ""); }); });
    if (brandById[pre.brand]) { picker.set(pre.brand, pre.model || ""); autoFuel(); }
    if (pre.fuel && C.fuels.some((x) => x.id === pre.fuel)) { setRadio("b-fuel", pre.fuel); fuelAuto = false; }
    (pre.services || []).forEach((id) => { const c = f.querySelector(`input[name="b-svc"][value="${id}"]`); if (c) c.checked = true; });
    if ((pre.services || []).length) more.open = true;
    if (pre.name) $("#b-name", f).value = pre.name;
    notes.value = [pre.symptoms, pre.lights && pre.lights.length ? "Warning lights: " + pre.lights.join(", ") : ""].filter(Boolean).join("\n");
    if (pre.area) { if (/^\d{6}$/.test(pre.area)) $("#b-pin", f).value = pre.area; else $("#b-address", f).value = pre.area; }
    const dateIn = $("#b-date", f), dateField = $("[data-b-date-field]", f);
    dateIn.min = today(); dateIn.max = lastDay();
    if (pre.date && !F.dateError(pre.date, today())) {
      if (pre.date === today()) setRadio("b-day", "today");
      else if (pre.date === isoPlusDays(today(), 1)) setRadio("b-day", "tomorrow");
      else { setRadio("b-day", "pick"); dateIn.value = pre.date; }
    }
    if (pre.time && !setRadio("b-time", pre.time)) {
      const opt = document.createElement("label"); opt.className = "seg-opt";
      opt.innerHTML = `<input type="radio" name="b-time" value="${esc(pre.time)}"><span>${esc(pre.time)}</span>`;
      $('input[name="b-time"]', f).closest(".seg").appendChild(opt); setRadio("b-time", pre.time);
    }
    if (pre.pickup === "no") setRadio("b-pickup", "no");
    if (pre.estimate) { const n = $("[data-b-estimate]", root); n.hidden = false; n.innerHTML = `<div class="status status--ok"><div><strong>Carried over from your estimate: ${esc(pre.estimate)}</strong>${C.pricing.isDemo ? "Demo prices — " : ""}final quote after inspection.</div></div>`; }
    recount();

    // Quantity must survive the estimator → booking handoff.
    const quantities = { ...pre.qty };
    function renderBookingQty() {
      const box = $("[data-b-qty]", f);
      const list = $$('input[name="b-svc"]:checked', f).map((cb) => svcById[cb.value]).filter((s) => s.qty);
      box.hidden = !list.length;
      box.innerHTML = list.map((s) => `<div class="field"><label for="bq-${s.id}">${esc(s.name)} — quantity (${esc(s.unit)})</label><input id="bq-${s.id}" data-b-qty-for="${s.id}" type="number" min="1" max="${s.qty.max}" value="${quantities[s.id] || 1}"></div>`).join("");
    }
    renderBookingQty();
    $("[data-b-qty]", f).addEventListener("input", (e) => {
      const id = e.target.dataset.bQtyFor;
      if (!id || !svcById[id]) return;
      quantities[id] = e.target.value;
      fieldError(e.target, F.quantityError(e.target.value, svcById[id].qty.max));
    });

    // A carried price is valid only while the car, jobs, quantities and pickup stay the same.
    function priceSelection() {
      const v = picker.get();
      // Only the car (incl. fuel) and the jobs change the price. Pickup, drop-off and the PIN don't, so they keep the estimate.
      return JSON.stringify([v.brandId, v.model.toLowerCase(), radioVal("b-fuel"),
        $$('input[name="b-svc"]:checked', f).map((cb) => [cb.value, quantities[cb.value] || 1])]);
    }
    const originalSelection = priceSelection();
    let estimateValid = !!pre.estimate;
    function invalidateEstimate() {
      if (!estimateValid || priceSelection() === originalSelection) return;
      estimateValid = false;
      $("[data-b-estimate]", root).innerHTML = '<p class="notice">Your vehicle or services changed. <a href="estimate.html">Recalculate your estimate</a>, or request a fresh quote with this booking.</p>';
      store.remove("cmi-booking");
    }
    const changed = (e) => {
      invalidateEstimate(); if (!sending) $("[data-b-result]", root).textContent = "";
      // Clear a field's message as soon as the customer fixes it.
      const t = e && e.target;
      if (t && t.getAttribute && t.getAttribute("aria-invalid") === "true" && !t.matches("[data-b-qty-for]")) fieldError(t, "");
    };
    f.addEventListener("change", changed);
    f.addEventListener("input", changed);

    const toggleAddr = () => {
      const drop = radioVal("b-pickup") === "no";
      $$("[data-addr]", f).forEach((el) => { el.hidden = drop; });
      if (drop) pinOut.innerHTML = "";
      const garage = $("[data-b-garage]", f); if (garage) garage.hidden = !drop;
      const map = $("[data-b-map]", f); if (map) map.hidden = drop || !loc;
    };
    let loc = null; // set only when the customer taps "Use my current location"
    const toggleDate = () => { dateField.hidden = radioVal("b-day") !== "pick"; };
    const pinIn = $("#b-pin", f), pinOut = $("[data-b-pin-result]", f);
    $$('input[name="b-pickup"]', f).forEach((r) => r.addEventListener("change", toggleAddr));
    $$('input[name="b-day"]', f).forEach((r) => r.addEventListener("change", () => { toggleDate(); if (radioVal("b-day") === "pick") dateIn.focus(); else fieldError(dateIn, ""); }));
    toggleAddr(); toggleDate();
    let pinT;
    const pinCheck = () => { const v = pinIn.value.trim(); pinOut.innerHTML = v && !/^\d{1,5}$/.test(v) ? areaMessage(checkArea(v), v, { noButton: true }) : ""; };
    pinIn.addEventListener("input", () => { clearTimeout(pinT); pinT = setTimeout(pinCheck, /^\d{6}$/.test(pinIn.value.trim()) ? 0 : 700); });
    if (pinIn.value) pinCheck();

    // Day buttons show the real date; on "Today", time slots that have already passed are switched off.
    const dayLabel = (iso) => { try { return new Date(iso + "T00:00:00Z").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", timeZone: "UTC" }); } catch (e) { return ""; } };
    let dayBase = today();
    const labelDays = () => $$("[data-b-day-sub]", f).forEach((el) => { el.textContent = dayLabel(isoPlusDays(dayBase, Number(el.dataset.bDaySub))); });
    labelDays();
    function slotEnds() {   // "Morning (7–12)" … "Night (8–11:30)" → end hour on a 24-hour clock
      let last = 0;
      return B.timeSlots.map((t) => {
        const m = /[–-]\s*(\d{1,2})(?::(\d{2}))?\)?\s*$/.exec(t);
        if (!m) return 24;
        let end = Number(m[1]) + (m[2] ? Number(m[2]) / 60 : 0);
        while (end <= last) end += 12;
        last = end; return end;
      });
    }
    const ends = slotEnds();
    function nowHourIST() {
      try {
        const parts = new Intl.DateTimeFormat("en-GB", { timeZone: B.timeZone || "Asia/Kolkata", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date());
        const g = (k) => Number((parts.find((x) => x.type === k) || {}).value || 0);
        return g("hour") + g("minute") / 60;
      } catch (e) { return new Date().getHours(); }
    }
    // A slot stops taking requests 30 minutes before it ends; the check repeats every minute while the page is open.
    const SLOT_CUTOFF = 0.5;
    const dayFirst = $('input[name="b-day"]', f), timeFirst = $('input[name="b-time"]', f);
    const TODAY_OVER = "Today's slots are over. Please choose another day.";
    const todayClosed = (h) => h >= Math.max(...ends) - SLOT_CUTOFF;
    function updateSlots() {
      let dropped = false;
      // Still open after midnight: "Tomorrow" is now today, and a "Today" choice (yesterday) has to be made again.
      if (today() !== dayBase) {
        const was = radioVal("b-day"); dayBase = today(); labelDays(); dateIn.min = today(); dateIn.max = lastDay();
        if (was === "tomorrow") setRadio("b-day", "today");
        else if (was === "today") { $('input[name="b-day"][value="today"]', f).checked = false; toggleDate(); fieldError(dayFirst, "The date has changed. Please choose the day again."); dropped = true; }
      }
      const h = nowHourIST(), pickedToday = radioVal("b-day") === "pick" && dateIn.value === today();
      const isToday = radioVal("b-day") === "today" || pickedToday;
      let anyOff = false;
      $$('input[name="b-time"]', f).forEach((r) => {
        const i = B.timeSlots.indexOf(r.value);
        const off = isToday && i >= 0 && h >= ends[i] - SLOT_CUTOFF;
        r.disabled = off; r.closest(".seg-opt").classList.toggle("off", off);
        if (off) { anyOff = true; if (r.checked) { setRadio("b-time", ""); fieldError(timeFirst, "That time has passed. Please choose another time."); dropped = true; } }
      });
      const note = $("[data-b-passed]", f); if (note) note.hidden = !anyOff;
      // Late at night "Today" has no slots left.
      const todayBtn = $('input[name="b-day"][value="today"]', f);
      const closed = todayClosed(h);
      todayBtn.disabled = closed; todayBtn.closest(".seg-opt").classList.toggle("off", closed);
      if (closed && todayBtn.checked) { todayBtn.checked = false; toggleDate(); fieldError(dayFirst, TODAY_OVER); dropped = true; }
      if (closed && pickedToday) { fieldError(dateIn, TODAY_OVER); dropped = true; }
      return dropped;
    }
    $$('input[name="b-day"]', f).forEach((r) => r.addEventListener("change", () => { fieldError(dayFirst, ""); updateSlots(); }));
    // On the form, after its own change handler, which clears the message of the field just edited.
    f.addEventListener("change", (e) => { if (e.target === dateIn) { fieldError(timeFirst, ""); updateSlots(); } });
    $$('input[name="b-time"]', f).forEach((r) => r.addEventListener("change", () => fieldError(timeFirst, "")));
    updateSlots();
    setInterval(updateSlots, 60000);

    // Optional: fill the pickup address from the phone's location. Typing always works too.
    const addrIn = $("#b-address", f), locBtn = $("[data-b-locate]", f), locMsg = $("[data-b-loc-msg]", f), mapBox = $("[data-b-map]", f);
    let autoAddr = "", autoPin = "", map = null, marker = null, geoT = null;
    const locSay = (text, kind = "") => { locMsg.textContent = text || ""; locMsg.hidden = !text; locMsg.className = "b-loc-msg" + (kind ? " b-loc-msg--" + kind : ""); };
    const locBusy = (busy) => { locBtn.disabled = busy; $("span", locBtn).textContent = busy ? "Finding your location…" : loc ? "Update my location" : "Use my current location"; locBtn.classList.toggle("busy", busy); };
    async function reverseGeocode(lat, lng) {
      const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), 8000);
      try {
        const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&accept-language=en&lat=${lat}&lon=${lng}`, { signal: ctl.signal, referrerPolicy: "strict-origin-when-cross-origin", credentials: "omit" });
        if (!res.ok) throw new Error("HTTP " + res.status);
        const a = (await res.json()).address || {};
        const parts = [a.house_number && a.road ? a.house_number + " " + a.road : a.road, a.neighbourhood || a.quarter, a.suburb, a.city_district && a.city_district !== a.suburb ? a.city_district : "", a.city || a.town || a.village || a.county]
          .filter(Boolean).filter((x, i, arr) => arr.indexOf(x) === i);
        const pin = String(a.postcode || "").replace(/\s/g, "");
        return { address: parts.join(", ").slice(0, 200), pin: /^[1-9]\d{5}$/.test(pin) ? pin : "" };
      } finally { clearTimeout(timer); }
    }
    async function fillFromLocation(fromDrag) {
      let found = null;
      try { found = await reverseGeocode(loc.lat, loc.lng); } catch (e) { found = null; }
      if (!found || (!found.address && !found.pin)) { locSay("We saved your map location, but couldn't look up the street. Please type your address.", "warn"); return; }
      const typed = addrIn.value.trim();
      if (found.address && (!typed || typed === autoAddr)) { addrIn.value = found.address; autoAddr = found.address; fieldError(addrIn, ""); }
      if (found.pin && (!pinIn.value.trim() || pinIn.value.trim() === autoPin)) { pinIn.value = found.pin; autoPin = found.pin; fieldError(pinIn, ""); pinCheck(); }
      changed({});
      if (loc.acc > 500) locSay(`Your location is approximate (about ${Math.round(loc.acc / 100) / 10} km). Please check the address and drag the pin if needed.`, "warn");
      else locSay(typed && typed !== autoAddr ? "Location added. We kept the address you typed — check the PIN." : "Location found. Please add your house number or a landmark.", "ok");
      if (!fromDrag && (!typed || typed === autoAddr)) { addrIn.focus({ preventScroll: true }); try { addrIn.setSelectionRange(0, 0); } catch (e) {} }
    }
    function loadLeaflet() {
      if (window.L) return Promise.resolve(window.L);
      const base = "assets/vendor/leaflet/";
      if (!document.querySelector('link[data-leaflet]')) { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = base + "leaflet.css"; l.dataset.leaflet = ""; document.head.appendChild(l); }
      return new Promise((resolve, reject) => { const sc = document.createElement("script"); sc.src = base + "leaflet.js"; sc.onload = () => resolve(window.L); sc.onerror = reject; document.head.appendChild(sc); });
    }
    async function showMap() {
      mapBox.hidden = false;
      try {
        const Lf = await loadLeaflet();
        if (!map) {
          Lf.Icon.Default.imagePath = "assets/vendor/leaflet/images/";
          map = Lf.map($("[data-b-map-canvas]", f), { zoomControl: true, attributionControl: true }).setView([loc.lat, loc.lng], 17);
          Lf.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(map);
          marker = Lf.marker([loc.lat, loc.lng], { draggable: true, keyboard: true, title: "Your pickup spot" }).addTo(map);
          marker.on("dragend", () => {
            const ll = marker.getLatLng(); loc = { lat: ll.lat, lng: ll.lng, acc: 10 };
            clearTimeout(geoT); geoT = setTimeout(() => fillFromLocation(true), 600);
          });
        } else { map.setView([loc.lat, loc.lng], 17); marker.setLatLng([loc.lat, loc.lng]); }
        setTimeout(() => map.invalidateSize(), 60);
      } catch (e) { mapBox.querySelector("[data-b-map-canvas]").hidden = true; }
    }
    locBtn.addEventListener("click", () => {
      if (!("geolocation" in navigator)) { locSay("Location isn't available on this device. Please type your address below.", "warn"); return; }
      locBusy(true); locSay("");
      navigator.geolocation.getCurrentPosition(async (pos) => {
        loc = { lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy || 0 };
        await fillFromLocation(false); locBusy(false); showMap();
      }, (err) => {
        locBusy(false);
        locSay(err && err.code === 1 ? "Location permission is blocked. No problem — please type your address below." : "Couldn't get your location. Please type your address below.", "warn");
      }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 });
    });
    $("[data-b-loc-clear]", f).addEventListener("click", () => {
      loc = null; mapBox.hidden = true;
      if (addrIn.value.trim() === autoAddr) addrIn.value = "";
      if (pinIn.value.trim() === autoPin) { pinIn.value = ""; pinOut.innerHTML = ""; }
      autoAddr = autoPin = ""; locSay(""); locBusy(false); changed({}); addrIn.focus();
    });
    const mapLink = () => loc ? `https://maps.google.com/?q=${loc.lat.toFixed(6)},${loc.lng.toFixed(6)}` : "";

    function chosenDate() {
      const d = radioVal("b-day");
      if (d === "today") return today();
      if (d === "tomorrow") return isoPlusDays(today(), 1);
      if (d === "pick") return dateIn.value;
      return "";
    }
    function validate(i) {
      let ok = true;
      if (i === 0) {
        const gap = picker.missing();
        ok = fieldError($("#b-brand", f), gap && gap.id === "b-brand" ? "Choose your car brand." : "") && ok;
        ok = fieldError($("#b-model", f), gap && gap.id === "b-model" ? "Choose your model, or “My model isn't listed”." : "") && ok;
        ok = fieldError($("#b-model-other", f), gap && gap.id === "b-model-other" ? "Type your car model." : "") && ok;
        const count = selectedCount();
        const msg = !count && notes.value.trim().length < 3 ? "Tap what your car needs — or choose “Not sure — please check”." : count > F.maxServices ? `Choose up to ${F.maxServices} services per request.` : "";
        svcErr.hidden = !msg; svcErr.textContent = msg;
        if (msg && ok) { svcErr.tabIndex = -1; svcErr.focus(); }
        ok = !msg && ok;
        for (const el of $$("[data-b-qty-for]", f)) ok = fieldError(el, F.quantityError(el.value, svcById[el.dataset.bQtyFor].qty.max)) && ok;
      }
      if (i === 1) {
        if (updateSlots()) ok = false;   // a chosen slot may have passed while the form was open
        ok = fieldError($("#b-name", f), $("#b-name", f).value.trim().length >= 2 ? "" : NAME_MSG) && ok;
        ok = fieldError($("#b-mobile", f), cleanMobile($("#b-mobile", f).value) ? "" : "Enter a valid 10-digit Indian mobile number.") && ok;
        if (radioVal("b-pickup") === "yes") {
          ok = fieldError($("#b-address", f), $("#b-address", f).value.trim().length >= 5 ? "" : "Enter the pickup address.") && ok;
          ok = fieldError(pinIn, F.validPin(pinIn.value) ? "" : "Enter a 6-digit PIN code (it cannot start with 0).") && ok;
        }
        if (radioVal("b-day") === "pick") ok = fieldError(dateIn, dateIn.value ? dateIssue(dateIn) || (dateIn.value === today() && todayClosed(nowHourIST()) ? TODAY_OVER : "") : "Choose a date, or pick Today / Tomorrow.") && ok;
        else fieldError(dateIn, "");
      }
      if (!ok) { const inv = $('[aria-invalid="true"]', steps[i]); if (inv) inv.focus(); }
      return ok;
    }
    function payload() {
      const v = picker.get();
      const needs = $$('input[name="b-need"]:checked', f).map((i) => i.value);
      const picked = $$('input[name="b-svc"]:checked', f).map((i) => {
        const s = svcById[i.value];
        return s.name + (s.qty ? " × " + (quantities[s.id] || 1) + " " + s.unit.replace(/^per /, "") + "(s)" : "");
      });
      let services = [...needs, ...picked].slice(0, 30);
      if (!services.length) services = ["Problem described in notes"];
      const category = v.category || (estimateValid ? pre.category || "" : "");
      const partsGrade = estimateValid && Object.hasOwn(C.pricing.partsGrade, pre.partsGrade) ? pre.partsGrade : "";
      const pickup = radioVal("b-pickup") === "no" ? "no" : "yes";
      return {
        name: $("#b-name", f).value.trim(), mobile: cleanMobile($("#b-mobile", f).value), contactMethod: "WhatsApp",
        brand: v.brandName, model: v.model, registration: "",
        year: estimateValid && pre.year ? String(pre.year) : "", fuel: radioVal("b-fuel") || (v.flags.includes("e") ? "electric" : v.flags.includes("y") ? "hybrid" : "petrol"),
        services,
        serviceItems: $$('input[name="b-svc"]:checked', f).map((i) => ({ id: i.value, qty: svcById[i.value].qty ? Number(quantities[i.value] || 1) : 1 })),
        partsGrade, category,
        notes: [notes.value.trim(), partsGrade ? `Parts preference: ${C.pricing.partsGrade[partsGrade].label}` : "", estimateValid && pre.category ? `Vehicle category: ${pre.category}` : "", pickup === "yes" && loc ? `Pickup location (map): ${mapLink()}` : ""].filter(Boolean).join("\n"),
        pickup, address: pickup === "yes" ? $("#b-address", f).value.trim() : "", pin: pickup === "yes" ? pinIn.value.trim() : "",
        date: chosenDate(), time: radioVal("b-time"), estimate: estimateValid ? pre.estimate : ""
      };
    }
    function bookingText(p) {
      const fuel = p.fuel ? ((C.fuels.find((x) => x.id === p.fuel) || {}).label || p.fuel) : "";
      const area = p.pickup === "yes" ? checkArea(p.pin) : null;
      // The map link gets its own line, right under the pickup address.
      const noteLines = (p.notes || "").split("\n");
      const locLine = noteLines.find((l) => l.startsWith("Pickup location (map):")) || "";
      const notesText = noteLines.filter((l) => l !== locLine).join("\n");
      return [
        `Hello ${B.name}, booking request from your website.`,
        `Name: ${p.name}`, `Mobile: ${p.mobile}`,
        `Car: ${[p.brand, p.model, p.year ? "(" + p.year + ")" : ""].filter(Boolean).join(" ")}${fuel ? ", " + fuel : ""}`,
        `Needs: ${p.services.join(", ")}`,
        p.estimate ? `Website estimate: ${p.estimate}` : null,
        notesText ? `Notes: ${notesText}` : null,
        p.pickup === "yes" ? `Pickup & drop: Yes — ${p.address}, ${p.pin}${area && area.status === "covered" ? " (in your confirmed service area)" : " (please confirm availability)"}` : "Pickup & drop: No, I'll drop the car",
        locLine || null,
        p.date || p.time ? `Preferred: ${[p.date ? prettyDate(p.date) : "", p.time].filter(Boolean).join(", ")}` : null,
        "Please confirm the slot."
      ].filter(Boolean).join("\n");
    }
    function whenText(p) {
      const day = p.date === today() ? "Today" : p.date === isoPlusDays(today(), 1) ? "Tomorrow" : p.date ? prettyDate(p.date) : "Any day";
      return [day, p.time || "Any time"];
    }
    // What happens next — shown once the garage has the request.
    function successHtml(p) {
      const first = p.name.split(/\s+/)[0];
      const reply = B.bookingReplyTime ? ` ${esc(B.bookingReplyTime)}` : "";
      // Each item gets its own element so the Hindi view can translate it.
      const rows = [
        ["Car", [[p.brand, p.model].filter(Boolean).join(" ")]],
        ["Needs", p.services],
        ["Pickup", [p.pickup === "yes" ? `Yes — ${p.pin}` : "No, I'll drop it"]],
        ["When", whenText(p)]
      ];
      return `<div class="b-done">
        <div class="b-done-head"><span class="b-done-tick" aria-hidden="true"><svg viewBox="0 0 24 24"><use href="#i-check"/></svg></span><div><h2>Request received, ${esc(first)}!</h2><p>We'll WhatsApp or call you on <strong>${esc(p.mobile)}</strong>${reply} to confirm your slot.</p></div></div>
        <dl class="b-done-sum">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v.map((x) => `<span>${esc(x)}</span>`).join(", ")}</dd></div>`).join("")}</dl>
        <h3 class="b-done-title">What happens next</h3>
        <ol class="b-next">
          <li><strong>We confirm your slot</strong><span>on WhatsApp or a call${p.pickup === "yes" ? ", with the pickup time" : ""}.</span></li>
          <li><strong>We check the car</strong><span>and tell you the final price.</span></li>
          <li><strong>Work starts only after you say OK.</strong><span>No extra work without your approval.</span></li>
        </ol>
        <p class="small muted">Your booking is confirmed only after we call or message you.</p>
        <div class="b-done-actions"><a class="btn btn--outline" data-tel href="tel:${esc(B.phoneE164)}">${ICON.phone} Call us</a><a class="btn btn--wa" target="_blank" rel="noopener" href="${waUrl(`Hello ${B.name}, I just sent a booking request on your website (name: ${p.name}, mobile: ${p.mobile}).`)}">${ICON.wa} WhatsApp us</a></div>
      </div>`;
    }
    function show(i, moveFocus = true) {
      step = i;
      steps.forEach((s, k) => { s.hidden = k !== i; });
      $$(".steps-bar span", root).forEach((s, k) => s.classList.toggle("on", k <= i));
      $("[data-b-back]", root).hidden = i === 0;
      $("[data-b-back]", root).textContent = backToPrice && i === 1 ? "← My price" : "Back";
      $("[data-b-next] span", root).textContent = i === steps.length - 1 ? (B.bookingEndpoint ? "Send booking request" : "Review & send") : "Next";
      $("[data-b-count]", root).textContent = `Step ${i + 1} of ${steps.length}`;
      // Step 2: the big WhatsApp button becomes a small link, and a summary shows what is being booked.
      const q = $(".b-quick", root); if (q && !f.hidden) q.hidden = i > 0;
      const small = $("[data-b-wa-small]", root); if (small) small.hidden = i === 0;
      $("[data-b-estimate]", root).classList.toggle("on-step2", i > 0);
      if (i > 0) renderSummary();
      if (moveFocus) {
        focusStep(steps[i]);
        const top = root.getBoundingClientRect().top;
        if (top < 0) root.scrollIntoView({ block: "start" });
      }
    }
    // From the calculator, "Back" returns to the calculator (choices kept) instead of opening booking's own first step.
    const goBack = () => { if (backToPrice) location.href = backToPrice; else show(Math.max(0, step - 1)); };
    $("[data-b-back]", root).addEventListener("click", () => { if (step === 1) goBack(); else show(Math.max(0, step - 1)); });
    function renderSummary() {
      const box = $("[data-b-summary]", f); if (!box) return;
      const v = picker.get();
      const needs = [...$$('input[name="b-need"]:checked', f).map((i) => i.value), ...$$('input[name="b-svc"]:checked', f).map((i) => svcById[i.value].name)];
      const est = estimateValid && pre.estimate ? pre.estimate : "";
      box.innerHTML = `<div class="b-sum-main"><b class="b-sum-car">${esc([v.brandName, v.model].filter(Boolean).join(" ") || "Your car")}</b><span class="b-sum-needs">${needs.length ? needs.map((n) => `<span>${esc(n)}</span>`).join(", ") : '<span>Problem described in notes</span>'}</span>${est ? `<span class="b-sum-est"><small>Your estimate</small><strong>${esc(est)}</strong></span>` : ""}</div><button type="button" class="b-sum-edit" data-b-edit-step1>Edit</button>`;
      $("[data-b-edit-step1]", box).addEventListener("click", goBack);
    }
    // Tell the customer what actually happened. Resending unchanged details reuses the same
    // request ID, and the server ignores duplicates, so "press Send again" is safe.
    function bookingFailure(err, timedOut) {
      const status = err && err.status;
      if (err && err.offline) return { title: "You're offline. Your request was not sent.", text: "Connect to the internet and press Send request again, or send the same details on WhatsApp.", button: "Send on WhatsApp" };
      if (status === 400 || status === 413 || status === 415) return { title: "We couldn't accept these details.", text: "Your request was not saved. Please check your details and try again, or send them on WhatsApp.", button: "Send on WhatsApp" };
      if (status === 429) return { title: "Too many requests from this number.", text: "Your request was not saved. Please call or WhatsApp the garage to book.", button: "Send on WhatsApp" };
      if (status === 403 || status === 404 || status === 405) return { title: "Online booking isn't available right now.", text: "Your request was not saved. Please send it on WhatsApp or call the garage.", button: "Send on WhatsApp" };
      if (status === 409) return { title: "An earlier version of this request already reached us.", text: "Please message the garage on WhatsApp with any changes instead of resending.", button: "Message on WhatsApp" };
      return { title: timedOut ? "The request timed out." : "We couldn't confirm your request.", text: "It may or may not have reached the garage. You can safely press Send request again — the same request is never booked twice — or check with us on WhatsApp.", button: "Check on WhatsApp" };
    }
    function hideQuick(hidden) {
      const q = $(".b-quick", root); if (q) q.hidden = hidden || step > 0;
      const small = $("[data-b-wa-small]", root); if (small) small.hidden = hidden || step === 0;
      $(".jobcard-head", root).hidden = hidden; $(".steps-bar", root).hidden = hidden;
    }
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (sending || !validate(step)) return;
      if (step < steps.length - 1) return show(step + 1);
      for (let i = 0; i < steps.length; i++) { if (!validate(i)) { show(i); return; } }
      invalidateEstimate();
      const p = payload();
      const out = $("[data-b-result]", root);
      const btn = $("[data-b-next]", root);
      if (B.bookingEndpoint) {
        sending = true; f.inert = true; f.setAttribute("aria-busy", "true");
        btn.disabled = true; $("[data-b-back]", root).disabled = true;
        $("[data-b-next] span", root).textContent = "Sending…";
        out.textContent = "Sending your request…";
        const controller = new AbortController();
        const timeoutMs = Number(B.bookingTimeoutMs) > 0 ? Math.min(Number(B.bookingTimeoutMs), 60000) : 15000;
        const timer = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const endpoint = new URL(B.bookingEndpoint, location.href);
          if (endpoint.protocol !== "https:" && !(endpoint.origin === location.origin && endpoint.protocol === "http:")) throw new Error("Unsafe endpoint");
          const body = JSON.stringify(p);
          const headers = { "Content-Type": "application/json", ...(B.bookingHeaders || {}) };
          if (B.bookingIdempotency) {
            if (requestSignature !== body) { requestSignature = body; requestId = crypto.randomUUID(); }
            headers["X-Idempotency-Key"] = requestId;
          }
          let res;
          try { res = await fetch(endpoint.href, { method: "POST", headers, body, signal: controller.signal, referrerPolicy: "no-referrer", credentials: "omit" }); }
          catch (netErr) { netErr.offline = typeof navigator !== "undefined" && navigator.onLine === false; throw netErr; }
          if (!res.ok) { const httpErr = new Error("HTTP " + res.status); httpErr.status = res.status; throw httpErr; }
          const acknowledgement = await res.json();
          if (!F.receipt(acknowledgement, B.bookingIdempotency ? requestId : "")) throw new Error("Receipt not confirmed");
          f.hidden = true; store.remove("cmi-booking"); store.remove("cmi-est"); store.remove("cmi-est-back"); hideQuick(true); $("[data-b-estimate]", root).hidden = true;
          out.innerHTML = successHtml(p);
          track("booking_request");
        } catch (err) {
          const fail = bookingFailure(err, controller.signal.aborted);
          out.innerHTML = `<div class="status status--bad" role="alert"><div><strong>${esc(fail.title)}</strong>${esc(fail.text)}</div></div><a class="btn btn--wa" target="_blank" rel="noopener" href="${waUrl(bookingText(p))}">${ICON.wa} ${esc(fail.button)}</a>`;
        } finally {
          clearTimeout(timer); sending = false; f.inert = false; f.removeAttribute("aria-busy");
          btn.disabled = false; $("[data-b-back]", root).disabled = false; show(step, false);
          if (f.hidden) { out.setAttribute("tabindex", "-1"); out.focus({ preventScroll: true }); root.scrollIntoView({ block: "start" }); }
        }
        return;
      }
      // No backend configured → WhatsApp fallback
      f.hidden = true; hideQuick(true);
      out.innerHTML = `<div class="success">
        <div class="step-title"><span class="num">Last step</span><h2>Send your request on WhatsApp</h2></div>
        <pre class="summary-chip" style="white-space:pre-wrap;margin:0">${esc(bookingText(p))}</pre>
        <a class="btn btn--wa btn--block" data-b-wa target="_blank" rel="noopener" href="${waUrl(bookingText(p))}">${ICON.wa} Open WhatsApp & send</a>
        <p class="small muted"><strong>How bookings work:</strong> this website doesn't store bookings in a database. Your details go to the garage only through the WhatsApp message you send. Your request is placed only when you press send in WhatsApp. We'll reply to confirm the slot and quotation. If WhatsApp doesn't open, call <span class="phone-line" style="color:inherit">${esc(B.phoneDisplay)}</span>.</p>
        <button type="button" class="btn btn--outline btn--sm" data-b-edit>Edit details</button>
        <div data-b-after></div></div>`;
      out.setAttribute("tabindex", "-1"); out.focus({ preventScroll: true }); root.scrollIntoView({ block: "start" });
      $("[data-b-wa]", out).addEventListener("click", () => {
        store.remove("cmi-booking");
        $("[data-b-after]", out).innerHTML = `<div class="status status--ok"><div><strong>WhatsApp opened with your details.</strong>Press send in WhatsApp to complete the request.</div></div>`;
      });
      $("[data-b-edit]", out).addEventListener("click", () => { f.hidden = false; hideQuick(false); out.innerHTML = ""; });
    });
    // Coming from the calculator with the car and jobs already chosen: open straight at "your details".
    const fromCalc = !!(pre.estimate && !picker.missing() && selectedCount());
    if (fromCalc) {
      const back = store.get("cmi-est-back");
      if (typeof back === "string" && /^[a-z0-9-]+\.html(#[a-z0-9-]+)?$/.test(back)) backToPrice = back;
    }
    show(fromCalc ? 1 : 0, false);
  }

  /* ---------- Display language ---------- */
  function applyLang(lang) {
    if (window.CMI_I18N?.available) { window.CMI_I18N.apply(lang); return; }
    // If a language asset fails, keep the English controls usable and correctly tagged.
    document.documentElement.lang = "en";
    $$(".lang-toggle").forEach(button => {
      button.disabled = true;
      button.lang = "hi";
      button.title = "Hindi could not load. Refresh to try again.";
    });
  }

  /* ---------- Boot ---------- */
  function boot() {
    $$("[data-estimator]").forEach(mountEstimator);
    // Home hero price tiles (phones): open the calculator with that job ticked, ready for the car.
    $$("[data-hero-svc]").forEach((a) => a.addEventListener("click", (e) => {
      const est = $("#estimate[data-estimator]");
      if (!est || !est.cmiPreset) return;
      e.preventDefault();
      est.cmiPreset([a.dataset.heroSvc]);
      est.scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(() => est.cmiFocusCar && est.cmiFocusCar(), 450);
    }));
    $$("[data-booking]").forEach(mountBooking);
    renderPackages(); renderRateTables(); renderReviews(); renderAreas(); mountGallery();
    $$("form[data-review-form]").forEach(mountReviewForm);
    $$("[data-workshop-slider]").forEach(mountWorkshopSlider);
    $$("[data-service-explorer]").forEach(mountServiceExplorer);
    $$("form[data-quick-book]").forEach(mountQuickBook);
    $$(".field input, .field select, .field textarea").forEach(el => { if ($(".err", el.closest(".field"))) errorBox(el); });
    const mobileActions = $(".mbar");
    if (mobileActions && typeof ResizeObserver !== "undefined") new ResizeObserver(() => {
      document.documentElement.style.setProperty("--mobile-actions-height", Math.ceil(mobileActions.getBoundingClientRect().height) + "px");
    }).observe(mobileActions);
    // Slide the bottom action bar away while someone types, so it never sits over a field.
    if (mobileActions) {
      const typingField = (el) => el && el.matches && el.matches("input:not([type=radio]):not([type=checkbox]):not([type=button]):not([type=submit]), textarea, select");
      document.addEventListener("focusin", (e) => { if (typingField(e.target)) document.body.classList.add("is-typing"); });
      document.addEventListener("focusout", (e) => { if (!typingField(e.relatedTarget)) document.body.classList.remove("is-typing"); });
    }
    // Phones: hide the bottom action bar while the calculator fills the middle of the screen (its price bar has Book + WhatsApp).
    if (mobileActions && typeof IntersectionObserver !== "undefined") {
      const onScreen = new Set();
      const io = new IntersectionObserver((entries) => {
        entries.forEach((e) => { e.isIntersecting ? onScreen.add(e.target) : onScreen.delete(e.target); });
        document.body.classList.toggle("est-on-screen", onScreen.size > 0);
      }, { rootMargin: "-30% 0px -30% 0px" });
      $$("[data-estimator] form").forEach((el) => io.observe(el));
    }
    wireWhatsApp();
    $$("[data-phone]").forEach((el) => { el.textContent = B.phoneDisplay; });
    const menu = $(".menu-btn"), nav = $(".nav");
    if (menu && nav) {
      const toggles = $$("[data-nav-toggle]", nav), wide = window.matchMedia("(min-width: 1024px)");
      const setDrop = (toggle, open) => { toggle.setAttribute("aria-expanded", String(open)); toggle.parentElement.classList.toggle("is-open", open); };
      const closeDrops = (except) => toggles.forEach((t) => { if (t !== except) setDrop(t, false); });
      toggles.forEach((toggle) => {
        const item = toggle.parentElement;
        let timer, hovered = false;
        toggle.setAttribute("role", "button"); toggle.setAttribute("aria-controls", toggle.dataset.navToggle); setDrop(toggle, false);
        item.addEventListener("pointerenter", (e) => { if (e.pointerType !== "mouse" || !wide.matches) return; clearTimeout(timer); hovered = true; closeDrops(toggle); setDrop(toggle, true); });
        item.addEventListener("pointerleave", (e) => { if (e.pointerType !== "mouse" || !wide.matches) return; timer = setTimeout(() => { hovered = false; setDrop(toggle, false); }, 180); });
        item.addEventListener("focusout", (e) => { if (wide.matches && !hovered && e.relatedTarget && !item.contains(e.relatedTarget)) setDrop(toggle, false); });
        toggle.addEventListener("click", (e) => {
          if (e.ctrlKey || e.metaKey || e.shiftKey) return;
          e.preventDefault();
          // The mouse has already opened it, so a click must not close it again.
          const open = hovered && e.detail > 0 ? true : toggle.getAttribute("aria-expanded") !== "true";
          closeDrops(toggle); setDrop(toggle, open);
          if (open && !wide.matches) nav.scrollTop += item.getBoundingClientRect().top - nav.getBoundingClientRect().top - 6;
        });
        toggle.addEventListener("keydown", (e) => { if (e.key === " ") { e.preventDefault(); toggle.click(); } });
      });
      const closeMenu = () => { closeDrops(); nav.classList.remove("open"); menu.setAttribute("aria-expanded", "false"); document.documentElement.classList.remove("menu-open"); };
      menu.addEventListener("click", () => { const open = nav.classList.toggle("open"); menu.setAttribute("aria-expanded", String(open)); document.documentElement.classList.toggle("menu-open", open); });
      nav.addEventListener("click", (e) => { const a = e.target.closest("a"); if (a && !a.dataset.navToggle) closeMenu(); });
      document.addEventListener("keydown", (e) => { if (e.key !== "Escape") return;
        const opened = toggles.find((t) => t.getAttribute("aria-expanded") === "true");
        if (nav.classList.contains("open")) { closeMenu(); menu.focus(); }
        else if (opened) { const inside = opened.parentElement.contains(document.activeElement); closeDrops(); if (inside) opened.focus(); }
      });
      document.addEventListener("click", (e) => { if (!nav.contains(e.target) && !menu.contains(e.target)) closeMenu(); });
    }
    let lang = store.lget("cmi-lang") || "en";
    applyLang(lang);
    $$(".lang-toggle").forEach((b) => b.addEventListener("click", () => { lang = lang === "hi" ? "en" : "hi"; store.lset("cmi-lang", lang); applyLang(lang); }));
    $$("[data-year]").forEach((el) => { el.textContent = new Date().getFullYear(); });
    renderOpenStatus(); setInterval(renderOpenStatus, 60000);
    mountAnalytics();
  }
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", boot) : boot();
})();
