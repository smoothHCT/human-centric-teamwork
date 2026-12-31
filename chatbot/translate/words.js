// Fixed words: the user's own and four packs. Google's translator takes no word
// list, so a word it did not choose by itself is held by a stand-in while the
// sentence is translated once more. If anything about that second try looks
// off, the plain translation stays and the word is reported as not kept.
import { numbers } from './checks.js';

const list = (lines) => lines.trim().split('\n').map((line) => {
  const [de, en, es] = line.split('|').map((part) => part.trim());
  return { de, en, es };
});

export const PACKS = [
  { id: 'amt', name: 'Amt und Behörden', icon: 'bank', words: list(`
    Einwohnermeldeamt | residents' registration office | oficina de empadronamiento
    Bürgeramt | citizens' services office | oficina de atención al ciudadano
    Ausländerbehörde | immigration office | oficina de extranjería
    Finanzamt | tax office | oficina de Hacienda
    Standesamt | civil registry office | registro civil
    Sozialamt | social welfare office | oficina de servicios sociales
    Jugendamt | youth welfare office | oficina de protección de menores
    Jobcenter | job centre | centro de empleo
    Agentur für Arbeit | Federal Employment Agency | Agencia Federal de Empleo
    Zulassungsstelle | vehicle registration office | oficina de matriculación de vehículos
    Aufenthaltserlaubnis | residence permit | permiso de residencia
    Niederlassungserlaubnis | permanent settlement permit | permiso de residencia permanente
    Arbeitserlaubnis | work permit | permiso de trabajo
    Einbürgerung | naturalisation | naturalización
    Meldebescheinigung | proof of registered address | certificado de empadronamiento
    Wohnungsgeberbestätigung | landlord's confirmation of residence | confirmación de residencia del arrendador
    Personalausweis | identity card | documento de identidad
    Reisepass | passport | pasaporte
    Führerschein | driving licence | permiso de conducir
    Führungszeugnis | certificate of good conduct | certificado de antecedentes penales
    Geburtsurkunde | birth certificate | partida de nacimiento
    Heiratsurkunde | marriage certificate | acta de matrimonio
    Steueridentifikationsnummer | tax identification number | número de identificación fiscal
    Steuererklärung | tax return | declaración de la renta
    Steuerbescheid | tax assessment notice | liquidación de impuestos
    Antragsformular | application form | formulario de solicitud
    Aktenzeichen | case reference number | número de expediente
    Sachbearbeiter | caseworker | gestor del expediente
    Ablehnungsbescheid | notice of rejection | resolución denegatoria
    Bewilligungsbescheid | notice of approval | resolución de concesión
    Widerspruchsfrist | deadline for objections | plazo de recurso
    Vollmacht | power of attorney | poder de representación
    Verwaltungsgebühr | administrative fee | tasa administrativa
    Rundfunkbeitrag | broadcasting fee | canon de radiodifusión
    Kindergeld | child benefit | prestación por hijo
    Elterngeld | parental allowance | prestación parental
    Wohngeld | housing benefit | ayuda a la vivienda
    Bürgergeld | citizen's benefit | ingreso ciudadano
    Unterhaltsvorschuss | advance child maintenance | anticipo de la pensión alimenticia
    Rentenversicherung | pension insurance | seguro de pensiones
  `) },
  { id: 'arzt', name: 'Arzt und Gesundheit', icon: 'med', words: list(`
    Hausarzt | family doctor | médico de cabecera
    Kinderarzt | paediatrician | pediatra
    Zahnarzt | dentist | dentista
    Frauenarzt | gynaecologist | ginecólogo
    Hautarzt | dermatologist | dermatólogo
    Facharzt | medical specialist | médico especialista
    Hebamme | midwife | matrona
    Notaufnahme | emergency department | servicio de urgencias
    Bereitschaftsdienst | on-call medical service | servicio médico de guardia
    Krankenwagen | ambulance | ambulancia
    Wartezimmer | waiting room | sala de espera
    Sprechstunde | consultation hours | horario de consulta
    Krankenkasse | health insurance fund | seguro médico
    Versichertenkarte | health insurance card | tarjeta sanitaria
    Zuzahlung | co-payment | copago
    Überweisungsschein | referral slip | volante médico
    Krankschreibung | sick note | baja médica
    Attest | medical certificate | certificado médico
    Befund | medical findings | resultado médico
    Kassenrezept | statutory insurance prescription | receta del seguro médico
    Apotheke | pharmacy | farmacia
    Beipackzettel | package leaflet | prospecto del medicamento
    Nebenwirkung | side effect | efecto secundario
    Schmerzmittel | painkiller | analgésico
    Blutdruck | blood pressure | presión arterial
    Bluthochdruck | high blood pressure | hipertensión
    Blutzucker | blood sugar | azúcar en sangre
    Blutabnahme | blood sample | extracción de sangre
    Entzündung | inflammation | inflamación
    Unverträglichkeit | intolerance | intolerancia
    Impfung | vaccination | vacunación
    Impfpass | vaccination record | cartilla de vacunación
    Vorsorgeuntersuchung | preventive check-up | revisión preventiva
    Röntgenaufnahme | X-ray image | radiografía
    Ultraschall | ultrasound scan | ecografía
    Narkose | anaesthetic | anestesia
    Schwangerschaft | pregnancy | embarazo
    Krankengymnastik | physiotherapy | fisioterapia
    Pflegegrad | level of care need | grado de dependencia
    Magen-Darm-Infekt | stomach bug | gastroenteritis
  `) },
  { id: 'schule', name: 'Schule und Bildung', icon: 'cap', words: list(`
    Kinderkrippe | crèche | guardería
    Kindergarten | kindergarten | jardín de infancia
    Grundschule | primary school | escuela primaria
    Gesamtschule | comprehensive school | escuela secundaria integrada
    Realschule | intermediate secondary school | escuela secundaria intermedia
    Gymnasium | grammar school | instituto de bachillerato
    Berufsschule | vocational school | escuela de formación profesional
    Volkshochschule | adult education centre | centro de educación para adultos
    Schulhort | after-school care centre | centro de actividades extraescolares
    Einschulung | school enrolment | ingreso en la escuela
    Schulpflicht | compulsory schooling | escolarización obligatoria
    Klassenlehrer | class teacher | tutor del curso
    Schulleitung | school management | dirección del colegio
    Elternabend | parents' evening | reunión de padres
    Elternsprechtag | parent-teacher consultation day | día de tutorías
    Stundenplan | school timetable | horario de clases
    Unterrichtsausfall | cancelled lessons | suspensión de clases
    Klassenarbeit | class test | examen de clase
    Hausaufgaben | homework | deberes
    Schulzeugnis | school report | boletín de notas
    Abschlusszeugnis | school leaving certificate | certificado de estudios
    Förderunterricht | remedial lessons | clases de refuerzo
    Nachhilfe | private tutoring | clases particulares
    Sportunterricht | PE lessons | clases de educación física
    Schwimmunterricht | swimming lessons | clases de natación
    Klassenfahrt | class trip | viaje de estudios
    Wandertag | school outing | excursión escolar
    Schulferien | school holidays | vacaciones escolares
    Schulranzen | school bag | mochila escolar
    Entschuldigungsschreiben | note of absence | justificante de ausencia
    Einverständniserklärung | consent form | autorización firmada
    Anmeldeformular | registration form | formulario de inscripción
    Sprachkurs | language course | curso de idiomas
    Integrationskurs | integration course | curso de integración
    Ausbildungsplatz | apprenticeship place | plaza de aprendizaje
    Ausbildungsvertrag | apprenticeship contract | contrato de formación
    Studiengang | degree programme | carrera universitaria
    Immatrikulation | university enrolment | matrícula universitaria
    Stipendium | scholarship | beca de estudios
    Schulmensa | school canteen | comedor escolar
  `) },
  { id: 'buero', name: 'Büro und Gebäude', icon: 'house', words: list(`
    Hausmeister | caretaker | conserje
    Hausverwaltung | property management company | administración de fincas
    Vermieter | landlord | arrendador
    Mieter | tenant | inquilino
    Mietvertrag | tenancy agreement | contrato de alquiler
    Kaution | security deposit | fianza
    Nebenkostenabrechnung | service charge statement | liquidación de gastos
    Hausordnung | house rules | normas de la comunidad
    Treppenhaus | stairwell | caja de la escalera
    Aufzug | elevator | ascensor
    Erdgeschoss | ground floor | planta baja
    Tiefgarage | underground car park | aparcamiento subterráneo
    Stellplatz | parking space | plaza de aparcamiento
    Haupteingang | main entrance | entrada principal
    Notausgang | emergency exit | salida de emergencia
    Brandschutztür | fire door | puerta cortafuegos
    Feuerlöscher | fire extinguisher | extintor
    Rauchmelder | smoke detector | detector de humo
    Sammelstelle | assembly point | punto de encuentro
    Generalschlüssel | master key | llave maestra
    Schlüsselkarte | key card | tarjeta de acceso
    Briefkasten | letterbox | buzón
    Mülltonne | wheelie bin | cubo de basura
    Sperrmüll | bulky waste | residuos voluminosos
    Stromzähler | electricity meter | contador de la luz
    Wasserschaden | water damage | daños por agua
    Schimmelbefall | mould infestation | presencia de moho
    Reparaturauftrag | repair order | orden de reparación
    Handwerker | tradesperson | técnico de reparaciones
    Besprechungsraum | meeting room | sala de reuniones
    Empfangsbereich | reception area | zona de recepción
    Teeküche | office kitchenette | cocina de la oficina
    Arbeitsvertrag | employment contract | contrato de trabajo
    Gehaltsabrechnung | payslip | nómina
    Überstunden | overtime | horas extra
    Probezeit | probationary period | período de prueba
    Kündigungsfrist | notice period | plazo de preaviso
    Urlaubsantrag | leave request | solicitud de vacaciones
    Krankmeldung | notification of sick leave | aviso de baja por enfermedad
    Dienstplan | duty roster | cuadrante de turnos
  `) },
];

const KEY = 'translate.words';
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u;
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Where `term` stands as a word of its own. Chinese and the like have no gaps.
const whole = (term, ending = '') => (CJK.test(term)
  ? new RegExp(escape(term), 'giu')
  : new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${escape(term)}${ending}(?![\\p{L}\\p{M}\\p{N}])`, 'giu'));
const count = (text, pattern) => (text.match(pattern) ?? []).length;
// In a translation a plural or case ending still counts as the word.
const arrived = (text, target) => count(text, whole(target, '(?:s|es|n|en)?'));

/** The terms of `rules` in `text`, own words first, then the longest. */
function find(text, rules) {
  const taken = [];
  const sorted = [...rules].sort((a, b) => (b.own - a.own) || (b.term.length - a.term.length));
  // Most terms are not there at all: seen at a glance, no pattern is built.
  const plain = (words) => words.toUpperCase().replaceAll('ẞ', 'SS');
  const all = plain(text);
  for (const rule of sorted) {
    if (!all.includes(plain(rule.term))) continue;
    for (const match of text.matchAll(whole(rule.term))) {
      const [start, end] = [match.index, match.index + match[0].length];
      if (taken.some((hit) => start < hit.end && end > hit.start)) continue;
      taken.push({ start, end, term: match[0], target: rule.target });
    }
  }
  return taken.sort((a, b) => a.start - b.start);
}

// XQA, XQB … — no language has these, and they are not numbers.
const standIn = (i) => `XQ${String.fromCharCode(65 + i)}`;
const STAND_IN = (name) => new RegExp(`(?<![A-Za-z])${name}(?![A-Za-z])`, 'gi');

function protect(text, hits) {
  const names = new Map(); // target → stand-in
  let out = '';
  let at = 0;
  const uses = [];
  for (const hit of hits) {
    if (!names.has(hit.target)) names.set(hit.target, { name: standIn(names.size), target: hit.target, times: 0 });
    const use = names.get(hit.target);
    use.times += 1;
    out += text.slice(at, hit.start) + use.name;
    at = hit.end;
  }
  uses.push(...names.values());
  return { text: out + text.slice(at), uses };
}

const NEGATION = /(?<!\p{L})(no|not|never|nicht|nie|kein\p{L}*|nunca|ningún|ninguna|sin|without|ohne|pas|jamais|non)(?!\p{L})|n't(?!\p{L})/giu;
const asks = (text) => /[?؟？]\s*["'»)]*$/.test(text.trim());

/** The second try with its words put in, or null if it cannot be trusted. */
function restore(source, plain, second, uses) {
  if (typeof second !== 'string' || !second.trim()) return null;
  if (uses.some((use) => count(second, STAND_IN(use.name)) !== use.times)) return null;
  let out = second;
  for (const use of uses) {
    out = out.replace(STAND_IN(use.name), (found, at, all) => {
      const first = /^[\s¿¡"'«»„“(\-–]*$/.test(all.slice(0, at));
      return first ? use.target.charAt(0).toLocaleUpperCase() + use.target.slice(1) : use.target;
    });
  }
  if (/(?<![A-Za-z])XQ[A-Z]?(?![A-Za-z])/i.test(out) && !/XQ/i.test(source)) return null;
  // It must still be the same sentence: the figures, the question, the "not".
  const before = numbers(source, plain);
  const after = numbers(source, out);
  if (!after.ok && JSON.stringify(after) !== JSON.stringify(before)) return null;
  if (asks(plain) !== asks(out)) return null;
  if (count(plain, NEGATION) !== count(out, NEGATION)) return null;
  const ratio = out.length / Math.max(1, plain.length);
  if (plain.length > 24 && (ratio < 0.6 || ratio > 1.7)) return null;
  return out;
}

export function createWords(storage) {
  const read = () => {
    try {
      const data = JSON.parse(storage.getItem(KEY));
      return { own: Array.isArray(data?.own) ? data.own : [], off: Array.isArray(data?.off) ? data.off : [] };
    } catch { return { own: [], off: [] }; }
  };
  let data = read();
  const save = () => { try { storage.setItem(KEY, JSON.stringify(data)); } catch { /* full */ } };
  // The two languages in use when a word is added: it belongs to that pair.
  const pair = () => {
    try {
      const prefs = JSON.parse(storage.getItem('translate.prefs'));
      return [prefs?.me ?? 'de', prefs?.other ?? 'es'];
    } catch { return ['de', 'es']; }
  };
  const isName = (entry) => entry.word.toLowerCase() === entry.translation.toLowerCase();

  function rules(from, to) {
    const out = [];
    for (const entry of data.own) {
      const [a, b] = entry.langs ?? ['de', 'es'];
      if (isName(entry)) out.push({ term: entry.word, target: entry.translation, own: 1 });
      else if (from === a && to === b) out.push({ term: entry.word, target: entry.translation, own: 1 });
      else if (from === b && to === a) out.push({ term: entry.translation, target: entry.word, own: 1 });
    }
    for (const pack of PACKS) {
      if (data.off.includes(pack.id)) continue;
      for (const word of pack.words) {
        if (word[from] && word[to]) out.push({ term: word[from], target: word[to], own: 0 });
      }
    }
    return out;
  }

  return {
    packs: () => PACKS.map(({ id, name, icon, words }) => ({ id, name, icon, on: !data.off.includes(id), count: words.length })),
    setPack(id, on) {
      data.off = data.off.filter((other) => other !== id);
      if (!on) data.off.push(id);
      save();
    },
    own: () => data.own.map((entry) => ({ ...entry })),
    /** `langs` is [language of word, language of translation]. */
    add(word, translation, langs = pair()) {
      const entry = { word: String(word ?? '').trim(), translation: String(translation ?? '').trim(), langs };
      if (!entry.word) return false;
      entry.translation ||= entry.word; // a name stays as it is
      const at = data.own.findIndex((old) => old.word.toLowerCase() === entry.word.toLowerCase() && String(old.langs) === String(langs));
      if (at >= 0) data.own[at] = entry;
      else data.own.push(entry);
      save();
      return true;
    },
    remove(index) {
      if (index < 0 || index >= data.own.length) return;
      data.own.splice(index, 1);
      save();
    },
    /** How many packs are switched on. */
    activeCount: () => PACKS.filter((pack) => !data.off.includes(pack.id)).length,

    /**
     * `translate(texts, from, to)` is bridge.translate.
     * → {from, texts, used: per text [{term, target, kept}]}
     */
    async translate(texts, from, to, translate) {
      const plain = await translate(texts, from, to);
      const source = plain.from || from;
      const wanted = source && source !== to ? rules(source, to) : [];
      const hits = texts.map((text) => (wanted.length ? find(text, wanted) : []));
      const out = [...plain.texts];

      // Only what the translator did not choose by itself needs a second try.
      const retry = [];
      texts.forEach((text, i) => {
        const missing = hits[i].filter((hit) => arrived(plain.texts[i] ?? '', hit.target)
          < hits[i].filter((other) => other.target === hit.target).length);
        if (missing.length && missing.length <= 26 && !/XQ/i.test(text)) retry.push({ i, ...protect(text, missing) });
      });
      if (retry.length) {
        try {
          const second = await translate(retry.map((one) => one.text), source, to);
          retry.forEach((one, k) => {
            const better = restore(texts[one.i], plain.texts[one.i], second.texts[k], one.uses);
            if (better !== null) out[one.i] = better;
          });
        } catch (error) {
          if (error?.name === 'AbortError') throw error;
          // The plain translation stands.
        }
      }

      const used = hits.map((found, i) => {
        const seen = new Map();
        for (const { term, target } of found) {
          if (!seen.has(target)) seen.set(target, { term, target, kept: arrived(out[i] ?? '', target) > 0 });
        }
        return [...seen.values()];
      });
      return { from: plain.from, texts: out, used };
    },
  };
}
