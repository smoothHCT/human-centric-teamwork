// The menu: earlier chats, the figure's character, what she knows about the
// person, and (in the app) the keys for the online services.

import { GROUPS, rulesFor } from './age.js';
import { PRESETS, allPersonas } from './personas.js';
import { faceOf } from './faces.js';
import { FIGURES, figureOf } from './figures.js';

const $ = (id) => document.getElementById(id);
const make = (tag, properties = {}, ...children) => {
  const element = Object.assign(document.createElement(tag), properties);
  element.append(...children);
  return element;
};
const button = (textContent, className, onClick) => {
  const element = make('button', { type: 'button', textContent, className });
  element.addEventListener('click', onClick);
  return element;
};

// Deleting takes a second tap.
function deleteButton(label, onSure) {
  const element = button('×', 'remove', (event) => {
    if (event.detail > 1) return; // a double tap is not a second decision
    if (element.dataset.sure) return onSure();
    element.dataset.sure = 'yes';
    element.textContent = 'Löschen?';
    setTimeout(() => {
      delete element.dataset.sure;
      element.textContent = '×';
    }, 3000);
  });
  element.setAttribute('aria-label', label);
  return element;
}

const SERVICES = ['deepseek', 'openrouter', 'elevenlabs', 'tavily'];

// Who can answer: name, what to say about it, and what its key is called.
const PROVIDERS = {
  gemma: ['Gemma · auf dem Handy', 'privat, antwortet auch ohne Internet'],
  deepseek: ['DeepSeek · online', 'klüger, Daten gehen nach China', 'DeepSeek'],
  openrouter: ['OpenRouter · online', 'viele Modelle zur Auswahl', 'OpenRouter'],
};

// A choice of OpenRouter's models that can all look at photos.
const MODELS = {
  'google/gemma-4-31b-it:free': ['Gemma 4 31B', 'kostenlos, mit Tageslimit, weniger privat'],
  '~deepseek/deepseek-flash-latest': ['DeepSeek Flash', 'sehr günstig'],
  '~openai/gpt-terra-latest': ['ChatGPT (GPT Terra)', 'klug, kostet mehr'],
  '~google/gemini-flash-latest': ['Gemini Flash', 'klug, kostet mehr'],
  '~anthropic/claude-sonnet-latest': ['Claude Sonnet', 'sehr klug, am teuersten'],
};

const when = (time) => new Date(time).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });

export function createMenu({ memory, backend, newChat, openChat, chatRemoved, usePersona, friendChanged, learn, notebooks, group, changeAge }) {
  const dialog = $('menu');
  const form = $('persona-form');
  let tab = 'chats';
  let editing = ''; // id of the own character in the form
  let keys = { tavily: false, wikipedia: false, elevenlabs: false, provider: 'gemma' };
  let wanted = ''; // the service tapped before there was a key for it

  const item = (main, ...extras) => make('li', {}, main, ...extras);

  function entry(title, detail, current, onClick) {
    const element = button('', 'entry', onClick);
    element.append(make('strong', { textContent: title }), make('span', { textContent: detail }));
    element.setAttribute('aria-pressed', String(current));
    return element;
  }

  const may = () => rulesFor(group());

  function drawChats() {
    // Up to 12 the earlier chats are not listed; they stay stored.
    const chats = may().chat ? memory.chats() : [];
    $('chat-list').replaceChildren(...chats.map((chat) => item(
      entry(chat.title, when(chat.updated), chat.id === memory.currentId(), () => {
        openChat(chat.id);
        dialog.close();
      }),
      deleteButton('Chat löschen', () => {
        const wasOpen = chat.id === memory.currentId();
        memory.remove(chat.id);
        if (wasOpen) chatRemoved();
        draw();
      }),
    )));
    $('no-chats').hidden = !may().chat || chats.length > 0;
  }

  // A character with its still face and one line. Own ones look like Glimm.
  function friendEntry(persona, onClick) {
    const detail = persona.own ? persona.about : `${persona.about} · ${FIGURES[persona.id].line}`;
    const element = entry(persona.name, detail, persona.id === memory.persona(), onClick);
    element.classList.add('friend');
    element.prepend(faceOf(figureOf(persona)));
    return element;
  }

  function drawPersonas() {
    $('persona-list').replaceChildren(...allPersonas(memory.ownPersonas()).map((persona) => item(
      friendEntry(persona, () => {
        usePersona(persona.id, { hello: true });
        draw();
      }),
      ...(persona.own ? [
        button('Ändern', 'link', () => edit(persona)),
        deleteButton('Persönlichkeit löschen', () => {
          memory.removePersona(persona.id);
          usePersona(memory.persona());
          draw();
        }),
      ] : []),
    )));
  }

  function drawFriend() {
    const friend = memory.friend();
    $('friend-on').checked = friend.on;
    $('friend-options').hidden = !friend.on;
    if (document.activeElement !== $('friend-name')) $('friend-name').value = friend.name;
    $('friend-daily').checked = friend.daily;
    $('friend-daily-row').hidden = !backend.checkin || !may().daily;
    $('plan-list').replaceChildren(...(may().friend ? friend.plans : []).map((plan) => item(
      make('span', { className: 'fact', textContent: `${plan.what} · ${when(`${plan.day}T12:00`)}` }),
      deleteButton('Vergessen', () => {
        friendChanged({ plans: memory.friend().plans.filter((each) => each.what !== plan.what || each.day !== plan.day) });
        draw();
      }),
    )));
  }

  function edit(persona = {}) {
    editing = persona.id ?? '';
    $('persona-name').value = persona.name ?? '';
    $('persona-prompt').value = persona.prompt ?? '';
    form.hidden = false;
    $('persona-new').hidden = true;
    $('persona-list').hidden = true;
    $('persona-name').focus();
  }

  function closeForm() {
    form.hidden = true;
    $('persona-new').hidden = false;
    $('persona-list').hidden = false;
  }

  function drawFacts() {
    const facts = may().chat ? memory.facts() : [];
    $('fact-list').replaceChildren(...facts.map((fact) => item(
      make('span', { className: 'fact', textContent: fact }),
      deleteButton('Vergessen', () => {
        memory.forget(fact);
        draw();
      }),
    )));
    $('no-facts').hidden = facts.length > 0;
  }

  function choose(provider) {
    if (provider !== 'gemma' && !keys[provider]) {
      wanted = provider;
      drawKeys();
      $(`key-${provider}`).focus();
      return;
    }
    wanted = '';
    backend.keys.save({ provider });
  }

  function drawProviders() {
    const chosen = keys.provider ?? 'gemma';
    $('provider-list').replaceChildren(...Object.entries(PROVIDERS).map(([id, [name, about]]) => (
      item(entry(name, about, id === chosen, () => choose(id)))
    )));
    if (wanted && keys[wanted]) wanted = '';
    $('need-key').hidden = !wanted;
    if (wanted) $('need-key').textContent = `Trag zuerst deinen ${PROVIDERS[wanted][2]}-Schlüssel ein und tippe auf Speichern.`;
    // Only the key of the service in use (or about to be) is asked for.
    for (const each of dialog.querySelectorAll('[data-for]')) each.hidden = ![chosen, wanted].includes(each.dataset.for);
  }

  // Shown only for OpenRouter. A model typed in by hand joins the list.
  function drawModels() {
    const shown = keys.provider === 'openrouter' || wanted === 'openrouter';
    for (const each of dialog.querySelectorAll('.openrouter-only')) each.hidden = !shown;
    const chosen = keys.openrouterModel ?? Object.keys(MODELS)[0];
    const models = MODELS[chosen] ? MODELS : { ...MODELS, [chosen]: [chosen, 'selbst eingetragen'] };
    $('model-list').replaceChildren(...Object.entries(models).map(([id, [name, about]]) => (
      item(entry(name, about, id === chosen, () => backend.keys.save({ openrouterModel: id })))
    )));
  }

  function drawKeys() {
    if (!backend.keys) return;
    drawProviders();
    drawModels();
    $('wikipedia').checked = Boolean(keys.wikipedia);
    for (const name of SERVICES) {
      $(`set-${name}`).hidden = !keys[name];
      $(`key-${name}`).placeholder = keys[name] ? 'gespeichert · neu zum Ändern' : 'Schlüssel einfügen';
    }
  }

  function draw() {
    // Up to 12 the settings hold learning and the age group, nothing else.
    const { chat } = may();
    if (!chat) tab = 'chats';
    $('tabs').hidden = !chat;
    $('new-chat').hidden = !chat;
    $('notebook-start').hidden = !chat; // from 13
    $('age-now').textContent = GROUPS[group()] ?? 'noch nicht gewählt';
    for (const each of dialog.querySelectorAll('[data-tab]')) {
      each.setAttribute('aria-selected', String(each.dataset.tab === tab));
      each.hidden = each.dataset.tab === 'keys' && !backend.keys;
    }
    for (const panel of dialog.querySelectorAll('[data-panel]')) panel.hidden = panel.dataset.panel !== tab;
    drawChats();
    drawPersonas();
    drawFacts();
    drawKeys();
    drawFriend();
  }

  for (const each of dialog.querySelectorAll('[data-tab]')) {
    each.addEventListener('click', () => {
      tab = each.dataset.tab;
      draw();
    });
  }
  $('friend-on').addEventListener('change', (event) => {
    friendChanged({ on: event.target.checked });
    draw();
  });
  $('friend-name').addEventListener('input', (event) => friendChanged({ name: event.target.value.trim() }));
  $('friend-daily').addEventListener('change', (event) => {
    friendChanged({ daily: event.target.checked });
    draw();
  });
  $('menu-close').addEventListener('click', () => dialog.close());
  // The same five, from the head of the learning path.
  const sheet = $('friends');
  $('friends-close').addEventListener('click', () => sheet.close());
  sheet.addEventListener('click', (event) => {
    if (event.target === sheet && event.clientY < sheet.getBoundingClientRect().top) sheet.close();
  });
  // Like any sheet: a tap beside it or a pull at its top closes it.
  dialog.addEventListener('click', (event) => {
    const box = dialog.getBoundingClientRect();
    if (event.target === dialog && event.clientY < box.top) dialog.close();
  });
  const head = dialog.querySelector('.sheet-head');
  let grabbed = null; // where the pull began
  const release = (event) => {
    if (grabbed === null) return;
    const far = event.type === 'pointerup' && event.clientY - grabbed > 90;
    grabbed = null;
    dialog.style.translate = '';
    dialog.style.transition = '';
    if (far) dialog.close();
  };
  head.addEventListener('pointerdown', (event) => {
    if (event.target.closest('button')) return;
    grabbed = event.clientY;
    head.setPointerCapture(event.pointerId);
    dialog.style.transition = 'none';
  });
  head.addEventListener('pointermove', (event) => {
    if (grabbed !== null) dialog.style.translate = `0 ${Math.max(0, event.clientY - grabbed)}px`;
  });
  head.addEventListener('pointerup', release);
  head.addEventListener('pointercancel', release);
  $('learn-start').addEventListener('click', () => {
    dialog.close();
    learn();
  });
  $('notebook-start').addEventListener('click', () => {
    dialog.close();
    notebooks();
  });
  $('age-row').addEventListener('click', () => {
    dialog.close();
    changeAge();
  });
  $('new-chat').addEventListener('click', () => {
    dialog.close();
    newChat();
  });

  $('persona-new').addEventListener('click', () => edit());
  $('persona-cancel').addEventListener('click', closeForm);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = $('persona-name').value.trim();
    const prompt = $('persona-prompt').value.trim();
    if (!name || !prompt) return;
    usePersona(memory.savePersona({ id: editing, name, prompt }));
    closeForm();
    draw();
  });

  $('fact-form').addEventListener('submit', (event) => {
    event.preventDefault();
    if (memory.learn($('fact-new').value)) $('fact-new').value = '';
    draw();
  });

  // Only filled fields change something.
  $('wikipedia').addEventListener('change', () => backend.keys?.save({ wikipedia: $('wikipedia').checked }));

  $('keys-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const values = {};
    for (const name of SERVICES) {
      const value = $(`key-${name}`).value.trim();
      if (value) values[name] = value;
      $(`key-${name}`).value = '';
    }
    const model = $('other-model').value.trim();
    if (model) values.openrouterModel = model;
    $('other-model').value = '';
    // The key was entered because its service was tapped: use it.
    if (values[wanted]) values.provider = wanted;
    wanted = '';
    if (Object.keys(values).length) backend.keys.save(values);
    dialog.close();
  });
  for (const name of SERVICES) {
    $(`set-${name}`).addEventListener('click', () => backend.keys.save({ [name]: '' }));
  }
  for (const link of dialog.querySelectorAll('[data-url]')) {
    link.addEventListener('click', () => backend.open(link.dataset.url));
  }

  return {
    pickFriend(then) {
      $('friend-list').replaceChildren(...PRESETS.map((persona) => item(friendEntry(persona, () => {
        usePersona(persona.id, { hello: true });
        sheet.close();
        then();
      }))));
      sheet.showModal();
    },
    open(panel) {
      if (panel) tab = panel;
      wanted = '';
      closeForm();
      draw();
      dialog.showModal();
    },
    redraw: () => { if (dialog.open) draw(); },
    showKeys(status) {
      keys = status;
      drawKeys();
    },
  };
}
