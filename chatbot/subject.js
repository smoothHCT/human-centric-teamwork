// What subjects made of stations (physics, maths) have in common: what an age
// group gets, how far one is, and the question for the next day. A subject is
// { id, chapter, stations, … } – plain texts, see physics.js and math.js.

const RANK = { kid: 0, teen: 1, adult: 2 };
// Whether something meant „from“ an age group is meant for this one.
export const fits = (group, from = 'kid') => RANK[group] >= RANK[from];
const only = (group, list) => list.filter((each) => fits(group, each.from));

// The stations as an age group gets them.
export const stationsFor = (subject, group) => subject.stations.map((station) => ({
  ...station,
  experiment: only(group, station.experiment),
  observe: only(group, station.observe),
  explain: only(group, station.explain),
  tasks: only(group, station.tasks),
  aside: station.aside && fits(group, station.aside.from) ? station.aside : null,
}));

// { done, tried }: the tasks are finished; the experiment was made at home.
export const progress = (lessons, subject, id) => {
  const own = lessons[subject.id]?.stations?.[id];
  return { done: own?.done === true, tried: own?.tried === true };
};

export const stateOf = ({ done, tried }) => (done ? (tried ? 'laut dir ausprobiert' : 'gelernt') : 'neu');
export const ringOf = ({ done, tried }) => (done ? (tried ? 'full' : 'half') : 'empty');

// Where one goes on: the first station not done; the last when all are.
export const nextStationOf = (lessons, subject, group) => {
  const all = stationsFor(subject, group);
  return all.find(({ id }) => !progress(lessons, subject, id).done) ?? all.at(-1);
};

// The subject's part of the lessons, with a station noted. Nothing is ever
// taken back.
export function markStation(lessons, subject, id, { done = false, tried = false } = {}) {
  const before = progress(lessons, subject, id);
  return {
    ...lessons[subject.id],
    stations: { ...lessons[subject.id]?.stations, [id]: { done: before.done || done, tried: before.tried || tried } },
  };
}

// Recall questions, repeated like the English sentences.
export const recallCard = (station) => ({ de: station.recall.q, en: station.recall.a });
export const cardsOf = (lessons, subject) => {
  const cards = lessons[subject.id]?.cards;
  return Array.isArray(cards) ? cards.filter((each) => each?.en && each?.de) : [];
};
