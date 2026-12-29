// The knowledge net of a notebook. Contract with the notebook screens:
//
//   createNet(root, { sources, state, onState, openSource })
//     sources     [{ id, title, text }] of this notebook
//     state       { lines: [{ a, b, label, source, sentence }],  // drawn by the learner
//                   removed: [term], names: { term: shown name }, pinned: [term] }
//     onState     called with the whole new state after every change
//     openSource  (sourceId, sentence) shows that sentence in its source
//   returns { update({ sources, state }), back(), destroy() }
//     back()      closes an open sheet and returns true; false if there is none
export function createNet(root) {
  root.textContent = 'Das Netz wird noch gebaut.';
  return { update() {}, back: () => false, destroy: () => root.replaceChildren() };
}
