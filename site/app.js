(() => {
  'use strict';

  /* Site theme toggle ---------------------------------------------------- */
  const root = document.documentElement;
  const themeToggle = document.getElementById('site-theme-toggle');
  const themeColor = document.querySelector('meta[name="theme-color"]');
  const themeColors = { dark: '#070912', light: '#f3efe7' };

  function syncThemeLabel() {
    const theme = root.dataset.theme === 'light' ? 'light' : 'dark';
    if (themeToggle) {
      themeToggle.setAttribute(
        'aria-label',
        theme === 'light' ? 'Switch to dark theme' : 'Switch to soft light theme',
      );
      themeToggle.setAttribute('title', theme === 'light' ? 'Switch to dark theme' : 'Switch to soft light theme');
      themeToggle.setAttribute('aria-pressed', theme === 'light' ? 'true' : 'false');
    }
    if (themeColor) themeColor.setAttribute('content', themeColors[theme]);
  }

  syncThemeLabel();
  themeToggle?.addEventListener('click', () => {
    const next = root.dataset.theme === 'light' ? 'dark' : 'light';
    root.dataset.theme = next;
    try {
      localStorage.setItem('site-theme', next);
    } catch (error) {
      /* Persisting the site theme is best effort. */
    }
    syncThemeLabel();
  });

  /* Hero screenshot switcher --------------------------------------------- */
  const shots = {
    dark: {
      src: 'screenshots/overview-dark.png',
      mode: 'desktop',
      width: 1440,
      height: 1180,
      title: 'Overview — Midnight theme',
      alt: 'Marketing Bot Overview page in the Midnight dark theme, showing an active campaign run, snapshot counters, upcoming schedule and flagged items.',
    },
    light: {
      src: 'screenshots/overview-light.png',
      mode: 'desktop',
      width: 1440,
      height: 1180,
      title: 'Overview — Soft Dawn theme',
      alt: 'Marketing Bot Overview page in the Soft Dawn light theme with the live operations and schedule cards.',
    },
    mobile: {
      src: 'screenshots/overview-mobile.png',
      mode: 'mobile',
      width: 860,
      height: 1864,
      title: 'Overview — mobile PWA layout',
      alt: 'Marketing Bot Overview page at mobile width with the hero, workspace pills and stacked stat cards.',
    },
  };

  const stage = document.getElementById('stage');
  const stageImg = document.getElementById('stage-img');
  const stageCaption = document.getElementById('stage-caption');
  const shotTabs = Array.from(document.querySelectorAll('.shot-tab'));

  function setShot(key) {
    const shot = shots[key];
    if (!shot || !stage || !stageImg || !stageCaption) return;
    stage.dataset.mode = shot.mode;
    stageImg.src = shot.src;
    stageImg.alt = shot.alt;
    stageImg.width = shot.width;
    stageImg.height = shot.height;
    stageCaption.textContent = shot.title;
    for (const tab of shotTabs) {
      tab.setAttribute('aria-pressed', tab.dataset.shot === key ? 'true' : 'false');
    }
  }

  for (const tab of shotTabs) {
    tab.addEventListener('click', () => setShot(tab.dataset.shot || 'dark'));
  }

  /* Screenshot lightbox --------------------------------------------------- */
  const lightbox = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightbox-img');
  const lightboxTitle = document.getElementById('lightbox-title');
  const lightboxOpeners = Array.from(document.querySelectorAll('[data-lightbox]'));
  let lastOpener = null;

  function openLightbox(button) {
    if (!(lightbox instanceof HTMLDialogElement) || !lightboxImg || !lightboxTitle) return;
    lastOpener = button;
    const full = button.dataset.full || '';
    const sourceImg = button.querySelector('img');
    lightboxImg.src = full;
    lightboxImg.alt = sourceImg?.alt || button.dataset.title || 'Screenshot';
    lightboxTitle.textContent = button.dataset.title || 'Screenshot';
    lightbox.showModal();
  }

  for (const button of lightboxOpeners) {
    button.addEventListener('click', () => openLightbox(button));
  }

  if (lightbox instanceof HTMLDialogElement) {
    lightbox.addEventListener('click', (event) => {
      if (event.target === lightbox) lightbox.close();
    });
    lightbox.addEventListener('close', () => {
      if (lightboxImg) {
        lightboxImg.removeAttribute('src');
        lightboxImg.alt = '';
      }
      lastOpener?.focus();
    });
  }

  /* Latest GitHub Release ------------------------------------------------ */
  const repo = 'AbelShikanda/mark1';
  const releasesUrl = `https://github.com/${repo}/releases`;
  const statusEl = document.getElementById('release-status');
  const titleEl = document.getElementById('release-title');
  const metaEl = document.getElementById('release-meta');
  const notesEl = document.getElementById('release-notes');
  const linkEl = document.getElementById('release-link');

  function formatDate(value) {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  }

  async function loadLatestRelease() {
    if (!statusEl || !titleEl || !metaEl || !linkEl) return;
    try {
      const response = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
        headers: { Accept: 'application/vnd.github+json' },
        cache: 'no-store',
      });
      if (response.status === 404) {
        statusEl.textContent = 'No releases yet';
        titleEl.textContent = 'The first GitHub Release will appear here.';
        metaEl.textContent =
          'Pushing a conventional commit to main lets Semantic Release version the app, update the changelog and publish the release.';
        linkEl.href = releasesUrl;
        return;
      }
      if (!response.ok) throw new Error(`GitHub returned HTTP ${response.status}`);
      const data = await response.json();
      const version = String(data.tag_name || '').trim() || 'Latest release';
      const releaseName = String(data.name || '').trim();
      const published = formatDate(data.published_at);
      statusEl.textContent = data.prerelease ? 'Pre-release' : 'Latest release';
      titleEl.textContent = releaseName && releaseName !== version ? `${version} — ${releaseName}` : version;
      metaEl.textContent = published
        ? `Published ${published}. Check the bell in the dashboard or Settings → App updates to compare versions.`
        : 'Check the bell in the dashboard or Settings → App updates to compare versions.';
      const notes = String(data.body || '').trim();
      if (notesEl && notes) {
        notesEl.hidden = false;
        notesEl.textContent = notes.length > 420 ? `${notes.slice(0, 420).trim()}…` : notes;
      }
      linkEl.href = data.html_url || releasesUrl;
    } catch (error) {
      statusEl.textContent = 'Release feed unavailable';
      titleEl.textContent = 'Open the release history on GitHub.';
      metaEl.textContent =
        'This page could not ask GitHub for the latest release right now. The dashboard update bell uses the local backend and will try again there.';
      linkEl.href = releasesUrl;
    }
  }

  void loadLatestRelease();
})();
