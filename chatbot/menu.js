// The menu: earlier chats, the figure's character, what she knows about the
// person, and (in the app) the keys for the online services.

import { allPersonas } from './personas.js';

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
  const element = button('×', 'remove', () => {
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

const SERVICES = ['deepseek', 'elevenlabs', 'tavily'];

const when = (time) => new Date(time).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });

export function createMenu({ memory, backend, newChat, openChat, chatRemoved, usePersona }) {
  const dialog = $('menu');
  const form = $('persona-form');
  let tab = 'chats';
  let editing = ''; // id of the own character in the form
  let keys = { tavily: false, elevenlabs: false, deepseek: false, provider: 'gemma' };
  let wanted = false; // DeepSeek was tapped before there was a key

  const item = (main, ...extras) => make('li', {}, main, ...extras);

  function entry(title, detail, current, onClick) {
    const element = button('', 'entry', onClick);
    element.append(make('strong', { textContent: title }), make('span', { textContent: detail }));
    element.setAttribute('aria-pressed', String(current));
    return element;
  }

  function drawChats() {
    const chats = memory.chats();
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
    $('no-chats').hidden = chats.length > 0;
  }

  function drawPersonas() {
    const chosen = memory.persona();
    $('persona-list').replaceChildren(...allPersonas(memory.ownPersonas()).map((persona) => item(
      entry(persona.name, persona.about, persona.id === chosen, () => {
        usePersona(persona.id);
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
    const facts = memory.facts();
    $('fact-list').replaceChildren(...facts.map((fact) => item(
      make('span', { className: 'fact', textContent: fact }),
      deleteButton('Vergessen', () => {
        memory.forget(fact);
        draw();
      }),
    )));
    $('no-facts').hidden = facts.length > 0;
  }

  function drawProviders() {
    const choose = (provider) => {
      if (provider === 'deepseek' && !keys.deepseek) {
        wanted = true;
        $('need-key').hidden = false;
        $('key-deepseek').focus();
        return;
      }
      wanted = false;
      backend.keys.save({ provider });
    };
    $('provider-list').replaceChildren(
      item(entry('Gemma · auf dem Handy', 'privat, auch ohne Internet', keys.provider !== 'deepseek', () => choose('gemma'))),
      item(entry('DeepSeek · online', 'klüger, Daten gehen nach China', keys.provider === 'deepseek', () => choose('deepseek'))),
    );
    if (keys.deepseek) $('need-key').hidden = true;
  }

  function drawKeys() {
    drawProviders();
    for (const name of SERVICES) {
      $(`set-${name}`).hidden = !keys[name];
      $(`key-${name}`).placeholder = keys[name] ? 'gespeichert (neu eingeben zum Ändern)' : 'Schlüssel einfügen';
    }
  }

  function draw() {
    for (const each of dialog.querySelectorAll('[data-tab]')) {
      each.setAttribute('aria-selected', String(each.dataset.tab === tab));
      each.hidden = each.dataset.tab === 'keys' && !backend.keys;
    }
    for (const panel of dialog.querySelectorAll('[data-panel]')) panel.hidden = panel.dataset.panel !== tab;
    drawChats();
    drawPersonas();
    drawFacts();
    drawKeys();
  }

  for (const each of dialog.querySelectorAll('[data-tab]')) {
    each.addEventListener('click', () => {
      tab = each.dataset.tab;
      draw();
    });
  }
  $('menu-close').addEventListener('click', () => dialog.close());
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
  $('keys-form').addEventListener('submit', (event) => {
    event.preventDefault();
    const values = {};
    for (const name of SERVICES) {
      const value = $(`key-${name}`).value.trim();
      if (value) values[name] = value;
      $(`key-${name}`).value = '';
    }
    // The key was entered because DeepSeek was tapped: use it.
    if (values.deepseek && wanted) values.provider = 'deepseek';
    wanted = false;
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
    open() {
      wanted = false;
      $('need-key').hidden = true;
      closeForm();
      draw();
      dialog.showModal();
    },
    showKeys(status) {
      keys = status;
      drawKeys();
    },
  };
}
