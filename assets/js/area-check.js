/* Pickup-area checker — pure function, no DOM (unit-tested in tests/area.test.js).
   checkArea(areas, input) → { status, pin, locality, message, pending }
   status: "covered" | "not-listed" | "city" (known Indore area, PIN needed) | "incomplete" | "invalid" | "unknown-locality" | "empty" */
(function (root) {
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");

  // Words that fit many places: never enough to confirm pickup on their own.
  const GENERIC = ["indore", "nagar", "road", "colony", "square", "mandi", "chowk", "ganj", "scheme", "ring", "airport", "industrial", "industrialarea", "army", "high"];

  function checkArea(A, raw) {
    const q = String(raw == null ? "" : raw).trim();
    const M = A.messages;
    if (!q) return { status: "empty", message: M.empty };

    const compact = q.replace(/[\s-]/g, "");
    // Mostly digits is a PIN (a typo like "45201a" too); "Scheme 54" or "MR 10" are area names.
    const digits = (compact.match(/\d/g) || []).length, letters = (q.match(/[a-z]/gi) || []).length;
    const isPinLike = digits > 0 && digits > letters;

    if (isPinLike) {
      if (!/^\d+$/.test(compact)) return { status: "invalid", message: M.invalid };
      if (compact.length < 6) return { status: "incomplete", message: M.incomplete, digits: compact.length };
      if (compact.length > 6 || compact[0] === "0") return { status: "invalid", message: M.invalid };
      return fromPin(A, compact, null);
    }

    // "Vijay Nagar 452010": the PIN decides.
    const pinInText = /(?:^|\D)([1-9]\d{5})(?:\D|$)/.exec(q);
    if (pinInText) return fromPin(A, pinInText[1], null);

    const unknown = { status: "unknown-locality", message: M.unknownLocality };
    const nq = norm(q).replace(/(.)indore(mp|madhyapradesh)?(india)?$/, "$1");   // "Vijay Nagar, Indore"
    if (nq.length < 3 || GENERIC.includes(nq)) return unknown;
    const cities = A.cityLocalities || [];
    const askPin = (name) => M.cityNeedsPin ? { status: "city", locality: name, message: M.cityNeedsPin.replace("{name}", name) } : unknown;

    const full = norm(q);   // names such as "Juni Indore" end in the city name themselves
    const exact = A.localities.find(([n]) => norm(n) === full) || A.localities.find(([n]) => norm(n) === nq);
    if (exact) return fromPin(A, exact[1], exact[0]);
    const exactCity = cities.find((n) => norm(n) === full) || cities.find((n) => norm(n) === nq);
    if (exactCity) return askPin(exactCity);

    // The start of a name ("Khatiwala") counts only when every name it could mean has the same PIN.
    // Extra words after a name ("Vijay Nagar Bhopal") may be another place, so those ask for the PIN.
    if (nq.length >= 4) {
      const starts = A.localities.filter(([n]) => norm(n).startsWith(nq));
      const city = cities.find((n) => norm(n).startsWith(nq)) || (starts.length ? null : cities.find((n) => nq.startsWith(norm(n)) && nq.length - norm(n).length <= 2));
      if (starts.length && !city && starts.every(([, pin]) => pin === starts[0][1])) return fromPin(A, starts[0][1], starts[0][0]);
      if (city && !starts.length) return askPin(city);
    }
    return unknown;
  }

  function fromPin(A, pin, locality) {
    if (A.coveredPins.includes(pin)) return { status: "covered", pin, locality, message: A.messages.covered, free: !!A.freePickupInCoveredArea };
    return { status: "not-listed", pin, locality, message: A.messages.notListed, pending: (A.pendingPins || []).includes(pin) };
  }

  /** Maps a check result to the estimator's pickup state. */
  function pickupState(r) {
    if (!r) return "unknown";
    if (r.status === "covered") return r.free ? "free" : "confirm";
    if (r.status === "not-listed") return "outside";
    return "unknown";
  }

  const API = { checkArea, pickupState };
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  else root.CMI_AREA = API;
})(typeof window !== "undefined" ? window : this);
