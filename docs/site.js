(() => {
  function mountPage() {
    const controller = new AbortController();
    const { signal } = controller;
    const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
    const header = document.getElementById('site-header');
    const menuBtn = document.getElementById('menu-btn');
    function setMenu(open) {
      header.classList.toggle('open', open);
      menuBtn.setAttribute('aria-expanded', String(open));
      menuBtn.textContent = open ? 'Close' : 'Menu';
    }
    menuBtn.addEventListener('click', () => setMenu(!header.classList.contains('open')));
    header.addEventListener('click', event => {
      if (event.target.closest('a')) setMenu(false);
    });
    header.addEventListener('keydown', event => {
      if (event.key === 'Escape' && header.classList.contains('open')) {
        setMenu(false);
        menuBtn.focus();
      }
    });
    const sectionLinks = [...header.querySelectorAll('.nav a[href^="#"]')];
    const sections = sectionLinks.map(link => document.querySelector(link.hash));
    let currentLink;
    let frame = 0;
    function highlightSection() {
      frame = 0;
      const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
      let index = sections.length - 1;
      while (!atEnd && index >= 0 && sections[index].getBoundingClientRect().top > 100) index--;
      header.classList.toggle('scrolled', window.scrollY > 8);
      const next = sectionLinks[index];
      if (next === currentLink) return;
      currentLink?.removeAttribute('aria-current');
      next?.setAttribute('aria-current', 'location');
      currentLink = next;
    }
    function scheduleHighlight() {
      if (!frame) frame = requestAnimationFrame(highlightSection);
    }
    window.addEventListener('resize', scheduleHighlight, { signal });
    window.addEventListener('scroll', scheduleHighlight, { passive: true, signal });
    highlightSection();

    // Content stays visible by default. Animate only the first time a block enters.
    if ('IntersectionObserver' in window && !motionPreference.matches) {
      const arrivals = new IntersectionObserver(entries => {
        for (const { target, isIntersecting } of entries) {
          if (!isIntersecting) continue;
          arrivals.unobserve(target);
          if (!motionPreference.matches) target.classList.add('arriving');
        }
      });
      signal.addEventListener('abort', () => arrivals.disconnect());
      const targets = '.intro, .pillars article, .method-grid > div, aside, .release, .track, #install .container';
      document.querySelectorAll(targets).forEach(block => arrivals.observe(block));
    }

    const tabs = [...document.querySelectorAll('.tab-btn')];
    const tabList = document.querySelector('.install-tabs');
    function alignIndicator() {
      const tab = tabs.find(item => item.classList.contains('active'));
      tabList.style.setProperty('--tab-left', tab.offsetLeft + 'px');
      tabList.style.setProperty('--tab-width', tab.offsetWidth + 'px');
    }
    if (tabList) {
      const tabSizes = new ResizeObserver(alignIndicator);
      tabs.forEach(tab => tabSizes.observe(tab));
      tabSizes.observe(tabList);
      signal.addEventListener('abort', () => tabSizes.disconnect());
      alignIndicator();
    }

    function selectTab(selected) {
      for (const tab of tabs) {
        const active = tab === selected;
        tab.classList.toggle('active', active);
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
        const panel = document.getElementById(tab.getAttribute('aria-controls'));
        panel.inert = !active;
        panel.classList.toggle('active', active);
      }
      alignIndicator();
    }
    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => selectTab(tab));
      tab.addEventListener('keydown', event => {
        const destinations = {
          ArrowRight: (index + 1) % tabs.length,
          ArrowLeft: (index + tabs.length - 1) % tabs.length,
          Home: 0,
          End: tabs.length - 1
        };
        const target = tabs[destinations[event.key]];
        if (!target) return;
        event.preventDefault();
        selectTab(target);
        target.focus();
      });
    });

    document.querySelectorAll('.copy-btn').forEach(button => {
      let reset;
      button.setAttribute('aria-live', 'polite');
      button.addEventListener('click', async () => {
        clearTimeout(reset);
        try {
          await navigator.clipboard.writeText(button.dataset.copy);
          button.textContent = 'Copied';
        } catch {
          const range = document.createRange();
          range.setStartAfter(button);
          range.setEndBefore(button.parentElement.querySelector('.term-cursor'));
          const selection = window.getSelection();
          selection.removeAllRanges();
          selection.addRange(range);
          button.textContent = 'Selected';
        }
        button.classList.add('confirmed');
        reset = setTimeout(() => {
          button.classList.remove('confirmed');
          button.textContent = 'Copy';
        }, 1800);
      });
    });

    const report = document.querySelector('main.yoco');
    if (report) {
      import('./blog/yoco.js?v=2').then(({ initYoco }) => {
        if (!signal.aborted) initYoco(report);
      }).catch(error => console.error('Could not initialize article controls', error));
    }

    signal.addEventListener('abort', () => cancelAnimationFrame(frame));
    return controller;
  }

  let page = mountPage();
  document.addEventListener('hct:pagechange', () => {
    page.abort();
    page = mountPage();
  });
})();
