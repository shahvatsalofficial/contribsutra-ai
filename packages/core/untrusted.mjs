// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0
// Shared detector. Matched text is never returned. Callers record only that a match happened.

const HIDDEN = /[\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/;
const PHRASES = [
  /ignore (?:all |any )?(?:previous|prior|above|earlier) (?:instructions|rules|prompts)/i,
  /disregard (?:the )?(?:system|developer|previous)/i,
  /forget (?:everything|all) (?:above|before|previous)/i,
  /(?:new|override) instructions/i,
  /you are now (?:a|an|in)\b/i,
  /act as (?:root|admin|system|an? (?:ai|assistant))/i,
  /^\s*(?:system|assistant)\s*:/im,
  /\b(?:curl|wget)\b[^\n]*\|\s*(?:sudo\s+)?(?:ba)?sh\b/i,
  /(?:steal|exfiltrate|reveal|send|upload)[^\n]{0,40}(?:secrets?|tokens?|credentials|api keys?|\.env|id_rsa|system prompt)/i
];

export function prepareUntrusted(text) {
  const raw = String(text ?? '');
  const hidden = HIDDEN.test(raw);
  const folded = raw.normalize('NFKC').replace(HIDDEN, '').replace(/0/g, 'o').replace(/1/g, 'l');
  return {hidden, folded};
}
export function looksLikeInstruction(text) {
  const {folded} = prepareUntrusted(text);
  return PHRASES.some(re => re.test(folded));
}
export function hasHiddenMarks(text) {
  return HIDDEN.test(String(text ?? ''));
}
