// BGR39 — «بجروتي+»: SMALL-COUNT SUPPRESSION for the layer's principal (docs/enterprise-bagrut-bgr-plan.md §53; the open point of §49.4).
//
// The principal reads counts only (lib/bagrut/report.js summaryOf). A count about a handful of students still tells who they are: in a
// class of one, «1 at risk» IS that student. So, in what the principal reads:
//   - a class with 1 to MIN_GROUP−1 students shows its size, not how many stand in each status;
//   - COMPLEMENTARY suppression: the layer's totals minus the classes still shown must not give the hidden ones back. Classes are hidden
//     from the smallest up until the hidden set is empty, or holds two classes or more AND MIN_GROUP students or more together;
//   - the layer's totals by status are shown only for MIN_GROUP students or more;
//   - a subject taken by fewer than MIN_GROUP students shows how many take it, not their standing (where a requirement or an exam sums subjects, BGR53 below);
//   - BGR53: a reason that holds back fewer than MIN_GROUP students is not listed at all (its very name says something about them): only
//     that there are more. Nor is a requirement whose small subjects, together, 1 to MIN_GROUP−1 students take: less the standings
//     shown of its other subjects, its count would tell theirs. A small layer has neither reasons nor «there are more»;
//   - BGR53: an exam counts the students of subjects taken by MIN_GROUP or more only (lib/bagrut/report.js summaryOf), is not listed without
//     one, and how many lack it is null («fewer than 5») below the threshold;
//   - a student in two classes is on two rows: the threshold of the totals and of a subject is of distinct students (`people`, never sent);
//   - the trend: each day's totals the same way, and no per-class rows at all (the screen never showed them).
// The threshold is a constant of the code (the owner's decision to change). Everyone else's reading is unchanged.

const MIN_GROUP = 5;
/** 1 to k−1 students: an EMPTY group says nothing about anyone and is shown as it is. */
const small = (n, k) => n > 0 && n < k;

/** The indexes of the groups whose breakdown is hidden (each group has `students`). */
function hiddenGroups(groups, k = MIN_GROUP) {
  const order = groups.map((g, i) => ({ i, n: Number(g.students) || 0 })).sort((a, b) => a.n - b.n || a.i - b.i);
  const hidden = new Set(order.filter(x => small(x.n, k)).map(x => x.i));
  if (hidden.size === 0) return hidden;
  const total = () => [...hidden].reduce((sum, i) => sum + (Number(groups[i].students) || 0), 0);
  for (const x of order) {
    if (hidden.size >= 2 && total() >= k) break;
    if (x.n > 0) hidden.add(x.i);   // an empty group hides nothing and masks nothing
  }
  return hidden;
}

/** The principal's summary with every small group's breakdown removed (`byStatus` / `byStanding` null, `suppressed: true`). */
function suppressSummary(summary, k = MIN_GROUP) {
  if (!summary) return summary;
  const hidden = hiddenGroups(summary.classes, k);
  const totalsHidden = small(summary.totals.people ?? summary.totals.students, k);
  const named = h => !totalsHidden && h.students >= k && !small(h.apart || 0, k);
  return {
    ...summary,
    minGroup: k,
    totals: { students: summary.totals.students, byStatus: totalsHidden ? null : summary.totals.byStatus, ...(totalsHidden ? { suppressed: true } : {}) },
    classes: summary.classes.map((c, i) => (hidden.has(i) ? { classId: c.classId, name: c.name, students: c.students, byStatus: null, suppressed: true } : c)),
    subjects: summary.subjects.map(({ people, ...x }) => (small(people ?? x.taking, k) ? { ...x, byStanding: null, suppressed: true } : x)),
    ...(summary.holds ? { holds: summary.holds.filter(named).map(({ apart: _apart, ...h }) => h), moreHolds: !totalsHidden && !summary.holds.every(named) } : {}),
    ...(summary.exams ? { exams: summary.exams.filter(e => !totalsHidden && e.students > 0).map(e => ({ ...e, students: e.students >= k ? e.students : null })) } : {})
  };
}

/** The principal's trend: each day's totals, hidden below the threshold; never a per-class row. */
function suppressTrendDays(days, k = MIN_GROUP) {
  return days.map(d => {
    const hide = small(Number(d.totals && d.totals.students) || 0, k);
    return { day: d.day, takenAt: d.takenAt, totals: { students: d.totals.students, byStatus: hide ? null : d.totals.byStatus, ...(hide ? { suppressed: true } : {}) }, classes: [] };
  });
}

module.exports = { MIN_GROUP, small, hiddenGroups, suppressSummary, suppressTrendDays };
