// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

export function packageSbom(pkg) {
  if (!pkg || typeof pkg.name !== 'string' || typeof pkg.version !== 'string') throw new Error('Package name and version are required');
  const deps = pkg.dependencies && typeof pkg.dependencies === 'object' ? Object.keys(pkg.dependencies).sort() : [];
  return {
    bomFormat: 'CycloneDX',
    specVersion: '1.6',
    version: 1,
    metadata: {
      component: {
        type: 'library',
        name: pkg.name,
        version: pkg.version,
        licenses: typeof pkg.license === 'string' ? [{license: {id: pkg.license}}] : []
      }
    },
    components: deps.map(name => ({type: 'library', name, version: String(pkg.dependencies[name])}))
  };
}
