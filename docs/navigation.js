(() => {
  const root = new URL('./', document.currentScript.src);
  const pages = new Set(['', 'index.html', 'blog.html', 'blog/llm-sycophancy.html', 'blog/yoco.html']);
  const regions = ['#site-header', '#main', 'footer'];
  const scrollPositions = new Map();
  let visiblePage = new URL(location.href);
  let pending;

  function isSitePage(url) {
    return url.origin === root.origin && url.pathname.startsWith(root.pathname)
      && pages.has(url.pathname.slice(root.pathname.length));
  }

  function pageKey(url) {
    return url.pathname + url.search;
  }

  async function navigate(url, fromHistory = false) {
    pending?.abort();
    const request = new AbortController();
    pending = request;
    try {
      const response = await fetch(url, { signal: request.signal });
      if (!response.ok) throw new Error('Page download failed');
      const next = new DOMParser().parseFromString(await response.text(), 'text/html');
      const replacements = regions.map(selector => [document.querySelector(selector), next.querySelector(selector)]);
      if (replacements.some(([current, incoming]) => !current || !incoming)) throw new Error('Page is missing content');
      if (request.signal.aborted) return;

      scrollPositions.set(pageKey(visiblePage), window.scrollY);
      if (!fromHistory) history.pushState(null, '', url);
      visiblePage = url;
      document.title = next.title;
      // Keep the music control, audio context, and background in the current document.
      for (const [current, incoming] of replacements) current.replaceWith(incoming);
      document.dispatchEvent(new Event('hct:pagechange'));

      const main = document.getElementById('main');
      main.tabIndex = -1;
      main.focus({ preventScroll: true });
      const anchor = url.hash && document.getElementById(decodeURIComponent(url.hash.slice(1)));
      if (anchor) anchor.scrollIntoView({ behavior: 'instant' });
      else window.scrollTo({ top: fromHistory ? scrollPositions.get(pageKey(url)) ?? 0 : 0, behavior: 'instant' });
    } catch (error) {
      if (!request.signal.aborted) {
        console.error('Could not load page in place', error);
        location.href = url.href;
      }
    } finally {
      if (pending === request) pending = undefined;
    }
  }

  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[href]');
    if (!(link instanceof HTMLAnchorElement) || (link.target && link.target !== '_self') || link.hasAttribute('download')) return;
    const url = new URL(link.href);
    if (!isSitePage(url)) return;
    if (pageKey(url) === pageKey(visiblePage) && pageKey(url) === pageKey(location)) {
      pending?.abort();
      if (url.hash) return;
      event.preventDefault();
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }
    event.preventDefault();
    navigate(url);
  });

  window.addEventListener('popstate', () => {
    const url = new URL(location.href);
    if (isSitePage(url) && pageKey(url) !== pageKey(visiblePage)) navigate(url, true);
    else pending?.abort();
  });
})();
