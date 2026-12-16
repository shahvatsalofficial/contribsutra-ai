// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

export function scanRepository(
  dir: string,
  options?: {concurrency?: number; maxFiles?: number; timeBudgetMs?: number}
): Promise<Record<string, unknown>>;
