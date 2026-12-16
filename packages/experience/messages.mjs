// Copyright the ContribSutra AI contributors.
// SPDX-License-Identifier: Apache-2.0

export const LOCALES = ['en', 'hi', 'es', 'pt', 'zh', 'ar'];

const TABLE = {
  en: {ready: 'Ready for a human review', gaps: 'Gaps found', failed: 'Assurance failed', next: 'Next step', partial: 'Partial result'},
  hi: {ready: 'मानव समीक्षा के लिए तैयार', gaps: 'कमियाँ मिलीं', failed: 'आश्वासन विफल', next: 'अगला कदम', partial: 'अधूरा परिणाम'},
  es: {ready: 'Listo para revisión humana', gaps: 'Hay huecos', failed: 'La comprobación falló', next: 'Siguiente paso', partial: 'Resultado parcial'},
  pt: {ready: 'Pronto para revisão humana', gaps: 'Lacunas encontradas', failed: 'A verificação falhou', next: 'Próximo passo', partial: 'Resultado parcial'},
  zh: {ready: '可以交给人审阅', gaps: '发现缺口', failed: '核验未通过', next: '下一步', partial: '部分结果'},
  ar: {ready: 'جاهز لمراجعة بشرية', gaps: 'توجد فجوات', failed: 'فشل التحقق', next: 'الخطوة التالية', partial: 'نتيجة جزئية'}
};

export function phrase(locale, key) {
  const pack = Object.prototype.hasOwnProperty.call(TABLE, locale) ? TABLE[locale] : TABLE.en;
  return Object.prototype.hasOwnProperty.call(pack, key) ? pack[key] : TABLE.en[key];
}

export function direction(locale) {
  return locale === 'ar' ? 'rtl' : 'ltr';
}

export function reportShell({locale = 'en', body}) {
  const lang = Object.prototype.hasOwnProperty.call(TABLE, locale) ? locale : 'en';
  return `<article lang="${lang}" dir="${direction(lang)}"><p>${phrase(lang, 'gaps')}</p>${body}</article>\n`;
}
