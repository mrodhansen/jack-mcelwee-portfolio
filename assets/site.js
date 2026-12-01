(function () {
  // Old share links like #s06 opened a story in place; send them to its page.
  var oldLink = /^#(s\d\d)$/.exec(location.hash);
  if (oldLink) {
    var row = document.getElementById(oldLink[1]);
    if (row) {
      location.replace(row.querySelector('h3 a').href);
      return;
    }
  }

  function applyFilter(filter) {
    var filtersEl = document.querySelector('.filters');
    if (!filtersEl) return;
    var buttons = filtersEl.querySelectorAll('[data-filter]');
    var stories = document.querySelectorAll('.story');
    var status = document.getElementById('filter-status');
    var shown = 0;

    buttons.forEach(function (other) {
      other.setAttribute('aria-pressed', String(other.getAttribute('data-filter') === filter));
    });
    stories.forEach(function (story) {
      var match = filter === 'all' || story.getAttribute('data-section') === filter;
      story.hidden = !match;
      if (match) shown += 1;
    });
    if (status) status.textContent = 'Showing ' + shown + ' stories';
  }

  var filtersEl = document.querySelector('.filters');
  if (filtersEl) {
    filtersEl.addEventListener('click', function (ev) {
      var button = ev.target.closest('[data-filter]');
      if (!button) return;
      applyFilter(button.getAttribute('data-filter') || 'all');
    });
  }

  function markCurrent() {
    var links = {};
    var ids = [];
    document.querySelectorAll('.nav a[href^="#"]').forEach(function (link) {
      var id = link.getAttribute('href').slice(1);
      var section = document.getElementById(id);
      if (section && !section.hidden) {
        links[id] = link;
        ids.push(id);
      } else {
        link.removeAttribute('aria-current');
      }
    });
    if (ids.length === 0) return;

    var line = window.innerHeight * 0.35;
    var current = ids[0];
    ids.forEach(function (id) {
      var section = document.getElementById(id);
      if (section && section.getBoundingClientRect().top <= line) {
        current = id;
      }
    });
    var root = document.documentElement;
    if (window.innerHeight + window.scrollY >= root.scrollHeight - 2) {
      current = ids[ids.length - 1];
    }
    ids.forEach(function (id) {
      if (id === current) links[id].setAttribute('aria-current', 'location');
      else links[id].removeAttribute('aria-current');
    });
  }

  var queued = false;
  window.addEventListener(
    'scroll',
    function () {
      if (queued) return;
      queued = true;
      requestAnimationFrame(function () {
        queued = false;
        markCurrent();
      });
    },
    { passive: true }
  );
  window.addEventListener('resize', markCurrent);
  markCurrent();

  window.PortfolioNav = {
    refresh: markCurrent,
    applyFilter: applyFilter,
  };
})();
