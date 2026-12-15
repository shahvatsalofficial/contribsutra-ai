// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

export async function registryVersion(name = 'contribsutra-ai', doFetch = null) {
  if (!/^[a-z0-9-]{1,64}$/.test(name)) throw new Error('Package name is not allowed');
  const url = `https://registry.npmjs.org/${name}/latest`;
  const response = await (doFetch ? doFetch(url, {redirect: 'error'}) : fetch(url, {redirect: 'error'}));
  if (!response.ok) throw new Error(`Registry answered ${response.status}`);
  const body = await response.json();
  if (!body || !/^\d+\.\d+\.\d+$/.test(body.version || '')) throw new Error('Registry version was not semver');
  return body.version;
}

export async function registryRelease(name = 'contribsutra-ai', version, doFetch = null) {
  if (!/^[a-z0-9-]{1,64}$/.test(name)) throw new Error('Package name is not allowed');
  if (!/^\d+\.\d+\.\d+$/.test(version || '')) throw new Error('Version was not semver');
  const url = `https://registry.npmjs.org/${name}/${version}`;
  const response = await (doFetch ? doFetch(url, {redirect: 'error'}) : fetch(url, {redirect: 'error'}));
  if (response.status === 404) return {published: false, provenance: false, integrity: ''};
  if (!response.ok) throw new Error(`Registry answered ${response.status}`);
  const body = await response.json();
  const integrity = typeof body?.dist?.integrity === 'string' ? body.dist.integrity : '';
  const provenance = Boolean(body?.dist?.attestations?.provenance || body?.dist?.attestations?.url);
  return {published: true, provenance, integrity};
}
