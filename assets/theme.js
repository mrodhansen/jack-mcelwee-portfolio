// Loaded in <head> on every page so the saved theme is applied before paint.
// Theme changes are controlled by the portfolio owner in /manage/ and synced from the API.
(function () {
  'use strict';

  var FONTS_URL = 'https://fonts.googleapis.com/css2?';
  var DEFAULT_ID = 'index';

  var THEMES = [
    {
      id: 'index',
      name: 'Index',
      note: 'The original: paper, black rules and a side menu.',
    },
    {
      id: 'broadsheet',
      name: 'Broadsheet',
      note: 'Newspaper columns, serif headlines and a red accent.',
      fonts:
        'family=Libre+Franklin:wght@400;500;600;700' +
        '&family=Playfair+Display:ital,wght@0,400;0,700;0,800;0,900;1,400' +
        '&family=Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,600;1,8..60,400',
    },
    {
      id: 'night',
      name: 'Night Desk',
      note: 'Dark mode with story cards and amber accents.',
      fonts: 'family=JetBrains+Mono:wght@400;500&family=Space+Grotesk:wght@400;500;600;700',
    },
    {
      id: 'gallery',
      name: 'Gallery',
      note: 'Large type and big photos on a clean white grid.',
      fonts: 'family=Inter+Tight:wght@500;600;700&family=Inter:wght@400;500;600',
    },
    {
      id: 'sagebrush',
      name: 'Sagebrush',
      note: 'Soft greens, rounded photos that alternate sides.',
      fonts:
        'family=DM+Mono:wght@400;500' +
        '&family=DM+Sans:opsz,wght@9..40,400;9..40,500;9..40,600' +
        '&family=Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,600;1,9..144,400',
    },
    {
      id: 'wire',
      name: 'Wire',
      note: 'News-service blue with stories on a dated timeline.',
      fonts:
        'family=Source+Sans+3:wght@400;500;600;700' +
        '&family=Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,600;1,8..60,400',
    },
    {
      id: 'capitol',
      name: 'Capitol',
      note: 'Navy sidebar and a two-column list of clips, like a résumé.',
      fonts: 'family=Public+Sans:wght@400;500;600;700&family=Spectral:ital,wght@0,400;0,500;0,600;1,400',
    },
    {
      id: 'sawtooth',
      name: 'Sawtooth',
      note: 'A mountain skyline at dusk that moves as you scroll.',
      fonts:
        'family=Instrument+Sans:wght@400;500;600;700' +
        '&family=Instrument+Serif:ital@0;1' +
        '&family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,600;1,6..72,400',
    },
  ];

  var root = document.documentElement;
  var slugMeta = document.querySelector('meta[name="portfolio-slug"]');
  var slug = slugMeta ? slugMeta.getAttribute('content') || 'default' : 'default';
  var STORAGE_KEY = 'portfolio:theme-cache:' + slug;

  var storage = null;
  try {
    storage = window.localStorage;
    storage.getItem(STORAGE_KEY);
  } catch (err) {
    storage = null;
  }

  function findTheme(id) {
    for (var i = 0; i < THEMES.length; i += 1) {
      if (THEMES[i].id === id) return THEMES[i];
    }
    return null;
  }

  var defaultTheme = findTheme(DEFAULT_ID);

  function loadFonts(theme) {
    if (!theme.fonts) return;
    var id = 'theme-fonts-' + theme.id;
    if (document.getElementById(id)) return;
    var link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = FONTS_URL + theme.fonts + '&display=swap';
    document.head.appendChild(link);
  }

  function apply(theme) {
    loadFonts(theme);
    root.setAttribute('data-theme', theme.id);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      var color = getComputedStyle(root).getPropertyValue('--theme-color').trim();
      if (color) meta.setAttribute('content', color);
    }
    return theme;
  }

  function applyById(id) {
    var theme = findTheme(id) || defaultTheme;
    return apply(theme);
  }

  function cacheTheme(id) {
    var theme = findTheme(id);
    if (!theme || !storage) return;
    try {
      storage.setItem(STORAGE_KEY, theme.id);
    } catch (err) {
      // Ignore storage quota / privacy mode errors when caching theme preference.
    }
  }

  function buildSwatch(themeId) {
    var swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.setAttribute('data-preview', themeId);
    swatch.setAttribute('aria-hidden', 'true');
    ['sw-rail', 'sw-title', 'sw-text', 'sw-accent'].forEach(function (part) {
      var piece = document.createElement('i');
      piece.className = part;
      swatch.appendChild(piece);
    });
    return swatch;
  }

  var initial = defaultTheme;
  if (storage) {
    var cached = storage.getItem(STORAGE_KEY);
    if (cached) {
      initial = findTheme(cached) || defaultTheme;
    }
  }
  apply(initial);

  window.PortfolioTheme = {
    THEMES: THEMES,
    findTheme: findTheme,
    applyById: applyById,
    cacheTheme: cacheTheme,
    buildSwatch: buildSwatch,
  };
})();
