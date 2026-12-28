// The languages Google's translator on the phone can do, and the choice of one.
import { h, icon, sheet } from './ui.js';

// code: [its own name, German name, BCP47 tag for speech and for reading aloud]
export const LANGUAGES = {
  af: ['Afrikaans', 'Afrikaans', 'af-ZA'], ar: ['العربية', 'Arabisch', 'ar-SA'], be: ['Беларуская', 'Belarussisch', 'be-BY'],
  bg: ['Български', 'Bulgarisch', 'bg-BG'], bn: ['বাংলা', 'Bengalisch', 'bn-BD'], ca: ['Català', 'Katalanisch', 'ca-ES'],
  cs: ['Čeština', 'Tschechisch', 'cs-CZ'], cy: ['Cymraeg', 'Walisisch', 'cy-GB'], da: ['Dansk', 'Dänisch', 'da-DK'],
  de: ['Deutsch', 'Deutsch', 'de-DE'], el: ['Ελληνικά', 'Griechisch', 'el-GR'], en: ['English', 'Englisch', 'en-GB'],
  eo: ['Esperanto', 'Esperanto', 'eo'], es: ['Español', 'Spanisch', 'es-ES'], et: ['Eesti', 'Estnisch', 'et-EE'],
  fa: ['فارسی', 'Persisch', 'fa-IR'], fi: ['Suomi', 'Finnisch', 'fi-FI'], fr: ['Français', 'Französisch', 'fr-FR'],
  ga: ['Gaeilge', 'Irisch', 'ga-IE'], gl: ['Galego', 'Galicisch', 'gl-ES'], gu: ['ગુજરાતી', 'Gujarati', 'gu-IN'],
  he: ['עברית', 'Hebräisch', 'he-IL'], hi: ['हिन्दी', 'Hindi', 'hi-IN'], hr: ['Hrvatski', 'Kroatisch', 'hr-HR'],
  ht: ['Kreyòl ayisyen', 'Haitianisch', 'ht-HT'], hu: ['Magyar', 'Ungarisch', 'hu-HU'], id: ['Indonesia', 'Indonesisch', 'id-ID'],
  is: ['Íslenska', 'Isländisch', 'is-IS'], it: ['Italiano', 'Italienisch', 'it-IT'], ja: ['日本語', 'Japanisch', 'ja-JP'],
  ka: ['ქართული', 'Georgisch', 'ka-GE'], kn: ['ಕನ್ನಡ', 'Kannada', 'kn-IN'], ko: ['한국어', 'Koreanisch', 'ko-KR'],
  lt: ['Lietuvių', 'Litauisch', 'lt-LT'], lv: ['Latviešu', 'Lettisch', 'lv-LV'], mk: ['Македонски', 'Mazedonisch', 'mk-MK'],
  mr: ['मराठी', 'Marathi', 'mr-IN'], ms: ['Melayu', 'Malaiisch', 'ms-MY'], mt: ['Malti', 'Maltesisch', 'mt-MT'],
  nl: ['Nederlands', 'Niederländisch', 'nl-NL'], no: ['Norsk', 'Norwegisch', 'nb-NO'], pl: ['Polski', 'Polnisch', 'pl-PL'],
  pt: ['Português', 'Portugiesisch', 'pt-PT'], ro: ['Română', 'Rumänisch', 'ro-RO'], ru: ['Русский', 'Russisch', 'ru-RU'],
  sk: ['Slovenčina', 'Slowakisch', 'sk-SK'], sl: ['Slovenščina', 'Slowenisch', 'sl-SI'], sq: ['Shqip', 'Albanisch', 'sq-AL'],
  sv: ['Svenska', 'Schwedisch', 'sv-SE'], sw: ['Kiswahili', 'Suaheli', 'sw-KE'], ta: ['தமிழ்', 'Tamil', 'ta-IN'],
  te: ['తెలుగు', 'Telugu', 'te-IN'], th: ['ไทย', 'Thai', 'th-TH'], tl: ['Tagalog', 'Tagalog', 'fil-PH'],
  tr: ['Türkçe', 'Türkisch', 'tr-TR'], uk: ['Українська', 'Ukrainisch', 'uk-UA'], ur: ['اردو', 'Urdu', 'ur-PK'],
  vi: ['Tiếng Việt', 'Vietnamesisch', 'vi-VN'], zh: ['中文', 'Chinesisch', 'zh-CN'],
};
export const own = (code) => LANGUAGES[code]?.[0] ?? code;
export const german = (code) => LANGUAGES[code]?.[1] ?? code;
export const speechTag = (code) => LANGUAGES[code]?.[2] ?? code;

const RECENT = 'translate.recent';
const recent = () => { try { return JSON.parse(localStorage.getItem(RECENT)) ?? []; } catch { return []; } };
const remember = (code) => {
  try { localStorage.setItem(RECENT, JSON.stringify([code, ...recent().filter((other) => other !== code)].slice(0, 4))); } catch { /* full */ }
};

/**
 * The sheet for choosing a language. Resolves with its code, with '' for
 * "erkennen" (only with `allowAuto`), or with null when it is closed.
 */
export function pickLanguage({ current = '', title = 'Sprache', allowAuto = false } = {}) {
  return new Promise((resolve) => {
    let chosen = null;
    const { body, close } = sheet({ label: title, onclose: () => resolve(chosen) });
    const pick = (code) => { chosen = code; if (code) remember(code); close(); };
    const list = h('div', { class: 'tr-card' });
    const option = (code) => h('button', { type: 'button', class: 'tr-row', onclick: () => pick(code) },
      h('span', {}, h('b', { dir: 'auto' }, own(code)), h('small', {}, german(code))),
      code === current && icon('check', 19));
    const fill = (query) => {
      const wanted = query.trim().toLocaleLowerCase('de');
      const codes = Object.keys(LANGUAGES)
        .filter((code) => !wanted || [own(code), german(code)].some((name) => name.toLocaleLowerCase('de').includes(wanted)))
        .sort((a, b) => german(a).localeCompare(german(b), 'de'));
      list.replaceChildren(...codes.map(option));
      if (!codes.length) list.append(h('p', { class: 'tr-note' }, 'Keine Sprache gefunden.'));
    };
    const search = h('input', { type: 'search', class: 'tr-field', placeholder: 'Sprache suchen', 'aria-label': 'Sprache suchen', oninput: () => fill(search.value) });
    const last = recent().filter((code) => LANGUAGES[code]);
    body.append(...[
      h('h4', {}, title), search,
      allowAuto && h('div', { class: 'tr-card' }, h('button', { type: 'button', class: 'tr-row', onclick: () => pick('') },
        h('span', {}, h('b', {}, 'Automatisch erkennen')), current === '' && icon('check', 19))),
      last.length > 0 && h('div', { class: 'tr-chips' }, last.map((code) => h('button', { type: 'button', class: code === current ? 'on' : '', onclick: () => pick(code) }, own(code)))),
      list,
    ].filter(Boolean));
    fill('');
  });
}
