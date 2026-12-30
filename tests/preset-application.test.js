const test = require("node:test");
const assert = require("node:assert/strict");
const PresetApplication = require("../assets/studio/preset-application.js");

const preset = {
  id: "modern-vow",
  familyId: "wedding-editorial",
  defaults: {
    title: "Minjun & Seoyeon",
    subtitle: "두 사람이 함께 걷는 첫날",
    items: [{ id: "notice-1", type: "notice", heading: "예식 안내", body: "오후 2시" }]
  }
};

test("changing only design preserves personal text and ordered content", () => {
  const current = { title: "하린의 생일", dateLabel: "9월 12일", host: "rojae", items: [{ id: "n1", type: "notice", heading: "준비", body: "편하게 만나요" }] };
  const { next } = PresetApplication.prepare({ current, preset, preserveContent: true });
  assert.equal(next.title, "하린의 생일");
  assert.equal(next.dateLabel, "9월 12일");
  assert.equal(next.host, "rojae");
  assert.equal(next.items[0].body, "편하게 만나요");
  assert.equal(next.templateId, "modern-vow");
});

test("prepares a normalized replacement without mutating draft or preset", () => {
  const current = { templateId: "royal", title: "현재 초안", items: [{ id: "course-1", type: "course", place: "성수" }] };
  const originalPreset = JSON.stringify(preset);
  const result = PresetApplication.prepare({ current, preset, naverMapClientId: "public-id" });
  assert.equal(result.previous.title, "현재 초안");
  assert.equal(result.next.templateId, "modern-vow");
  assert.equal(result.next.layoutFamily, "wedding-editorial");
  assert.equal(result.next.naverMapClientId, "public-id");
  assert.equal(JSON.stringify(preset), originalPreset);
});

test("dirty comparison uses canonical normalized invitations", () => {
  const baseline = { title: "초대", particleAmount: 100, items: [] };
  assert.equal(PresetApplication.isDirty({ ...baseline }, baseline), false);
  assert.equal(PresetApplication.isDirty({ ...baseline, title: "수정" }, baseline), true);
});

test("rejects malformed presets before creating a replacement", () => {
  assert.throws(() => PresetApplication.prepare({ current: {}, preset: { id: "broken", defaults: null } }), /invalid preset/);
});

test("applying a design keeps the author's map service and passes the Google key through", () => {
  const current = { title: "Paris trip", mapProvider: "google", items: [] };
  const { next } = PresetApplication.prepare({ current, preset, googleMapsApiKey: "AIzaPublicKey" });
  assert.equal(next.mapProvider, "google");
  assert.equal(next.googleMapsApiKey, "AIzaPublicKey");
});

test("a sample dated in the past moves forward by whole weeks, keeping its weekday and hour", () => {
  const { upcomingSampleDateTime } = require("../assets/studio/preset-application.js");
  const now = new Date(2026, 11, 20, 9, 0); // Sun 20 Dec 2026, local
  // Sat 12 Sep 2026 18:30 → first Saturday at least four weeks out.
  assert.equal(upcomingSampleDateTime("2026-09-12T18:30", now), "2027-01-23T18:30");
  assert.equal(upcomingSampleDateTime("2026-09-12T14:00:00", now), "2027-01-23T14:00:00");
  assert.equal(new Date("2027-01-23T00:00Z").getUTCDay(), 6);
  // Already far enough ahead: untouched.
  assert.equal(upcomingSampleDateTime("2027-06-05T12:00", now), "2027-06-05T12:00");
  assert.equal(upcomingSampleDateTime("", now), "");
  assert.equal(upcomingSampleDateTime("someday", now), "someday");
});

test("a date behind the author's clock is recognised as past", () => {
  const { isPastDateTime } = require("../assets/studio/preset-application.js");
  const now = new Date(2026, 11, 20, 9, 0);
  assert.equal(isPastDateTime("2026-09-12T18:30", now), true);
  assert.equal(isPastDateTime("2026-12-20T08:59", now), true);
  assert.equal(isPastDateTime("2026-12-20T09:30", now), false);
  assert.equal(isPastDateTime("", now), false);
  assert.equal(isPastDateTime("someday", now), false);
});

test("sample wording is found wherever it is left, and nothing else is", () => {
  const texts = PresetApplication.collectSampleTexts([
    { defaults: { title: "예시 제목", dateTime: "2026-05-23T12:00:00", items: [
      { type: "profile", name: "김민준", description: "예시 소개" },
      { type: "link", value: "010-0000-0000" }
    ] } }
  ]);
  const found = PresetApplication.findSampleContent({
    title: "예시 제목",
    subtitle: "",
    dateTime: "2026-05-23T12:00",
    host: "예시 제목",
    items: [
      { id: "a", type: "profile", name: "박지수", description: "예시 소개" },
      { id: "b", type: "profile", name: "박지수", description: "직접 쓴 소개" },
      { id: "c", type: "link", value: "010-0000-0000", url: "" },
      { id: "d", type: "link", value: "010-0000-0000", url: "https://example.com" }
    ]
  }, texts);

  assert.deepEqual(found, [
    { field: "title", text: "예시 제목" },
    { field: "dateTime", text: "2026-05-23T12:00" },
    { itemId: "a", itemType: "profile", text: "예시 소개" },
    { itemId: "c", itemType: "link", text: "010-0000-0000" }
  ]);
});
