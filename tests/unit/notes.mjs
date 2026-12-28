import { newFacts } from '../../chatbot/reply.js';
let failed = 0;
const all = 'Heißt Karla, wohnt in Hamburg, allergisch gegen Nüsse';
for (const [message, noted, expected] of [
  ['wie heiße ich', ['Heißt Karla'], []],
  ['wie heiße ich', [all], []],
  ['kennst du meinen Namen', ['Karla, wohnt in Hamburg'], []],
  ['weißt du noch was ich nicht vertrage', ['Allergisch gegen Nüsse'], []],
  ['wo wohne ich', ['Wohnort Hamburg'], []],
  ['Ich suche ein Rezept.', [all], []],
  ['Ich spiele seit Jahren Gitarre.', ['Spielt Gitarre'], ['Spielt Gitarre']],
  ['Ich habe einen Hund, er heißt Bello.', ['Hat einen Hund namens Bello'], ['Hat einen Hund namens Bello']],
  ['Ich arbeite als Krankenschwester.', ['Arbeitet als Krankenschwester'], ['Arbeitet als Krankenschwester']],
  ['Ich liebe Bücher über Rom.', ['Liebt Bücher über Rom'], ['Liebt Bücher über Rom']],
  ['Ich heiße Tom.', ['Heißt Tom'], ['Heißt Tom']],
  ['Ich wohne in Ulm', [], ['Wohnt in Ulm']],
  ['Ich bin 41 Jahre alt.', ['Ist 41 Jahre alt'], ['Ist 41 Jahre alt']],
  ['Ich habe zwei Kinder.', ['Hat zwei Kinder'], ['Hat zwei Kinder']],
]) {
  const got = newFacts(message, noted);
  if (JSON.stringify(got) !== JSON.stringify(expected)) { failed++; console.log('FAIL', message, noted, '→', got); }
}
console.log(failed ? `${failed} FAILED` : 'all passed');
