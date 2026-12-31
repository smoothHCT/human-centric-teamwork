// The way to everything that is not the conversation: the sheet „Was jetzt?“
// (a tap on the place at the top), and from it the pages of the menu.
const sheet = async (page, id) => {
  await page.click('#title');
  await page.click(`.now-root [data-id="${id}"]`);
  // (What was chosen happens once the sheet is gone: real time, whatever the
  // test's clock says.)
  await page.locator('.now-root').waitFor({ state: 'hidden' });
};
// tab: chats, persona, facts or keys
const menu = async (page, tab = 'chats') => {
  await sheet(page, tab);
  await page.locator('#menu[open]').waitFor();
};
module.exports = { sheet, menu };
