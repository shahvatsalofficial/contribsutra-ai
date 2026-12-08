// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const schemaDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../schemas');
const cache = new Map();

function readSchema(name) {
  if (!cache.has(name)) cache.set(name, JSON.parse(readFileSync(path.join(schemaDir, name), 'utf8')));
  return cache.get(name);
}

export function schemaErrors(value, schema, at = '(report)') {
  const errors = [];
  walk(value, schema, at, errors);
  return errors;
}

function ownStringKeys(value) {
  return Reflect.ownKeys(value).filter(key => typeof key === 'string');
}

function checkPattern(value, schema, at, errors) {
  if (!Object.prototype.hasOwnProperty.call(schema, 'pattern')) return;
  const pattern = schema.pattern;
  if (typeof pattern !== 'string' || pattern.length === 0 || pattern.length > 200) {
    errors.push(`${at} schema pattern is not usable`);
    return;
  }
  let expression;
  try { expression = new RegExp(pattern); }
  catch { errors.push(`${at} schema pattern is not usable`); return; }
  if (!expression.test(value)) errors.push(`${at} has the wrong shape`);
}

function walk(value, schema, at, errors) {
  if (!schema || typeof schema !== 'object') return;
  if (Object.prototype.hasOwnProperty.call(schema, 'const') && value !== schema.const) errors.push(`${at} must be ${JSON.stringify(schema.const)}`);
  if (Array.isArray(schema.enum) && !schema.enum.includes(value)) errors.push(`${at} is not an allowed value`);
  if (schema.type === 'string') {
    if (typeof value !== 'string') errors.push(`${at} must be a string`);
    else checkPattern(value, schema, at, errors);
  } else if (schema.type === 'integer') {
    if (!Number.isInteger(value)) errors.push(`${at} must be an integer`);
    else if (Number.isFinite(schema.minimum) && value < schema.minimum) errors.push(`${at} is below the minimum`);
  } else if (schema.type === 'boolean') {
    if (typeof value !== 'boolean') errors.push(`${at} must be a boolean`);
  } else if (schema.type === 'array') {
    if (!Array.isArray(value)) errors.push(`${at} must be an array`);
    else {
      if (Number.isFinite(schema.maxItems) && value.length > schema.maxItems) errors.push(`${at} has too many items`);
      if (schema.items) for (let i = 0; i < value.length; i++) walk(value[i], schema.items, `${at}/${i}`, errors);
    }
  } else if (schema.type === 'object' || schema.required || schema.properties) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) { errors.push(`${at} must be an object`); return; }
    for (const key of schema.required || []) if (!Object.prototype.hasOwnProperty.call(value, key)) errors.push(`${at} is missing ${key}`);
    const props = schema.properties || {};
    if (schema.additionalProperties === false) {
      for (const key of ownStringKeys(value)) if (!Object.prototype.hasOwnProperty.call(props, key)) errors.push(`${at} has extra field ${key}`);
    }
    for (const [key, sub] of Object.entries(props)) if (Object.prototype.hasOwnProperty.call(value, key) && sub && typeof sub === 'object') walk(value[key], sub, `${at}/${key}`, errors);
  }
}

export function schemaFailure(report) {
  if (!report || typeof report !== 'object' || Array.isArray(report)) return 'Report does not match its schema: report must be an object';
  if (typeof report.kind !== 'string' || !/^contribsutra\.[a-z0-9-]+$/.test(report.kind)) return 'Report does not match its schema: missing or unknown kind';
  let schema;
  try { schema = readSchema(`${report.kind.slice('contribsutra.'.length)}.schema.json`); }
  catch { return `Report does not match its schema: no schema for ${report.kind}`; }
  const errors = schemaErrors(report, schema);
  return errors.length ? `Report does not match its schema: ${errors.join('; ')}` : null;
}

export function assertSchema(report) {
  const failure = schemaFailure(report);
  if (failure) throw new Error(failure);
}

export function assertSnapshot(data) {
  const errors = schemaErrors(data, readSchema('issue-snapshot.schema.json'), '(snapshot)');
  if (errors.length) throw new Error(`Issue snapshot does not match its schema: ${errors.join('; ')}`);
}
