// Run: node tests/area.test.js
const assert = require("assert");
const A = require("../public/assets/js/service-areas.js");
const { checkArea, pickupState } = require("../public/assets/js/area-check.js");

let passed = 0;
function test(name, fn) { fn(); passed++; console.log("✓ " + name); }
const st = (q) => checkArea(A, q).status;

test("452020 is covered (Kasturbagram / Palda / Tillor)", () => {
  const r = checkArea(A, "452020");
  assert.equal(r.status, "covered");
  assert.equal(r.message, "Great news! Pickup and drop are available in your area, subject to booking confirmation.");
  assert.equal(pickupState(r), "free");
});

test("All core city PINs are covered", () => {
  ["452001", "452002", "452003", "452005", "452006", "452007", "452009", "452010", "452011", "452012", "452013", "452014", "452015", "452016", "452018"]
    .forEach((p) => assert.equal(st(p), "covered", p));
});

test("Spaces and dashes are tolerated: '452 010', '452-020'", () => {
  assert.equal(st("452 010"), "covered");
  assert.equal(st("452-020"), "covered");
});

test("Unverified Indore PINs are not promised (452004, 452008 → not-listed, pending)", () => {
  const r = checkArea(A, "452004");
  assert.equal(r.status, "not-listed");
  assert.equal(r.pending, true);
  assert.equal(r.message, "Your location is not in our confirmed service list yet. Contact us to check availability.");
});

test("Valid PINs outside coverage → not-listed (Mhow, Rau-area, Delhi, 452017)", () => {
  ["453441", "453331", "110001", "452017", "452019"].forEach((p) => assert.equal(st(p), "not-listed", p));
  assert.equal(pickupState(checkArea(A, "453441")), "outside");
});

test("Incomplete PINs", () => {
  ["4", "45", "4520", "45201"].forEach((p) => assert.equal(st(p), "incomplete", p));
});

test("Invalid PINs", () => {
  ["45201a", "052010", "4520100", "45@010", "4520 100"].forEach((p) => assert.equal(st(p), "invalid", p));
});

test("Empty input", () => { assert.equal(st(""), "empty"); assert.equal(st("   "), "empty"); });

test("Locality names resolve to their PIN", () => {
  const r = checkArea(A, "vijay nagar");
  assert.equal(r.status, "covered"); assert.equal(r.pin, "452010"); assert.equal(r.locality, "Vijay Nagar");
  assert.equal(checkArea(A, "Kasturbagram").pin, "452020");
  assert.equal(checkArea(A, "Khajrana").status, "covered");
  assert.equal(checkArea(A, "Mhow").status, "not-listed");
});

test("Unknown locality asks for the PIN", () => {
  assert.equal(st("Atlantis"), "unknown-locality");
  assert.equal(st("ab"), "unknown-locality");
});

test("Common Indore areas ask for the PIN instead of 'couldn't find'", () => {
  ["Palasia", "Bhawarkua", "Sapna Sangeeta", "Scheme 54", "Silicon City", "super corridor", "MR 10"].forEach((q) => {
    const r = checkArea(A, q);
    assert.equal(r.status, "city", q);
    assert.match(r.message, /is in Indore\. Enter your 6-digit PIN code/);
    assert.equal(pickupState(r), "unknown");
  });
});

test("The garage's own area (Choithram Mandi) is covered on 452012", () => {
  ["Choithram", "Choithram Mandi"].forEach((q) => { const r = checkArea(A, q); assert.equal(r.status, "covered", q); assert.equal(r.pin, "452012"); });
  assert.equal(st("Xyzabc nagar"), "unknown-locality");
});

test("Generic words and names of other places never confirm pickup", () => {
  ["Indore", "indore mp", "Nagar", "Road", "Colony", "Square", "Mandi", "Catholic Colony", "Rajendra Nagar Mumbai", "Vijay Nagar Bhopal", "Industrial", "Indor", "Mhow Road", "Mhownaka Bhopal"].forEach((q) => {
    const r = checkArea(A, q);
    assert.equal(r.status, "unknown-locality", q); assert.equal(r.pin, undefined, q); assert.equal(pickupState(r), "unknown", q);
  });
});

test("Mhow Naka and Sanwer Road are Indore areas, not Mhow or Sanwer town", () => {
  ["Mhow Naka", "Sanwer Road", "sanwer road indore", "Juni Indore"].forEach((q) => assert.equal(st(q), "city", q));
  assert.equal(st("Sanwer"), "not-listed");
  assert.equal(checkArea(A, "Sanwer Link Road").pin, "452010");
});

test("City suffix, the start of a unique name and a PIN inside the text still work", () => {
  assert.equal(checkArea(A, "Vijay Nagar, Indore").pin, "452010");
  assert.equal(checkArea(A, "Vijay Nagar Indore MP").pin, "452010");
  assert.equal(checkArea(A, "Khatiwala").pin, "452014");
  assert.equal(checkArea(A, "Tillor").pin, "452020");
  assert.equal(checkArea(A, "CAT").pin, "452013");
  assert.equal(checkArea(A, "Rajendra Nagar 452012").pin, "452012");
  assert.equal(st("Rajendra Nagar Mumbai 400001"), "not-listed");
});

test("Every listed locality and Indore area resolves to itself", () => {
  A.localities.forEach(([n, pin]) => assert.equal(checkArea(A, n).pin, pin, n));
  A.cityLocalities.forEach((n) => assert.equal(checkArea(A, n).locality, n, n));
});

test("Config sanity: every covered PIN is 6 digits, no duplicates, no overlap with pending", () => {
  assert(A.coveredPins.every((p) => /^[1-9]\d{5}$/.test(p)));
  assert.equal(new Set(A.coveredPins).size, A.coveredPins.length);
  assert(!A.pendingPins.some((p) => A.coveredPins.includes(p)));
});

console.log(`\n${passed} tests passed`);
