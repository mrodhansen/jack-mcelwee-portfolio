(function () {
  'use strict';

  function getMeta(name) {
    var el = document.querySelector('meta[name="' + name + '"]');
    return el ? (el.getAttribute('content') || '').trim() : '';
  }

  var apiBase = getMeta('portfolio-api').replace(/\/+$/, '');
  var slug = getMeta('portfolio-slug');
  var TOKEN_KEY = 'portfolio:token:' + slug;

  var state = {
    token: null,
    user: null,
    portfolio: null,
    articles: [],
    documents: [],
    editingArticleId: null,
    articleImageFileId: null,
    articleAttachmentFileId: null,
    articleAttachmentName: '',
    portraitFileId: null,
    facts: [],
    activeTab: 'articles',
  };

  function resolveApiUrl(url) {
    if (!url) return '';
    if (/^https?:\/\//i.test(url)) return url;
    if (url.charAt(0) === '/') return apiBase + url;
    return apiBase + '/' + url;
  }

  function readToken() {
    try {
      return window.localStorage.getItem(TOKEN_KEY);
    } catch (err) {
      return null;
    }
  }

  function saveToken(token) {
    state.token = token;
    try {
      if (token) window.localStorage.setItem(TOKEN_KEY, token);
      else window.localStorage.removeItem(TOKEN_KEY);
    } catch (err) {
      // Ignore storage errors if blocked.
    }
  }

  function showBanner(id, message, isError) {
    var el = document.getElementById(id);
    if (!el) return;
    if (!message) {
      el.hidden = true;
      el.textContent = '';
      el.classList.remove('is-error', 'is-ok');
      return;
    }
    el.textContent = message;
    el.classList.toggle('is-error', Boolean(isError));
    el.classList.toggle('is-ok', !isError);
    el.hidden = false;
  }

  function handleUnauthorized() {
    saveToken(null);
    state.user = null;
    renderAuthGate();
    showBanner('login-status', 'Your session expired or is invalid. Please sign in again.', true);
  }

  async function apiRequest(path, options) {
    var opts = options || {};
    var headers = Object.assign({}, opts.headers || {});
    if (state.token) {
      headers['Authorization'] = 'Bearer ' + state.token;
    }
    var res = await fetch(apiBase + path, Object.assign({}, opts, { headers: headers, cache: 'no-store' }));
    if (res.status === 204) return null;

    var text = await res.text();
    var data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch (err) {
        data = { error: text };
      }
    }
    if (res.status === 401 && opts.skipAuthReset !== true) {
      handleUnauthorized();
      throw new Error((data && data.error) || 'Unauthorized');
    }
    if (!res.ok) {
      throw new Error((data && data.error) || ('Request failed with status ' + res.status));
    }
    return data;
  }

  function renderAuthGate() {
    var checkingView = document.getElementById('checking-view');
    var loginView = document.getElementById('login-view');
    var manageView = document.getElementById('manage-view');
    if (checkingView) checkingView.hidden = true;

    if (state.token && state.user) {
      if (loginView) loginView.hidden = true;
      if (manageView) manageView.hidden = false;
    } else {
      if (loginView) loginView.hidden = false;
      if (manageView) manageView.hidden = true;
    }
  }

  function switchTab(tabId) {
    state.activeTab = tabId;
    document.querySelectorAll('[data-manage-tab]').forEach(function (btn) {
      var active = btn.getAttribute('data-manage-tab') === tabId;
      btn.setAttribute('aria-pressed', String(active));
    });
    document.querySelectorAll('[data-manage-panel]').forEach(function (panel) {
      panel.hidden = panel.getAttribute('data-manage-panel') !== tabId;
    });
  }

  function todayISO() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  function formatBytes(bytes) {
    var n = Number(bytes) || 0;
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return Math.round(n / 1024) + ' KB';
    return (n / (1024 * 1024)).toFixed(1) + ' MB';
  }

  function updateWordCounter() {
    var ta = document.getElementById('art-paragraphs');
    var counter = document.getElementById('art-word-counter');
    if (!ta || !counter) return;
    var text = ta.value.replace(/<[^>]+>/g, ' ').trim();
    var words = text ? text.split(/\s+/).length : 0;
    var paras = ta.value.split(/\n\s*\n/).filter(function (s) {
      return s.trim().length > 0;
    }).length;
    counter.textContent = paras + (paras === 1 ? ' paragraph' : ' paragraphs') + ' · ' + words + ' words';
  }

  function resetArticleForm() {
    state.editingArticleId = null;
    state.articleImageFileId = null;
    state.articleAttachmentFileId = null;
    state.articleAttachmentName = '';

    document.getElementById('article-form-heading').textContent = 'New article';
    document.getElementById('art-submit-btn').textContent = 'Publish article';
    document.getElementById('art-cancel-btn').hidden = true;

    document.getElementById('art-title').value = '';
    document.getElementById('art-slug').value = '';
    document.getElementById('art-date').value = todayISO();
    document.getElementById('art-authors').value = state.portfolio ? state.portfolio.name : '';
    document.getElementById('art-dek').value = '';
    document.getElementById('art-source-url').value = '';
    document.getElementById('art-source-label').value = state.portfolio ? state.portfolio.publication : '';
    document.getElementById('art-ext-image').value = '';
    document.getElementById('art-image-alt').value = '';
    document.getElementById('art-image-credit').value = '';
    document.getElementById('art-paragraphs').value = '';
    document.getElementById('art-import-file').value = '';
    document.getElementById('art-image-file').value = '';
    document.getElementById('art-attach-file').value = '';

    renderArticleUploadBadges();
    updateWordCounter();
  }

  function renderArticleUploadBadges() {
    var imgStatus = document.getElementById('art-image-status');
    var clearImgBtn = document.getElementById('art-clear-image-btn');
    if (imgStatus) {
      imgStatus.textContent = state.articleImageFileId ? 'Uploaded cover image attached' : 'No uploaded cover image';
    }
    if (clearImgBtn) {
      clearImgBtn.hidden = !state.articleImageFileId;
    }

    var attStatus = document.getElementById('art-attach-status');
    var clearAttBtn = document.getElementById('art-clear-attach-btn');
    if (attStatus) {
      attStatus.textContent = state.articleAttachmentFileId
        ? 'Attached: ' + (state.articleAttachmentName || 'file')
        : 'No downloadable attachment';
    }
    if (clearAttBtn) {
      clearAttBtn.hidden = !state.articleAttachmentFileId;
    }
  }

  function populateArticleForm(article) {
    state.editingArticleId = article.id;
    state.articleImageFileId = article.imageFileId || null;
    state.articleAttachmentFileId = article.attachmentFileId || null;
    state.articleAttachmentName = article.attachmentName || '';

    document.getElementById('article-form-heading').textContent = 'Edit article';
    document.getElementById('art-submit-btn').textContent = 'Save changes';
    document.getElementById('art-cancel-btn').hidden = false;

    document.getElementById('art-title').value = article.title || '';
    document.getElementById('art-slug').value = article.slug || '';
    document.getElementById('art-section').value = article.section || 'News';
    document.getElementById('art-date').value = article.date || todayISO();
    document.getElementById('art-authors').value = (article.authors || []).join(', ');
    document.getElementById('art-dek').value = article.dek || '';
    document.getElementById('art-source-url').value = article.sourceUrl || '';
    document.getElementById('art-source-label').value = article.sourceLabel || '';
    document.getElementById('art-ext-image').value = article.externalImageUrl || '';
    document.getElementById('art-image-alt').value = article.imageAlt || '';
    document.getElementById('art-image-credit').value = article.credit || '';
    document.getElementById('art-paragraphs').value = (article.paragraphs || []).join('\n\n');

    renderArticleUploadBadges();
    updateWordCounter();
    document.getElementById('article-form-heading').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function renderSectionSelect() {
    var sel = document.getElementById('art-section');
    if (!sel || !state.portfolio) return;
    var current = sel.value;
    sel.textContent = '';
    var list = (state.portfolio.sections && state.portfolio.sections.length) ? state.portfolio.sections : ['News', 'Culture'];
    list.forEach(function (sec) {
      var opt = document.createElement('option');
      opt.value = sec;
      opt.textContent = sec;
      sel.appendChild(opt);
    });
    if (current) sel.value = current;
  }

  function renderArticlesList() {
    var listEl = document.getElementById('manage-articles-list');
    if (!listEl) return;
    listEl.textContent = '';

    if (state.articles.length === 0) {
      var p = document.createElement('p');
      p.className = 'muted';
      p.textContent = 'No articles published yet.';
      listEl.appendChild(p);
      return;
    }

    state.articles.forEach(function (art) {
      var row = document.createElement('div');
      row.className = 'manage-item';

      var info = document.createElement('div');
      info.className = 'manage-item-info';
      var meta = document.createElement('p');
      meta.className = 'meta';
      meta.textContent = 'No. ' + String(art.number).padStart(2, '0') + ' · ' + art.section + ' · ' + art.date + ' · ' + art.wordCount + ' words';
      var title = document.createElement('h4');
      title.textContent = art.title;
      info.appendChild(meta);
      info.appendChild(title);
      row.appendChild(info);

      var actions = document.createElement('div');
      actions.className = 'manage-item-actions';

      var viewA = document.createElement('a');
      viewA.className = 'btn';
      viewA.href = '../story/?slug=' + encodeURIComponent(art.slug);
      viewA.target = '_blank';
      viewA.rel = 'noopener';
      viewA.textContent = 'View';
      actions.appendChild(viewA);

      var editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', function () {
        showBanner('article-status', '');
        populateArticleForm(art);
      });
      actions.appendChild(editBtn);

      var delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-danger';
      delBtn.textContent = 'Delete';
      var armed = false;
      delBtn.addEventListener('click', async function () {
        if (!armed) {
          armed = true;
          delBtn.textContent = 'Confirm delete';
          setTimeout(function () {
            armed = false;
            delBtn.textContent = 'Delete';
          }, 4000);
          return;
        }
        delBtn.disabled = true;
        try {
          await apiRequest('/api/portfolios/' + encodeURIComponent(slug) + '/articles/' + encodeURIComponent(art.id), {
            method: 'DELETE',
          });
          if (state.editingArticleId === art.id) resetArticleForm();
          await refreshPortfolio();
          showBanner('article-status', 'Deleted "' + art.title + '".', false);
        } catch (err) {
          showBanner('article-status', err.message, true);
        } finally {
          delBtn.disabled = false;
        }
      });
      actions.appendChild(delBtn);

      row.appendChild(actions);
      listEl.appendChild(row);
    });
  }

  function renderDocumentsList() {
    var listEl = document.getElementById('manage-documents-list');
    if (!listEl) return;
    listEl.textContent = '';

    if (state.documents.length === 0) {
      var p = document.createElement('p');
      p.className = 'muted';
      p.textContent = 'No documents uploaded yet.';
      listEl.appendChild(p);
      return;
    }

    state.documents.forEach(function (doc) {
      var row = document.createElement('div');
      row.className = 'manage-item';

      var info = document.createElement('div');
      info.className = 'manage-item-info';
      var meta = document.createElement('p');
      meta.className = 'meta';
      meta.textContent = (doc.category ? doc.category + ' · ' : '') + doc.date + ' · ' + doc.originalName + ' (' + formatBytes(doc.sizeBytes) + ')';
      var title = document.createElement('h4');
      title.textContent = doc.title;
      info.appendChild(meta);
      info.appendChild(title);
      if (doc.description) {
        var desc = document.createElement('p');
        desc.className = 'muted';
        desc.textContent = doc.description;
        info.appendChild(desc);
      }
      row.appendChild(info);

      var actions = document.createElement('div');
      actions.className = 'manage-item-actions';

      var dlA = document.createElement('a');
      dlA.className = 'btn';
      dlA.href = resolveApiUrl(doc.downloadUrl);
      dlA.target = '_blank';
      dlA.rel = 'noopener';
      dlA.textContent = 'Download';
      actions.appendChild(dlA);

      var delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-danger';
      delBtn.textContent = 'Delete';
      var armed = false;
      delBtn.addEventListener('click', async function () {
        if (!armed) {
          armed = true;
          delBtn.textContent = 'Confirm delete';
          setTimeout(function () {
            armed = false;
            delBtn.textContent = 'Delete';
          }, 4000);
          return;
        }
        delBtn.disabled = true;
        try {
          await apiRequest('/api/portfolios/' + encodeURIComponent(slug) + '/documents/' + encodeURIComponent(doc.id), {
            method: 'DELETE',
          });
          await refreshPortfolio();
          showBanner('doc-status', 'Deleted "' + doc.title + '".', false);
        } catch (err) {
          showBanner('doc-status', err.message, true);
        } finally {
          delBtn.disabled = false;
        }
      });
      actions.appendChild(delBtn);

      row.appendChild(actions);
      listEl.appendChild(row);
    });
  }

  function renderFactsEditor() {
    var container = document.getElementById('facts-editor');
    if (!container) return;
    container.textContent = '';

    state.facts.forEach(function (fact, idx) {
      var row = document.createElement('div');
      row.className = 'fact-edit-row';

      var lbl = document.createElement('input');
      lbl.type = 'text';
      lbl.placeholder = 'Label (e.g. Role)';
      lbl.value = fact.label || '';
      lbl.addEventListener('input', function () {
        state.facts[idx].label = lbl.value;
      });

      var val = document.createElement('input');
      val.type = 'text';
      val.placeholder = 'Value (e.g. News Reporter)';
      val.value = fact.value || '';
      val.addEventListener('input', function () {
        state.facts[idx].value = val.value;
      });

      var url = document.createElement('input');
      url.type = 'url';
      url.placeholder = 'Optional link (https://...)';
      url.value = fact.url || '';
      url.addEventListener('input', function () {
        state.facts[idx].url = url.value;
      });

      var rem = document.createElement('button');
      rem.type = 'button';
      rem.className = 'btn btn-danger';
      rem.textContent = 'Remove';
      rem.addEventListener('click', function () {
        state.facts.splice(idx, 1);
        renderFactsEditor();
      });

      row.appendChild(lbl);
      row.appendChild(val);
      row.appendChild(url);
      row.appendChild(rem);
      container.appendChild(row);
    });
  }

  function populateProfileForm() {
    var p = state.portfolio;
    if (!p) return;
    document.getElementById('prof-name').value = p.name || '';
    document.getElementById('prof-role').value = p.role || '';
    document.getElementById('prof-headline').value = p.headline || '';
    document.getElementById('prof-publication').value = p.publication || '';
    document.getElementById('prof-author-url').value = p.authorUrl || '';
    document.getElementById('prof-author-label').value = p.authorLinkLabel || '';
    document.getElementById('prof-sections').value = (p.sections || []).join(', ');
    document.getElementById('prof-footer-note').value = p.footerNote || '';
    document.getElementById('prof-bio').value = (p.bio || []).join('\n\n');

    state.portraitFileId = p.portraitFileId || null;
    state.facts = (p.facts || []).map(function (f) {
      return { label: f.label || '', value: f.value || '', url: f.url || '' };
    });
    renderFactsEditor();

    var pPreview = document.getElementById('prof-portrait-preview');
    var pClear = document.getElementById('prof-clear-portrait-btn');
    if (pPreview) {
      if (p.portraitUrl) {
        pPreview.src = resolveApiUrl(p.portraitUrl);
        pPreview.hidden = false;
      } else {
        pPreview.hidden = true;
      }
    }
    if (pClear) pClear.hidden = !state.portraitFileId;
  }

  function renderThemePicker() {
    var container = document.getElementById('manage-theme-options');
    if (!container || !window.PortfolioTheme || !state.portfolio) return;
    container.textContent = '';

    window.PortfolioTheme.THEMES.forEach(function (theme) {
      var label = document.createElement('label');
      label.className = 'theme-option';

      var input = document.createElement('input');
      input.type = 'radio';
      input.name = 'manage-site-theme';
      input.value = theme.id;
      input.checked = theme.id === state.portfolio.theme;
      input.addEventListener('change', async function () {
        window.PortfolioTheme.applyById(theme.id);
        showBanner('theme-status', 'Saving theme "' + theme.name + '"…', false);
        try {
          var res = await apiRequest('/api/portfolios/' + encodeURIComponent(slug) + '/profile', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ theme: theme.id }),
          });
          state.portfolio = res.portfolio;
          window.PortfolioTheme.cacheTheme(theme.id);
          showBanner('theme-status', 'Theme saved as "' + theme.name + '" for all visitors.', false);
        } catch (err) {
          showBanner('theme-status', err.message, true);
        }
      });

      var nameEl = document.createElement('span');
      nameEl.className = 'theme-name';
      nameEl.textContent = theme.name;

      var noteEl = document.createElement('span');
      noteEl.className = 'theme-desc';
      noteEl.textContent = theme.note;

      label.appendChild(input);
      label.appendChild(window.PortfolioTheme.buildSwatch(theme.id));
      label.appendChild(nameEl);
      label.appendChild(noteEl);
      container.appendChild(label);
    });
  }

  async function refreshPortfolio() {
    var data = await apiRequest('/api/portfolios/' + encodeURIComponent(slug));
    state.portfolio = data.portfolio;
    state.articles = data.articles || [];
    state.documents = data.documents || [];

    if (window.PortfolioTheme) {
      window.PortfolioTheme.applyById(state.portfolio.theme);
      window.PortfolioTheme.cacheTheme(state.portfolio.theme);
    }
    var whoLabel = document.getElementById('signed-in-user');
    if (whoLabel && state.user) {
      whoLabel.textContent = state.user.displayName + ' (@' + state.user.username + ') · ' + state.portfolio.name;
    }

    renderSectionSelect();
    renderArticlesList();
    renderDocumentsList();
    populateProfileForm();
    renderThemePicker();
  }

  async function uploadFile(kind, file) {
    var fd = new FormData();
    fd.append('kind', kind);
    fd.append('file', file);
    var res = await apiRequest('/api/portfolios/' + encodeURIComponent(slug) + '/files', {
      method: 'POST',
      body: fd,
    });
    return res.file;
  }

  function wireEvents() {
    // Login form
    var loginForm = document.getElementById('login-form');
    if (loginForm) {
      loginForm.addEventListener('submit', async function (ev) {
        ev.preventDefault();
        var btn = document.getElementById('login-submit-btn');
        var username = document.getElementById('login-username').value.trim();
        var password = document.getElementById('login-password').value;
        showBanner('login-status', '');
        btn.disabled = true;
        btn.textContent = 'Signing in…';
        try {
          var data = await apiRequest('/api/portfolios/' + encodeURIComponent(slug) + '/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username: username, password: password }),
            skipAuthReset: true,
          });
          saveToken(data.token);
          state.user = data.user;
          document.getElementById('login-password').value = '';
          await refreshPortfolio();
          resetArticleForm();
          document.getElementById('doc-date').value = todayISO();
          renderAuthGate();
        } catch (err) {
          showBanner('login-status', err.message, true);
        } finally {
          btn.disabled = false;
          btn.textContent = 'Sign in';
        }
      });
    }

    // Sign out
    var logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', async function () {
        try {
          await apiRequest('/api/portfolios/' + encodeURIComponent(slug) + '/auth/logout', { method: 'POST', skipAuthReset: true });
        } catch (err) {
          // Always clear local session even if server returned already expired.
        }
        saveToken(null);
        state.user = null;
        renderAuthGate();
        showBanner('login-status', 'Signed out.', false);
      });
    }

    // Tabs
    document.querySelectorAll('[data-manage-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchTab(btn.getAttribute('data-manage-tab'));
      });
    });

    // Import .docx/.txt/.md preview
    var importInput = document.getElementById('art-import-file');
    if (importInput) {
      importInput.addEventListener('change', async function () {
        var file = importInput.files && importInput.files[0];
        if (!file) return;
        showBanner('article-status', 'Importing "' + file.name + '"…', false);
        try {
          var fd = new FormData();
          fd.append('file', file);
          var res = await apiRequest('/api/portfolios/' + encodeURIComponent(slug) + '/articles/import-preview', {
            method: 'POST',
            body: fd,
          });
          if (res.title) document.getElementById('art-title').value = res.title;
          if (res.dek) document.getElementById('art-dek').value = res.dek;
          if (res.paragraphs && res.paragraphs.length) {
            document.getElementById('art-paragraphs').value = res.paragraphs.join('\n\n');
          }
          updateWordCounter();
          showBanner('article-status', 'Imported "' + file.name + '". Review and click Publish when ready.', false);
        } catch (err) {
          showBanner('article-status', err.message, true);
        }
      });
    }

    // Cover photo upload
    var imgInput = document.getElementById('art-image-file');
    if (imgInput) {
      imgInput.addEventListener('change', async function () {
        var file = imgInput.files && imgInput.files[0];
        if (!file) return;
        showBanner('article-status', 'Uploading cover photo…', false);
        try {
          var uploaded = await uploadFile('image', file);
          state.articleImageFileId = uploaded.id;
          document.getElementById('art-ext-image').value = '';
          renderArticleUploadBadges();
          showBanner('article-status', 'Cover photo uploaded.', false);
        } catch (err) {
          showBanner('article-status', err.message, true);
        }
      });
    }

    document.getElementById('art-clear-image-btn').addEventListener('click', function () {
      state.articleImageFileId = null;
      document.getElementById('art-image-file').value = '';
      renderArticleUploadBadges();
    });

    // Attachment upload
    var attachInput = document.getElementById('art-attach-file');
    if (attachInput) {
      attachInput.addEventListener('change', async function () {
        var file = attachInput.files && attachInput.files[0];
        if (!file) return;
        showBanner('article-status', 'Uploading attachment…', false);
        try {
          var uploaded = await uploadFile('document', file);
          state.articleAttachmentFileId = uploaded.id;
          state.articleAttachmentName = uploaded.originalName;
          renderArticleUploadBadges();
          showBanner('article-status', 'Attachment uploaded.', false);
        } catch (err) {
          showBanner('article-status', err.message, true);
        }
      });
    }

    document.getElementById('art-clear-attach-btn').addEventListener('click', function () {
      state.articleAttachmentFileId = null;
      state.articleAttachmentName = '';
      document.getElementById('art-attach-file').value = '';
      renderArticleUploadBadges();
    });

    document.getElementById('art-paragraphs').addEventListener('input', updateWordCounter);
    document.getElementById('art-cancel-btn').addEventListener('click', function () {
      showBanner('article-status', '');
      resetArticleForm();
    });

    // Publish / Save article
    document.getElementById('article-form').addEventListener('submit', async function (ev) {
      ev.preventDefault();
      var btn = document.getElementById('art-submit-btn');
      showBanner('article-status', '');

      var paragraphs = document.getElementById('art-paragraphs').value
        .split(/\n\s*\n/)
        .map(function (s) { return s.trim(); })
        .filter(Boolean);
      var authors = document.getElementById('art-authors').value
        .split(',')
        .map(function (s) { return s.trim(); })
        .filter(Boolean);

      var payload = {
        title: document.getElementById('art-title').value.trim(),
        slug: document.getElementById('art-slug').value.trim(),
        section: document.getElementById('art-section').value.trim(),
        date: document.getElementById('art-date').value.trim(),
        authors: authors,
        dek: document.getElementById('art-dek').value.trim(),
        sourceUrl: document.getElementById('art-source-url').value.trim(),
        sourceLabel: document.getElementById('art-source-label').value.trim(),
        imageFileId: state.articleImageFileId,
        externalImageUrl: document.getElementById('art-ext-image').value.trim(),
        imageAlt: document.getElementById('art-image-alt').value.trim(),
        credit: document.getElementById('art-image-credit').value.trim(),
        attachmentFileId: state.articleAttachmentFileId,
        paragraphs: paragraphs,
      };

      btn.disabled = true;
      try {
        if (state.editingArticleId) {
          await apiRequest('/api/portfolios/' + encodeURIComponent(slug) + '/articles/' + encodeURIComponent(state.editingArticleId), {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          await refreshPortfolio();
          resetArticleForm();
          showBanner('article-status', 'Article updated.', false);
        } else {
          await apiRequest('/api/portfolios/' + encodeURIComponent(slug) + '/articles', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          });
          await refreshPortfolio();
          resetArticleForm();
          showBanner('article-status', 'Article published.', false);
        }
      } catch (err) {
        showBanner('article-status', err.message, true);
      } finally {
        btn.disabled = false;
      }
    });

    // Document upload form
    document.getElementById('document-form').addEventListener('submit', async function (ev) {
      ev.preventDefault();
      var fileInput = document.getElementById('doc-file');
      var file = fileInput.files && fileInput.files[0];
      if (!file) {
        showBanner('doc-status', 'Choose a file to upload.', true);
        return;
      }
      var btn = document.getElementById('doc-submit-btn');
      btn.disabled = true;
      showBanner('doc-status', 'Uploading document…', false);

      try {
        var fd = new FormData();
        fd.append('file', file);
        fd.append('title', document.getElementById('doc-title').value.trim());
        fd.append('category', document.getElementById('doc-category').value.trim());
        fd.append('date', document.getElementById('doc-date').value.trim());
        fd.append('description', document.getElementById('doc-description').value.trim());

        await apiRequest('/api/portfolios/' + encodeURIComponent(slug) + '/documents', {
          method: 'POST',
          body: fd,
        });
        document.getElementById('document-form').reset();
        document.getElementById('doc-date').value = todayISO();
        await refreshPortfolio();
        showBanner('doc-status', 'Document uploaded.', false);
      } catch (err) {
        showBanner('doc-status', err.message, true);
      } finally {
        btn.disabled = false;
      }
    });

    // Portrait photo upload
    document.getElementById('prof-portrait-file').addEventListener('change', async function (ev) {
      var file = ev.target.files && ev.target.files[0];
      if (!file) return;
      showBanner('profile-status', 'Uploading portrait photo…', false);
      try {
        var uploaded = await uploadFile('image', file);
        state.portraitFileId = uploaded.id;
        var prev = document.getElementById('prof-portrait-preview');
        prev.src = resolveApiUrl(uploaded.url);
        prev.hidden = false;
        document.getElementById('prof-clear-portrait-btn').hidden = false;
        showBanner('profile-status', 'Portrait uploaded. Click Save personal info to publish.', false);
      } catch (err) {
        showBanner('profile-status', err.message, true);
      }
    });

    document.getElementById('prof-clear-portrait-btn').addEventListener('click', function () {
      state.portraitFileId = null;
      document.getElementById('prof-portrait-file').value = '';
      document.getElementById('prof-portrait-preview').hidden = true;
      document.getElementById('prof-clear-portrait-btn').hidden = true;
    });

    document.getElementById('add-fact-btn').addEventListener('click', function () {
      state.facts.push({ label: '', value: '', url: '' });
      renderFactsEditor();
    });

    // Save personal info
    document.getElementById('profile-form').addEventListener('submit', async function (ev) {
      ev.preventDefault();
      var btn = document.getElementById('prof-submit-btn');
      btn.disabled = true;
      showBanner('profile-status', '');

      var bio = document.getElementById('prof-bio').value
        .split(/\n\s*\n/)
        .map(function (s) { return s.trim(); })
        .filter(Boolean);
      var sections = document.getElementById('prof-sections').value
        .split(',')
        .map(function (s) { return s.trim(); })
        .filter(Boolean);

      try {
        var res = await apiRequest('/api/portfolios/' + encodeURIComponent(slug) + '/profile', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: document.getElementById('prof-name').value.trim(),
            role: document.getElementById('prof-role').value.trim(),
            headline: document.getElementById('prof-headline').value.trim(),
            publication: document.getElementById('prof-publication').value.trim(),
            authorUrl: document.getElementById('prof-author-url').value.trim(),
            authorLinkLabel: document.getElementById('prof-author-label').value.trim(),
            sections: sections,
            footerNote: document.getElementById('prof-footer-note').value.trim(),
            portraitFileId: state.portraitFileId,
            bio: bio,
            facts: state.facts,
          }),
        });
        state.portfolio = res.portfolio;
        await refreshPortfolio();
        showBanner('profile-status', 'Personal info saved.', false);
      } catch (err) {
        showBanner('profile-status', err.message, true);
      } finally {
        btn.disabled = false;
      }
    });

    // Change password
    document.getElementById('password-form').addEventListener('submit', async function (ev) {
      ev.preventDefault();
      var cur = document.getElementById('pw-current').value;
      var next = document.getElementById('pw-next').value;
      var conf = document.getElementById('pw-confirm').value;
      if (next !== conf) {
        showBanner('password-status', 'New passwords do not match.', true);
        return;
      }
      var btn = document.getElementById('pw-submit-btn');
      btn.disabled = true;
      showBanner('password-status', '');
      try {
        await apiRequest('/api/portfolios/' + encodeURIComponent(slug) + '/auth/password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ currentPassword: cur, newPassword: next }),
        });
        document.getElementById('password-form').reset();
        showBanner('password-status', 'Password updated and older sessions signed out.', false);
      } catch (err) {
        showBanner('password-status', err.message, true);
      } finally {
        btn.disabled = false;
      }
    });
  }

  async function init() {
    wireEvents();
    var token = readToken();
    if (!token) {
      renderAuthGate();
      return;
    }
    state.token = token;
    try {
      var me = await apiRequest('/api/portfolios/' + encodeURIComponent(slug) + '/auth/me', { skipAuthReset: true });
      state.user = me.user;
      await refreshPortfolio();
      resetArticleForm();
      document.getElementById('doc-date').value = todayISO();
      renderAuthGate();
    } catch (err) {
      saveToken(null);
      state.user = null;
      renderAuthGate();
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
