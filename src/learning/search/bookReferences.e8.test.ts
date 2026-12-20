import { test } from "vitest";
import assert from "node:assert/strict";
import manifest from "../content/791381/manifest";
import { flattenPageRefs } from "../content/navigation";
import { prepareSources, searchGrouped, type SearchSource } from "./searchModel";
import type { SearchResult } from "../content/searchProvider";

// Retrieval anchors, not answers. PDF numbers are fixed independently of the reader ordinal.
const anchors: Array<[string, string, number]> = [
  ["أساسيات الشبكات", "791381-m01-l00-p01", 7],
  ["أنواع الشبكات", "791381-m01-l02-p01", 11],
  ["العشري والثنائي", "791381-m02-l01-p04", 15],
  ["السادس عشر", "791381-m02-l01-p06", 19],
  ["مبنى عنوان IPv4", "791381-m07-l01-p03", 27],
  ["العناوين الخاصة", "791381-m07-l02-p02", 31],
  ["فئات العناوين", "791381-m08-l01-p01", 35],
  ["قناع الشبكة", "791381-m08-l01-p05", 39],
  ["نفس الشبكة", "791381-m08-l03-p01", 43],
  ["أجهزة الشبكات", "791381-m09-l00-p01", 48],
  ["جهاز Switch", "791381-m09-l01-p04", 52],
  ["عنوان MAC", "791381-m11-l02-p01", 64],
  ["Unicast Multicast", "791381-m12-l01-p02", 68],
  ["وحدات التخزين", "791381-m12-l03-p01", 72],
  ["نموذج OSI", "791381-m13-l01-p01", 77],
  ["TCP/IP", "791381-m13-l02-p01", 81],
  ["نستخدم TCP", "791381-m13-l03-p02", 85],
  ["DNS HTTP", "791381-m14-l01-p02", 88],
  ["SMTP FTP", "791381-m14-l02-p01", 89],
  ["أمر ping", "791381-m15-l01-p01", 93],
  ["أمر arp", "791381-m15-l02-p03", 97],
  ["Broadcast Domain", "791381-m16-l02-p02", 101],
  ["APIPA", "791381-m16-l04-p02", 105],
  ["TLS HTTPS", "791381-m17-l02-p03", 114],
  ["TCP Handshake", "791381-m18-l02-p01", 118],
  ["منافذ السويتش", "791381-m03-l01-p01", 123],
  ["فكرة VLAN", "791381-m03-l02-p03", 127],
  ["ربط المنافذ VLAN", "791381-m03-l03-p02", 131],
  ["Native Untagged", "791381-m03-l04-p01", 135],
  ["ما هو VTP", "791381-m19-l01-p01", 140],
  ["VTP Server Client", "791381-m19-l02-p01", 142],
  ["أوامر Trunk", "791381-m04-l01-p04", 149],
  ["Dot1Q Trunk", "791381-m04-l02-p03", 153],
  ["SSID Wi-Fi", "791381-m20-l02-p01", 162],
  ["IPv6 الجيل الجديد", "791381-m21-l01-p01", 166],
  ["مراحل DHCP", "791381-m22-l01-p02", 170],
  ["مثال DHCP", "791381-m22-l01-p03", 171],
  ["شرح أوامر DHCP", "791381-m22-l02-p03", 174],
  ["DHCP Server", "791381-m22-l03-p01", 176],
  ["Port Security ثابت", "791381-m23-l02-p01", 182],
  ["الدخول Cisco", "791381-m24-l01-p02", 186],
  ["VLAN Trunk", "791381-m05-l01-p02", 194],
  ["الشبكة الواسعة WAN", "791381-m26-l01-p01", 207],
  ["Static Route", "791381-m27-l01-p02", 211],
  ["OSPF R1", "791381-m27-l02-p03", 216],
  ["EIGRP R1", "791381-m27-l03-p03", 220],
  ["show ip route", "791381-m27-l03-p05", 222],
  ["Standard ACL", "791381-m06-l01-p03", 224],
  ["Extended ACL", "791381-m06-l01-p01", 227],
  ["Wildcard Mask", "791381-m28-l03-p03", 243],
];

const source: SearchSource = { courseId: "791381", courseTitle: manifest.title, manifest, allowedModuleIds: "all" };
const refs = flattenPageRefs(manifest);
const first = refs[0];
const baseHit: SearchResult = {
  courseId: source.courseId, moduleId: first.module.id, lessonId: first.lesson.id,
  pageId: first.page.id, title: first.page.title, matchedField: "title"
};

function lookup(result: SearchResult, context = source) {
  return searchGrouped(prepareSources([context], () => ({ query: () => [result] })), first.page.title);
}

test("50 released searches reach the expected page, lesson and PDF source", () => {
  assert.equal(new Set(anchors.map(a => a[1])).size, 50);
  for (const [query, pageId, pdfPage] of anchors) {
    const ref = refs.find(r => r.page.id === pageId);
    assert.ok(ref, pageId);
    const prepared = prepareSources([{ ...source, allowedModuleIds: new Set([ref.module.id]) }]);
    const results = searchGrouped(prepared, query);
    const hits = results.flatMap(c => c.modules.flatMap(m => m.lessons.flatMap(l => l.hits)));
    assert.ok(hits.every(h => h.moduleId === ref.module.id));
    const hit = hits.find(h => h.pageId === pageId);
    assert.ok(hit, query);
    assert.equal(hit.lessonId, ref.lesson.id);
    assert.equal(hit.title, ref.page.title);
    assert.equal(hit.ordinal, ref.index + 1);
    assert.equal(ref.page.source?.sourceId, source.courseId);
    assert.equal(ref.page.source?.pdfPageStart, pdfPage);
  }
});

test("a result with a mismatched module cannot cite a page from another unit", () => {
  const other = refs.find(r => r.module.id !== first.module.id);
  assert.ok(other);
  assert.deepEqual(lookup({ ...baseHit, moduleId: other.module.id }, { ...source, allowedModuleIds: new Set([other.module.id]) }), []);
});

test("a stale lesson path is dropped even for the full book", () => {
  assert.deepEqual(lookup({ ...baseHit, lessonId: "old-lesson" }), []);
});

test("a source cannot relabel a different course manifest", () => {
  assert.deepEqual(lookup({ ...baseHit, courseId: "other" }, { ...source, courseId: "other" }), []);
});

test("the displayed title comes from the current page, not a stale index", () => {
  const groups = lookup({ ...baseHit, title: "عنوان سابق" });
  assert.equal(groups[0].modules[0].lessons[0].hits[0].title, first.page.title);
});

test("unreleased and unknown pages stay absent", () => {
  assert.deepEqual(lookup(baseHit, { ...source, allowedModuleIds: new Set<string>() }), []);
  assert.deepEqual(lookup({ ...baseHit, pageId: "missing" }), []);
});

test("a missing manifest cannot crash search, reach a provider, or suppress valid courses", () => {
  const absent = { ...source, manifest: undefined } as unknown as SearchSource;
  const invalid = { courseId: undefined, manifest: undefined } as unknown as SearchSource;
  const prepared = prepareSources([absent, invalid, source]);
  assert.equal(prepared.length, 1);
  assert.deepEqual(searchGrouped(prepared, "VLAN"), searchGrouped(prepareSources([source]), "VLAN"));
  assert.deepEqual(prepareSources([absent], () => assert.fail("provider built for absent manifest")), []);
});
