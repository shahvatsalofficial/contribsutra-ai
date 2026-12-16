// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

const DAY = 86400000;

export function snapshotAgeDays(retrievedAt, asOf) {
  const retrieved = Date.parse(retrievedAt);
  const clock = Date.parse(asOf);
  if (!Number.isFinite(retrieved) || !Number.isFinite(clock)) throw new Error('Snapshot clock is not a date');
  return Math.floor((clock - retrieved) / DAY);
}

function pushAge(project, clock) {
  const pushed = Date.parse(project.pushedAt || '');
  if (!Number.isFinite(pushed)) return {score: 0, reasons: [], warnings: ['Last push time is not in the snapshot']};
  const days = Math.floor((clock - pushed) / DAY);
  if (days <= 180) return {score: 40, reasons: ['Pushed within 180 days of the clock'], warnings: []};
  if (days <= 365) return {score: 20, reasons: ['Pushed within 365 days of the clock'], warnings: []};
  return {score: 0, reasons: [], warnings: ['Last push is older than 365 days']};
}

export function rankProjects(snapshot, asOf) {
  const ageDays = snapshotAgeDays(snapshot.retrievedAt, asOf);
  const clock = Date.parse(asOf);
  const ranked = snapshot.projects.map(project => {
    if (project.archived === true) {
      return {name: project.name, url: project.url, score: 0, eligible: false, reasons: [], warnings: ['Repository is archived'], stars: project.stars, sources: project.sources};
    }
    const age = pushAge(project, clock);
    const reasons = [...age.reasons];
    const warnings = [...age.warnings];
    let score = age.score;
    if (project.license) { score += 20; reasons.push(`License ${project.license}`); }
    else warnings.push('No SPDX license in the snapshot');
    if (Number.isInteger(project.openIssues) && project.openIssues >= 1 && project.openIssues <= 100) {
      score += 15;
      reasons.push('Open issue count is between 1 and 100');
    } else if (project.openIssues === 0) warnings.push('Open issue count is 0 in the snapshot');
    else if (typeof project.openIssues === 'number' && project.openIssues > 100) warnings.push('Open issue count is above 100');
    else warnings.push('Open issue count is not in the snapshot');
    return {name: project.name, url: project.url, score, eligible: true, reasons, warnings, stars: project.stars, sources: project.sources};
  });
  ranked.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
  return {retrievedAt: snapshot.retrievedAt, ageDays, asOf, limit: snapshot.limit, ranked};
}

export function renderProjects(result) {
  const lines = [
    `Snapshot retrieved ${result.retrievedAt} (${result.ageDays} days old at ${result.asOf}). Offline copy. Not a live directory.`,
    result.limit,
    ''
  ];
  result.ranked.forEach((row, index) => {
    lines.push(`${index + 1}. ${row.name}  score ${row.score}  eligible ${row.eligible ? 'yes' : 'no'}  ${row.url}`);
    if (row.reasons.length) lines.push(`   ${row.reasons.join(' ')}`);
    if (row.warnings.length) lines.push(`   Warning: ${row.warnings.join(' ')}`);
  });
  return lines.join('\n') + '\n';
}
