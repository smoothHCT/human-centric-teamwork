import { gestureFor } from '../../chatbot/hands.js';
let failed = 0;
for (const [sentence, mood, want] of [
  ['Hallo! Schön, dich zu sehen.', 'happy', 'wave'], ['Tschüss, bis bald!', 'neutral', 'wave'],
  ['Das tut mir leid.', 'sad', 'heart'], ['Ich würde lieber Reis nehmen.', 'neutral', 'explain'],
  ['Glückwunsch, das ist super!', 'happy', 'thumbs'], ['Du hast es geschafft!', 'happy', 'victory'],
  ['Wichtig ist, genug zu trinken.', 'neutral', 'point'], ['Wie war dein Tag?', 'neutral', 'right'], ['Erstens brauchst du Mehl.', 'neutral', 'one'], ['Das weiß ich nicht sicher, vielleicht.', 'neutral', 'shrug'],
  ['Damit habe ich nicht gerechnet.', 'surprised', 'surprised'], ['Berlin liegt an der Spree.', 'neutral', 'explain'],
  ['Die Chips schmecken im Winter.', 'neutral', 'explain'],
]) {
  const got = gestureFor(sentence, mood, 0);
  if (got !== want) { failed++; console.log('FAIL', sentence, got, 'wanted', want); }
}
console.log(failed ? `${failed} FAILED` : 'sentences → gestures ok');
