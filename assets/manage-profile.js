// Owner management page, part 3 of 3: the profile form and the settings tab (theme and password).
// Sign-in, server requests and loading are in manage.js (window.Manage).
(function () {
  'use strict';

  var manage = window.Manage;
  var ui = window.ManageUI;
  var themes = window.PortfolioTheme;
  var el = ui.el;
  var state = manage.state;
  var apiRequest = manage.apiRequest;
  var uploadFile = manage.uploadFile;
  var fileUrl = manage.fileUrl;
  var splitNames = manage.splitNames;
  var splitParagraphs = manage.splitParagraphs;
  var make = manage.make;
  var setBusy = manage.setBusy;

  // The profile form. "saved" is the form as last loaded or saved, to tell whether it has changed;
  // it is null until the form has been filled from the server.
  var profile = { portraitFileId: null, facts: [], uploads: 0, saving: false, saved: null };

  // --- Profile ---

  function profilePayload() {
    return {
      name: el('prof-name').value.trim(),
      role: el('prof-role').value.trim(),
      headline: el('prof-headline').value.trim(),
      publication: el('prof-publication').value.trim(),
      authorUrl: el('prof-author-url').value.trim(),
      authorLinkLabel: el('prof-author-label').value.trim(),
      sections: splitNames(el('prof-sections').value),
      footerNote: el('prof-footer-note').value.trim(),
      portraitFileId: profile.portraitFileId,
      bio: splitParagraphs(el('prof-bio').value),
      facts: profile.facts.map(function (fact) {
        return { label: fact.label.trim(), value: fact.value.trim(), url: fact.url.trim() };
      }),
    };
  }

  function profileHasUnsavedChanges() {
    return profile.saved !== null && JSON.stringify(profilePayload()) !== profile.saved;
  }

  function refreshProfileBar() {
    var label = profile.saving ? 'Saving…' : profile.uploads > 0 ? 'Uploading…' : 'Save changes';
    setBusy(el('prof-submit-btn'), profile.saving || profile.uploads > 0, label);
    el('profile-unsaved-note').hidden = !profileHasUnsavedChanges();
  }

  function showPortrait() {
    var preview = el('prof-portrait-preview');
    var custom = profile.portraitFileId;
    preview.src = custom ? fileUrl(custom) : preview.getAttribute('data-default-src');
    el('prof-clear-portrait-btn').hidden = !custom;
  }

  function fillProfileForm() {
    var portfolio = state.portfolio;
    el('prof-name').value = portfolio.name;
    el('prof-role').value = portfolio.role;
    el('prof-headline').value = portfolio.headline;
    el('prof-publication').value = portfolio.publication;
    el('prof-author-url').value = portfolio.authorUrl;
    el('prof-author-label').value = portfolio.authorLinkLabel;
    el('prof-sections').value = portfolio.sections.join(', ');
    el('prof-footer-note').value = portfolio.footerNote;
    el('prof-bio').value = portfolio.bio.join('\n\n');

    profile.portraitFileId = portfolio.portraitFileId;
    profile.facts = portfolio.facts.map(function (fact) {
      return { label: fact.label, value: fact.value, url: fact.url };
    });
    renderFacts();
    showPortrait();
    ui.setMessage(el('profile-error'), '');
    ui.setMessage(el('prof-portrait-error'), '');
    el('prof-portrait-note').textContent = el('prof-portrait-note').getAttribute('data-empty-text');

    profile.saved = JSON.stringify(profilePayload());
    refreshProfileBar();
  }

  function factInput(fact, key, type, placeholder, label) {
    var input = make('input', 'm-input');
    input.type = type;
    input.placeholder = placeholder;
    input.value = fact[key];
    input.setAttribute('aria-label', label);
    input.addEventListener('input', function () {
      fact[key] = input.value;
    });
    return input;
  }

  function renderFacts() {
    var box = el('facts-editor');
    var facts = profile.facts;
    box.textContent = '';
    facts.forEach(function (fact, index) {
      var n = index + 1;
      var row = make('div', 'm-fact');
      var remove = make('button', 'm-icon-btn', '×');
      remove.type = 'button';
      remove.setAttribute('aria-label', 'Remove fact ' + n);
      remove.addEventListener('click', function () {
        facts.splice(index, 1);
        renderFacts();
        refreshProfileBar();
      });

      row.appendChild(factInput(fact, 'label', 'text', 'Label, like Role', 'Fact ' + n + ' label'));
      row.appendChild(factInput(fact, 'value', 'text', 'Details', 'Fact ' + n + ' details'));
      row.appendChild(factInput(fact, 'url', 'url', 'Link (optional)', 'Fact ' + n + ' link'));
      row.appendChild(remove);
      box.appendChild(row);
    });
  }

  function onAddFact() {
    profile.facts.push({ label: '', value: '', url: '' });
    renderFacts();
    el('facts-editor').lastElementChild.querySelector('input').focus();
  }

  async function onPortraitChosen() {
    var input = el('prof-portrait-file');
    var file = input.files[0];
    input.value = '';
    if (!file) return;

    ui.setMessage(el('prof-portrait-error'), '');
    el('prof-portrait-note').textContent = 'Uploading…';
    profile.uploads += 1;
    refreshProfileBar();
    try {
      var uploaded = await uploadFile('image', file);
      profile.portraitFileId = uploaded.id;
      showPortrait();
      el('prof-portrait-note').textContent = 'New photo ready. It goes on your site when you save.';
    } catch (err) {
      // The photo that was there stays; only say that the new one did not arrive.
      el('prof-portrait-note').textContent = el('prof-portrait-note').getAttribute('data-empty-text');
      ui.setMessage(el('prof-portrait-error'), 'The photo was not uploaded. ' + err.message);
    } finally {
      profile.uploads -= 1;
      refreshProfileBar();
    }
  }

  function onPortraitCleared() {
    profile.portraitFileId = null;
    showPortrait();
    el('prof-portrait-note').textContent = 'Back to the default photo. It goes on your site when you save.';
    refreshProfileBar();
  }

  async function onProfileSubmit(ev) {
    ev.preventDefault();
    if (profile.saving || profile.uploads > 0) return;

    var reply;
    ui.setMessage(el('profile-error'), '');
    profile.saving = true;
    refreshProfileBar();
    try {
      reply = await apiRequest('/profile', { method: 'PATCH', json: profilePayload() });
    } catch (err) {
      ui.setMessage(el('profile-error'), err.message);
      return;
    } finally {
      profile.saving = false;
      refreshProfileBar();
    }

    state.portfolio = reply.portfolio;
    fillProfileForm();
    // The sections articles can be filed under may have changed.
    manage.content.render();
    ui.toast('Profile saved');
  }

  // --- Settings: theme and password ---

  function renderThemePicker() {
    var box = el('manage-theme-options');
    box.textContent = '';
    themes.THEMES.forEach(function (theme) {
      var option = make('label', 'theme-option');
      var input = make('input');
      input.type = 'radio';
      input.name = 'manage-site-theme';
      input.value = theme.id;
      input.checked = theme.id === state.portfolio.theme;
      input.addEventListener('change', function () {
        chooseTheme(theme);
      });
      option.appendChild(input);
      option.appendChild(themes.buildSwatch(theme.id));
      option.appendChild(make('span', 'theme-name', theme.name));
      option.appendChild(make('span', 'theme-desc', theme.note));
      box.appendChild(option);
    });
  }

  function setThemeChoicesDisabled(disabled) {
    el('manage-theme-options')
      .querySelectorAll('input')
      .forEach(function (input) {
        input.disabled = disabled;
      });
  }

  async function chooseTheme(theme) {
    var previous = state.portfolio.theme;
    var reply;
    ui.setMessage(el('theme-error'), '');
    themes.applyById(theme.id);
    // One change at a time, so two quick picks cannot be saved in the wrong order.
    setThemeChoicesDisabled(true);
    try {
      reply = await apiRequest('/profile', { method: 'PATCH', json: { theme: theme.id } });
    } catch (err) {
      // Visitors still get the old theme, so show the old one here too.
      themes.applyById(previous);
      renderThemePicker();
      ui.setMessage(el('theme-error'), 'The theme was not changed. ' + err.message);
      return;
    }
    state.portfolio.theme = reply.portfolio.theme;
    themes.cacheTheme(reply.portfolio.theme);
    setThemeChoicesDisabled(false);
    ui.toast('Theme changed to ' + theme.name);
  }

  async function onPasswordSubmit(ev) {
    ev.preventDefault();
    var button = el('pw-submit-btn');
    var next = el('pw-next').value;
    ui.setMessage(el('password-error'), '');
    if (next !== el('pw-confirm').value) {
      ui.setMessage(el('password-error'), 'The two new passwords do not match.');
      return;
    }

    setBusy(button, true, 'Updating…');
    try {
      await apiRequest('/auth/password', {
        method: 'POST',
        json: { currentPassword: el('pw-current').value, newPassword: next },
        keepSession: true,
      });
    } catch (err) {
      if (err.status === manage.SIGNED_OUT && !(await manage.isStillSignedIn())) return;
      ui.setMessage(el('password-error'), err.message);
      return;
    } finally {
      setBusy(button, false, 'Update password');
    }
    el('password-form').reset();
    el('pw-username').value = state.user.username;
    ui.toast('Password updated. Other devices were signed out.');
  }

  // --- What manage.js calls ---

  // Shows the current portfolio: always the theme choices, and the profile form unless it holds
  // edits that have not been saved, which a refresh of the lists must not wipe.
  function render() {
    el('pw-username').value = state.user.username;
    renderThemePicker();
    if (!profileHasUnsavedChanges()) fillProfileForm();
  }

  // After signing out: the next sign-in fills the form from the server again.
  function forget() {
    profile.saved = null;
  }

  function wire() {
    // The photo's hint line gets replaced with status text; keep its starting text to put back.
    el('prof-portrait-note').setAttribute('data-empty-text', el('prof-portrait-note').textContent.trim());

    el('profile-form').addEventListener('submit', onProfileSubmit);
    el('profile-form').addEventListener('input', refreshProfileBar);
    el('prof-portrait-file').addEventListener('change', onPortraitChosen);
    el('prof-clear-portrait-btn').addEventListener('click', onPortraitCleared);
    el('add-fact-btn').addEventListener('click', onAddFact);
    el('password-form').addEventListener('submit', onPasswordSubmit);
  }

  manage.profile = {
    render: render,
    hasUnsavedChanges: profileHasUnsavedChanges,
    forget: forget,
    wire: wire,
  };
})();
