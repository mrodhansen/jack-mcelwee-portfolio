// Owner management page, part 1 of 3: signing in and out, talking to the server, the tabs, and
// loading the portfolio. The article and document lists and popups are in manage-content.js; the
// profile and settings forms are in manage-profile.js. Popups and toasts come from manage-ui.js.
(function () {
  'use strict';

  var ui = window.ManageUI;
  var site = window.PortfolioRender;
  var themes = window.PortfolioTheme;
  var el = ui.el;

  var apiRoot = site.apiBase + '/api/portfolios/' + encodeURIComponent(site.slug);
  var TOKEN_KEY = 'portfolio:token:' + site.slug;
  var TABS = ['articles', 'documents', 'profile', 'settings'];
  var SIGNED_OUT = 401;
  // What the proxy answers while the server, which sleeps when idle, is still starting.
  var STARTING_UP = [502, 503, 504];

  var state = {
    token: null,
    user: null,
    portfolio: null,
    articles: [],
    documents: [],
    // Id of the popup to put back after signing in again, when the sign-in ran out mid-edit.
    reopenAfterSignIn: null,
    retry: null,
  };

  // --- Talking to the server ---

  function apiError(message, status) {
    var err = new Error(message);
    err.status = status;
    return err;
  }

  // Sends a request and returns the parsed reply (null for an empty one).
  // options: method, json (object sent as JSON), form (FormData), keepSession.
  // A 401 reply means the sign-in is no longer valid, so the owner goes back to the sign-in form.
  // keepSession turns that off for requests where 401 means something else, such as a wrong password.
  async function apiRequest(path, options) {
    var opts = options || {};
    var headers = {};
    if (opts.json !== undefined) headers['Content-Type'] = 'application/json';
    if (state.token) headers.Authorization = 'Bearer ' + state.token;

    var response;
    try {
      response = await fetch(apiRoot + path, {
        method: opts.method || 'GET',
        headers: headers,
        body: opts.json !== undefined ? JSON.stringify(opts.json) : opts.form,
        cache: 'no-store',
      });
    } catch (err) {
      throw apiError('Could not reach the server. Check your connection and try again.', 0);
    }
    if (response.status === 204) return null;

    var data = null;
    try {
      data = JSON.parse(await response.text());
    } catch (err) {
      // Not JSON: an error page from the proxy, for example. Handled below by status.
      data = null;
    }

    if (!response.ok) {
      if (response.status === SIGNED_OUT && !opts.keepSession) handleSessionEnded();
      if (data && data.error) throw apiError(data.error, response.status);
      if (STARTING_UP.indexOf(response.status) !== -1) {
        throw apiError('The server is still starting up. Try again in a moment.', response.status);
      }
      throw apiError('The server answered with an error (' + response.status + ').', response.status);
    }
    if (data === null) throw apiError('The server sent a reply this page could not read.', response.status);
    return data;
  }

  function fileUrl(fileId) {
    return apiRoot + '/files/' + encodeURIComponent(fileId);
  }

  async function uploadFile(kind, file) {
    var form = new FormData();
    form.append('kind', kind);
    form.append('file', file);
    var reply = await apiRequest('/files', { method: 'POST', form: form });
    return reply.file;
  }

  // --- Small helpers ---

  function todayISO() {
    var now = new Date();
    var month = String(now.getMonth() + 1).padStart(2, '0');
    var day = String(now.getDate()).padStart(2, '0');
    return now.getFullYear() + '-' + month + '-' + day;
  }

  function plural(count, one, many) {
    return count + ' ' + (count === 1 ? one : many);
  }

  function trimmed(text) {
    return text.trim();
  }

  function splitNames(text) {
    return text.split(',').map(trimmed).filter(Boolean);
  }

  function splitParagraphs(text) {
    return text.split(/\n\s*\n/).map(trimmed).filter(Boolean);
  }

  function make(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function setBusy(button, busy, label) {
    button.disabled = busy;
    button.textContent = label;
  }

  // --- Which screen is showing ---

  function showView(name) {
    el('checking-view').hidden = name !== 'checking';
    el('login-view').hidden = name !== 'login';
    el('manage-view').hidden = name !== 'manage';
  }

  // The plain waiting screen. With a retry function it becomes "that failed, try again".
  function showGate(message, retry) {
    state.retry = retry || null;
    el('checking-text').textContent = message;
    el('checking-retry-btn').hidden = !retry;
    showView('checking');
  }

  function showLogin(message, isError) {
    var status = el('login-status');
    ui.setMessage(status, message);
    status.classList.toggle('is-error', Boolean(isError));
    showView('login');
  }

  // A lasting message above the tabs, for when the lists could not be refreshed.
  function showAlert(message, retry) {
    state.retry = retry;
    el('manage-alert-text').textContent = message;
    el('manage-alert').hidden = false;
  }

  function showTab(name) {
    TABS.forEach(function (tab) {
      var selected = tab === name;
      var button = el('tab-' + tab);
      button.setAttribute('aria-selected', String(selected));
      button.tabIndex = selected ? 0 : -1;
      el('panel-' + tab).hidden = !selected;
    });
  }

  function onTabKeydown(ev) {
    var step = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0;
    if (step === 0) return;
    var current = TABS.indexOf(ev.target.id.replace('tab-', ''));
    var next = TABS[(current + step + TABS.length) % TABS.length];
    showTab(next);
    el('tab-' + next).focus();
  }

  // --- Signing in and out ---

  function readSavedToken() {
    try {
      return window.localStorage.getItem(TOKEN_KEY);
    } catch (err) {
      // The browser blocks storage, so there is no saved sign-in to read.
      return null;
    }
  }

  // Keeps the sign-in for the next visit. Returns false when the browser refuses to store it.
  function rememberToken(token) {
    state.token = token;
    try {
      if (token) window.localStorage.setItem(TOKEN_KEY, token);
      else window.localStorage.removeItem(TOKEN_KEY);
      return true;
    } catch (err) {
      return false;
    }
  }

  // The server no longer accepts the sign-in. Go back to the sign-in form but keep what was being
  // typed: an open article or upload popup is only hidden, and comes back still filled in.
  function handleSessionEnded() {
    if (!state.token) return;
    var interrupted = manage.content.openFormPopup();
    state.reopenAfterSignIn = interrupted;
    ui.dismissAll();
    rememberToken(null);
    state.user = null;
    showLogin(
      interrupted
        ? 'Your sign-in has ended. Sign in again and what you were working on will still be here.'
        : 'Your sign-in has ended. Please sign in again.',
      true
    );
  }

  // Checks a saved sign-in when the page opens.
  async function resumeSession() {
    showGate('Checking your sign-in…');
    try {
      var me = await apiRequest('/auth/me', { keepSession: true });
      state.user = me.user;
    } catch (err) {
      if (err.status === SIGNED_OUT) {
        rememberToken(null);
        showLogin('', false);
        return;
      }
      // Anything else (no connection, server starting) says nothing about the sign-in, so keep it.
      showGate(err.message, resumeSession);
      return;
    }
    await enterManage();
  }

  async function enterManage() {
    showGate('Loading your portfolio…');
    try {
      await loadPortfolio();
    } catch (err) {
      showGate(err.message, enterManage);
      return;
    }
    el('manage-alert').hidden = true;
    showView('manage');

    var interrupted = state.reopenAfterSignIn;
    state.reopenAfterSignIn = null;
    if (interrupted) manage.content.reopenPopup(interrupted);
  }

  // The password request answers 401 both for a wrong current password and for an ended sign-in.
  // Asking the server who is signed in tells the two apart; if the sign-in has ended, that request
  // sends the owner to the sign-in form.
  async function isStillSignedIn() {
    try {
      await apiRequest('/auth/me');
    } catch (err) {
      if (err.status === SIGNED_OUT) return false;
    }
    return true;
  }

  async function onLoginSubmit(ev) {
    ev.preventDefault();
    var button = el('login-submit-btn');
    var reply;
    ui.setMessage(el('login-status'), '');
    setBusy(button, true, 'Signing in…');
    try {
      reply = await apiRequest('/auth/login', {
        method: 'POST',
        json: { username: el('login-username').value.trim(), password: el('login-password').value },
        keepSession: true,
      });
    } catch (err) {
      showLogin(err.message, true);
      return;
    } finally {
      setBusy(button, false, 'Sign in');
    }

    var remembered = rememberToken(reply.token);
    state.user = reply.user;
    el('login-password').value = '';
    await enterManage();
    if (!remembered) ui.toast('Signed in for this visit only. This browser is not saving sign-ins.');
  }

  async function onSignOut() {
    if (manage.profile.hasUnsavedChanges()) {
      var leave = await ui.confirm({
        title: 'Sign out without saving?',
        message: 'Your profile changes have not been saved.',
        confirmLabel: 'Sign out',
        cancelLabel: 'Stay',
        danger: true,
      });
      if (!leave) return;
    }

    var button = el('logout-btn');
    var confirmedByServer = true;
    button.disabled = true;
    try {
      await apiRequest('/auth/logout', { method: 'POST', keepSession: true });
    } catch (err) {
      // A 401 means the server had already ended this sign-in, which is what was wanted.
      confirmedByServer = err.status === SIGNED_OUT;
    } finally {
      button.disabled = false;
    }
    rememberToken(null);
    state.user = null;
    manage.profile.forget();
    showLogin(
      confirmedByServer
        ? 'You are signed out.'
        : 'You are signed out on this device, but the server could not be reached to confirm it.',
      !confirmedByServer
    );
  }

  // --- Loading the portfolio ---

  async function loadPortfolio() {
    var data = await apiRequest('');
    state.portfolio = data.portfolio;
    state.articles = data.articles;
    state.documents = data.documents;

    themes.applyById(state.portfolio.theme);
    themes.cacheTheme(state.portfolio.theme);
    el('signed-in-user').textContent = 'Signed in as ' + state.user.displayName;
    manage.content.render();
    manage.profile.render();
  }

  // Refreshes the lists after something was saved or deleted. The change itself already went
  // through, so if only the refresh fails, say exactly that and offer to try again.
  // Redrawing a list removes the button that had keyboard focus; "focusAfter" takes it instead.
  async function reloadAfterChange(focusAfter) {
    try {
      await loadPortfolio();
    } catch (err) {
      showAlert('Your change was saved, but this page could not refresh. ' + err.message, function () {
        reloadAfterChange(focusAfter);
      });
      return;
    }
    el('manage-alert').hidden = true;
    if (document.activeElement === document.body) focusAfter.focus({ preventScroll: true });
  }

  // --- Shared with the other two files, and start-up ---

  // What manage-content.js and manage-profile.js use from here. Each adds its own entry
  // (Manage.content, Manage.profile) with the functions this file calls in return.
  var manage = {
    state: state,
    SIGNED_OUT: SIGNED_OUT,
    apiRequest: apiRequest,
    uploadFile: uploadFile,
    fileUrl: fileUrl,
    isStillSignedIn: isStillSignedIn,
    reloadAfterChange: reloadAfterChange,
    todayISO: todayISO,
    plural: plural,
    splitNames: splitNames,
    splitParagraphs: splitParagraphs,
    make: make,
    setBusy: setBusy,
  };
  window.Manage = manage;

  function retry() {
    if (state.retry) state.retry();
  }

  function init() {
    el('login-form').addEventListener('submit', onLoginSubmit);
    el('logout-btn').addEventListener('click', onSignOut);
    el('checking-retry-btn').addEventListener('click', retry);
    el('manage-alert-retry-btn').addEventListener('click', retry);
    TABS.forEach(function (tab) {
      el('tab-' + tab).addEventListener('click', function () {
        showTab(tab);
      });
      el('tab-' + tab).addEventListener('keydown', onTabKeydown);
    });
    manage.content.wire();
    manage.profile.wire();

    // The browser's own "leave this page?" question when typing would be lost.
    window.addEventListener('beforeunload', function (ev) {
      if (!manage.content.unsavedWork() && !manage.profile.hasUnsavedChanges()) return;
      ev.preventDefault();
      ev.returnValue = '';
    });

    var token = readSavedToken();
    if (!token) {
      showLogin('', false);
      return;
    }
    state.token = token;
    resumeSession();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
