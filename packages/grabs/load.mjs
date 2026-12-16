// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

const NAME = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

function bad(message) { throw new Error(message); }

function project(item) {
  if (!item || typeof item !== 'object') bad('Project must be an object');
  if (!NAME.test(item.name || '')) bad('Project name must be owner/repo');
  if (item.url !== `https://github.com/${item.name}`) bad('Project URL must match the name');
  if (typeof item.archived !== 'boolean') bad('Project archived must be boolean');
  if (item.pushedAt !== null && !/^\d{4}-\d{2}-\d{2}T/.test(item.pushedAt || '')) bad('Project pushedAt must be a date or null');
  if (item.license !== null && typeof item.license !== 'string') bad('Project license must be a string or null');
  if (item.openIssues !== null && !Number.isInteger(item.openIssues)) bad('Project openIssues must be an integer or null');
  if (item.stars !== null && !Number.isInteger(item.stars)) bad('Project stars must be an integer or null');
  if (!Array.isArray(item.sources) || item.sources.length < 1) bad('Project sources must be a list');
  if (!Array.isArray(item.labels)) bad('Project labels must be a list');
  return item;
}

export function loadSnapshot(text) {
  const snapshot = JSON.parse(text);
  if (snapshot?.kind !== 'contribsutra.project-snapshot') bad('Snapshot kind is wrong');
  if (!/^\d{4}-\d{2}-\d{2}T/.test(snapshot.retrievedAt || '')) bad('Snapshot retrievedAt is not a date');
  if (typeof snapshot.limit !== 'string' || snapshot.limit.length < 20) bad('Snapshot limit must explain the cap');
  if (!Array.isArray(snapshot.sources) || snapshot.sources.length < 1) bad('Snapshot sources must be a list');
  if (!Array.isArray(snapshot.projects) || snapshot.projects.length < 1 || snapshot.projects.length > 8) bad('Snapshot must hold 1 to 8 projects');
  snapshot.projects = snapshot.projects.map(project);
  return snapshot;
}
