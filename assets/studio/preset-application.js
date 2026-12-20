(function exposePresetApplication(root, factory) {
  const presetApplication = factory(root.InvitationCore);

  if (typeof module === "object" && module.exports) {
    module.exports = presetApplication;
  }

  root.PresetApplication = presetApplication;
})(typeof globalThis === "object" ? globalThis : this, function createPresetApplication(browserInvitationCore) {
  const InvitationCore = (() => {
    if (browserInvitationCore) return browserInvitationCore;
    if (typeof module === "object" && module.exports) {
      return require("../invitation/core.js");
    }
    return null;
  })();

  const clone = (value) => JSON.parse(JSON.stringify(value));
  const isPlainObject = (value) =>
    Boolean(value) && typeof value === "object" && !Array.isArray(value);

  const normalizeInvitation = (value) => {
    if (!InvitationCore || typeof InvitationCore.normalizeInvitation !== "function") {
      throw new Error("InvitationCore.normalizeInvitation is required");
    }
    return InvitationCore.normalizeInvitation(value);
  };

  const assertValidPreset = (preset) => {
    if (!isPlainObject(preset)
      || !String(preset.id || "").trim()
      || !String(preset.familyId || "").trim()
      || !isPlainObject(preset.defaults)) {
      throw new Error("invalid preset");
    }
  };

  const snapshot = (invitation) => normalizeInvitation(clone(invitation || {}));

  const isDirty = (current, baseline) =>
    JSON.stringify(snapshot(current)) !== JSON.stringify(snapshot(baseline));

  const prepare = ({ current, preset, naverMapClientId = "", googleMapsApiKey = "", preserveContent = false } = {}) => {
    assertValidPreset(preset);
    const previous = snapshot(current);
    const defaults = clone(preset.defaults);
    const next = snapshot({
      ...defaults,
      ...(preserveContent ? previous : {}),
      englishFont: defaults.englishFont,
      koreanFont: defaults.koreanFont,
      templateId: String(preset.id).trim(),
      layoutFamily: String(preset.familyId).trim(),
      naverMapClientId,
      googleMapsApiKey,
      // The map service is the author's choice, not part of a template's look.
      mapProvider: previous.mapProvider
    });

    return { previous, next };
  };

  /* Sample dates are fixed strings in invitation-data.json, so they drift into
     the past. A design picked today should not arrive dated last autumn — an
     author who misses the field would publish a party that already happened.
     The sample keeps its weekday and hour and moves forward by whole weeks
     until it is at least `leadDays` away. Wall-clock arithmetic in UTC, so the
     machine's own zone never shifts the hour. */
  const SAMPLE_LEAD_DAYS = 28;
  const DAY_MS = 86400000;
  const upcomingSampleDateTime = (dateTime, now = new Date(), leadDays = SAMPLE_LEAD_DAYS) => {
    const match = String(dateTime || "").match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(:\d{2})?$/);
    if (!match) return dateTime;
    const [, year, month, day, hour, minute, seconds = ""] = match;
    let at = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute));
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    const earliest = today + leadDays * DAY_MS;
    if (at >= earliest) return dateTime;
    at += Math.ceil((earliest - at) / (7 * DAY_MS)) * 7 * DAY_MS;
    const iso = new Date(at).toISOString();
    return `${iso.slice(0, 16)}${seconds}`;
  };

  /* Whether the picked date and time is already behind the author's own
     clock. Compared as wall clock against the device's local time: close
     enough for "did you forget to change the date?". */
  const isPastDateTime = (dateTime, now = new Date()) => {
    const match = String(dateTime || "").match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
    if (!match) return false;
    const [, year, month, day, hour, minute] = match.map(Number);
    return new Date(year, month - 1, day, hour, minute).getTime() < now.getTime();
  };

  return Object.freeze({
    isDirty,
    isPastDateTime,
    prepare,
    snapshot,
    upcomingSampleDateTime
  });
});
