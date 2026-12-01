// Owner management page, part 2 of 3: the article and document lists, the article preview, and
// the popups for writing or editing an article and for uploading a document.
// Sign-in, server requests and loading are in manage.js (window.Manage).
(function () {
  'use strict';

  var manage = window.Manage;
  var ui = window.ManageUI;
  var site = window.PortfolioRender;
  var el = ui.el;
  var state = manage.state;
  var apiRequest = manage.apiRequest;
  var uploadFile = manage.uploadFile;
  var fileUrl = manage.fileUrl;
  var reloadAfterChange = manage.reloadAfterChange;
  var todayISO = manage.todayISO;
  var plural = manage.plural;
  var splitNames = manage.splitNames;
  var splitParagraphs = manage.splitParagraphs;
  var make = manage.make;
  var setBusy = manage.setBusy;

  // The article showing in the preview popup.
  var viewedArticle = null;

  // The article popup. "saved" is the form as it was when opened, to tell whether it has changed.
  // "visit" goes up each time the popup opens, so a slow upload cannot land in a later article.
  var editor = {
    open: false,
    articleId: null,
    imageFileId: null,
    attachmentFileId: null,
    attachmentName: '',
    photoBusy: false,
    uploads: 0,
    saving: false,
    saved: '',
    visit: 0,
  };

  // The document upload popup.
  var upload = { open: false, saving: false, saved: '', suggestedTitle: '' };

  // --- Lists ---

  function rowButton(label, subject, onClick) {
    var button = make('button', 'm-btn m-btn-sm m-btn-quiet', label);
    button.type = 'button';
    button.setAttribute('aria-label', label + ': ' + subject);
    button.addEventListener('click', onClick);
    return button;
  }

  function renderArticles() {
    var list = el('manage-articles-list');
    list.textContent = '';
    el('articles-count').textContent = plural(state.articles.length, 'article', 'articles');
    if (state.articles.length === 0) {
      list.appendChild(make('li', 'm-empty', 'Nothing published yet. Choose “New article” to add your first one.'));
      return;
    }

    state.articles.forEach(function (article) {
      var row = make('li', 'm-row');
      var main = make('div', 'm-row-main');
      var title = make('button', 'm-row-title', article.title);
      title.type = 'button';
      title.addEventListener('click', function () {
        openArticleView(article);
      });
      main.appendChild(title);
      main.appendChild(
        make(
          'p',
          'm-row-meta',
          article.section + ' · ' + site.apDate(article.date) + ' · ' + plural(article.wordCount, 'word', 'words')
        )
      );

      var actions = make('div', 'm-row-actions');
      actions.appendChild(
        rowButton('View', article.title, function () {
          openArticleView(article);
        })
      );
      actions.appendChild(
        rowButton('Edit', article.title, function () {
          openArticleEditor(article);
        })
      );
      var remove = rowButton('Delete', article.title, function () {
        deleteArticle(article);
      });
      remove.classList.add('m-btn-delete');
      actions.appendChild(remove);

      row.appendChild(main);
      row.appendChild(actions);
      list.appendChild(row);
    });
  }

  function renderDocuments() {
    var list = el('manage-documents-list');
    list.textContent = '';
    el('documents-count').textContent = plural(state.documents.length, 'document', 'documents');
    if (state.documents.length === 0) {
      list.appendChild(
        make('li', 'm-empty', 'No documents yet. Choose “Upload document” to add a résumé, clip or press kit.')
      );
      return;
    }

    state.documents.forEach(function (doc) {
      var row = make('li', 'm-row');
      var main = make('div', 'm-row-main');
      var facts = [site.apDate(doc.date), doc.originalName, site.formatBytes(doc.sizeBytes)];
      if (doc.category) facts.unshift(doc.category);
      main.appendChild(make('p', 'm-row-title', doc.title));
      main.appendChild(make('p', 'm-row-meta', facts.join(' · ')));
      if (doc.description) main.appendChild(make('p', 'm-row-meta', doc.description));

      var actions = make('div', 'm-row-actions');
      var download = make('a', 'm-btn m-btn-sm m-btn-quiet', 'Download');
      download.href = site.resolveApiUrl(doc.downloadUrl);
      download.target = '_blank';
      download.rel = 'noopener';
      download.setAttribute('aria-label', 'Download: ' + doc.title);
      actions.appendChild(download);
      var remove = rowButton('Delete', doc.title, function () {
        deleteDocument(doc);
      });
      remove.classList.add('m-btn-delete');
      actions.appendChild(remove);

      row.appendChild(main);
      row.appendChild(actions);
      list.appendChild(row);
    });
  }

  async function deleteArticle(article) {
    var deleted = await ui.confirm({
      title: 'Delete this article?',
      message: '“' + article.title + '” will be removed from your site. This cannot be undone.',
      confirmLabel: 'Delete article',
      busyLabel: 'Deleting…',
      danger: true,
      action: function () {
        return apiRequest('/articles/' + encodeURIComponent(article.id), { method: 'DELETE' });
      },
    });
    if (!deleted) return;
    ui.toast('Article deleted');
    await reloadAfterChange(el('new-article-btn'));
  }

  async function deleteDocument(doc) {
    var deleted = await ui.confirm({
      title: 'Delete this document?',
      message: '“' + doc.title + '” will be removed from your site. This cannot be undone.',
      confirmLabel: 'Delete document',
      busyLabel: 'Deleting…',
      danger: true,
      action: function () {
        return apiRequest('/documents/' + encodeURIComponent(doc.id), { method: 'DELETE' });
      },
    });
    if (!deleted) return;
    ui.toast('Document deleted');
    await reloadAfterChange(el('new-document-btn'));
  }

  // --- Article preview popup ---

  function openArticleView(article) {
    viewedArticle = article;
    site.renderArticleBody(article, state.portfolio);
    el('article-view-open').href = '../story/?slug=' + encodeURIComponent(article.slug);
    ui.openDialog(el('article-view-dialog'));
    el('article-view-body').scrollTop = 0;
  }

  // --- Article text: stored HTML <-> what the owner types ---

  function asIs(text) {
    return text;
  }

  function escapeText(text) {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function escapeQuotes(text) {
    return text.replace(/"/g, '&quot;');
  }

  // Writes a rendered paragraph back out as HTML source: text plus <a href>, <em> and <strong>,
  // which is everything the renderer lets through.
  function paragraphSource(node, textSource, hrefSource) {
    var out = '';
    node.childNodes.forEach(function (child) {
      if (child.nodeType === Node.TEXT_NODE) {
        out += textSource(child.nodeValue);
        return;
      }
      var tag = child.tagName.toLowerCase();
      var open = tag === 'a' ? '<a href="' + hrefSource(child.getAttribute('href')) + '">' : '<' + tag + '>';
      out += open + paragraphSource(child, textSource, hrefSource) + '</' + tag + '>';
    });
    return out;
  }

  // Turns a stored paragraph into what goes in the text box. The server stores apostrophes, quotes
  // and "&" as codes like &#39; and adds target/rel to every link; shown as-is that is hard to read.
  // So write the text the way it was typed, but only if the browser reads that version back as the
  // very same paragraph. If it would not (the text contains something like "<b"), use the fully
  // escaped form instead, which always reads back the same.
  function paragraphForEditing(stored) {
    var rendered = site.renderParagraph(stored);
    var asTyped = paragraphSource(rendered, asIs, escapeQuotes);
    if (site.renderParagraph(asTyped).innerHTML === rendered.innerHTML) return asTyped;
    return paragraphSource(rendered, escapeText, function (href) {
      return escapeQuotes(escapeText(href));
    });
  }

  // --- Article popup (new and edit) ---

  function blankArticle() {
    return {
      id: null,
      title: '',
      dek: '',
      paragraphs: [],
      section: state.portfolio.sections[0],
      date: todayISO(),
      credit: '',
      imageAlt: '',
      authors: [state.portfolio.name],
      sourceUrl: '',
      sourceLabel: state.portfolio.publication,
      imageFileId: null,
      externalImageUrl: '',
      attachmentFileId: null,
      attachmentName: '',
      slug: '',
    };
  }

  // Fills the section list from the profile and selects one. A section the profile no longer has
  // (an older article may still use it) is added to the list, so that article keeps its section
  // unless the owner picks another.
  function fillSectionChoices(selected) {
    var select = el('art-section');
    var names = state.portfolio.sections.slice();
    if (names.indexOf(selected) === -1) names.push(selected);
    select.textContent = '';
    names.forEach(function (name) {
      var option = make('option', '', name);
      option.value = name;
      select.appendChild(option);
    });
    select.value = selected;
  }

  // The profile's sections changed or were reloaded: refresh the list, keeping the current choice.
  function refreshSectionChoices() {
    fillSectionChoices(el('art-section').value || state.portfolio.sections[0]);
  }

  function openArticleEditor(article) {
    var isNew = article.id === null;
    editor.articleId = article.id;
    editor.imageFileId = article.imageFileId;
    editor.attachmentFileId = article.attachmentFileId;
    editor.attachmentName = article.attachmentName;
    editor.visit += 1;

    el('article-dialog-title').textContent = isNew ? 'New article' : 'Edit article';
    el('art-title').value = article.title;
    el('art-dek').value = article.dek;
    el('art-paragraphs').value = article.paragraphs.map(paragraphForEditing).join('\n\n');
    fillSectionChoices(article.section);
    el('art-date').value = article.date;
    el('art-image-credit').value = article.credit;
    el('art-image-alt').value = article.imageAlt;
    el('art-authors').value = article.authors.join(', ');
    el('art-source-url').value = article.sourceUrl;
    el('art-source-label').value = article.sourceLabel;
    el('art-ext-image').value = article.externalImageUrl;
    el('art-slug').value = article.slug;
    el('art-slug-hint').textContent = isNew
      ? 'The end of the article’s link. Leave blank to make it from the headline.'
      : 'The end of the article’s link. Changing it breaks links that people have already shared.';
    el('art-more').open = false;

    ['article-error', 'art-photo-error', 'art-attach-error', 'art-import-error', 'art-import-status'].forEach(
      function (id) {
        ui.setMessage(el(id), '');
      }
    );
    showCoverPhoto();
    showAttachment();
    updateWordCount();
    refreshArticleButton();

    editor.saved = articleSnapshot();
    editor.open = true;
    ui.openDialog(el('article-dialog'));
    el('article-dialog').querySelector('.m-dialog-body').scrollTop = 0;
    if (isNew) el('art-title').focus();
  }

  // The cover is either an uploaded photo or a link to one elsewhere.
  function coverPhotoUrl() {
    if (editor.imageFileId) return fileUrl(editor.imageFileId);
    var link = el('art-ext-image').value.trim();
    return /^https?:\/\//i.test(link) ? link : '';
  }

  function showCoverPhoto() {
    var url = coverPhotoUrl();
    var preview = el('art-photo-preview');
    el('art-photo-drop').hidden = Boolean(url);
    el('art-photo-current').hidden = !url;
    el('art-photo-details').hidden = !url;
    ui.setMessage(el('art-photo-status'), '');
    if (url) preview.src = url;
    else preview.removeAttribute('src');
  }

  function showAttachment() {
    var attached = Boolean(editor.attachmentFileId);
    el('art-attach-status').textContent = attached ? editor.attachmentName : 'No file attached';
    el('art-attach-status').classList.toggle('has-file', attached);
    el('art-attach-pick-text').textContent = attached ? 'Replace' : 'Attach a file';
    el('art-clear-attach-btn').hidden = !attached;
  }

  function updateWordCount() {
    var text = el('art-paragraphs').value.replace(/<[^>]+>/g, ' ').trim();
    el('art-word-counter').textContent = plural(text ? text.split(/\s+/).length : 0, 'word', 'words');
  }

  // Saving waits for uploads: publishing mid-upload would save the article without its photo.
  function refreshArticleButton() {
    var label = editor.articleId === null ? 'Publish' : 'Save changes';
    if (editor.saving) label = 'Saving…';
    else if (editor.uploads > 0) label = 'Uploading…';
    setBusy(el('art-submit-btn'), editor.saving || editor.uploads > 0, label);
  }

  function articlePayload() {
    var authors = splitNames(el('art-authors').value);
    var slug = el('art-slug').value.trim();
    var payload = {
      title: el('art-title').value.trim(),
      section: el('art-section').value,
      date: el('art-date').value,
      dek: el('art-dek').value.replace(/\s+/g, ' ').trim(),
      paragraphs: splitParagraphs(el('art-paragraphs').value),
      authors: authors.length > 0 ? authors : [state.portfolio.name],
      sourceUrl: el('art-source-url').value.trim(),
      sourceLabel: el('art-source-label').value.trim(),
      imageFileId: editor.imageFileId,
      externalImageUrl: el('art-ext-image').value.trim(),
      imageAlt: el('art-image-alt').value.trim(),
      credit: el('art-image-credit').value.trim(),
      attachmentFileId: editor.attachmentFileId,
    };
    // A blank web address means "make one from the headline" for a new article and "keep the
    // current one" for an existing article. Sending an empty one for an existing article would
    // rename its link to "article", so leave it out.
    if (slug) payload.slug = slug;
    return payload;
  }

  function articleSnapshot() {
    return JSON.stringify(articlePayload());
  }

  // A sentence saying what closing the popup would lose, or '' when nothing would be lost.
  function articleUnsavedWork() {
    var inUse = editor.open || state.reopenAfterSignIn === 'article-dialog';
    if (!inUse || articleSnapshot() === editor.saved) return '';
    return editor.articleId === null
      ? 'This article has not been published yet.'
      : 'Your changes to this article have not been saved.';
  }

  function beginUpload() {
    editor.uploads += 1;
    refreshArticleButton();
  }

  function endUpload() {
    editor.uploads -= 1;
    refreshArticleButton();
  }

  async function onCoverPhotoChosen() {
    var input = el('art-image-file');
    var file = input.files[0];
    // Cleared so that choosing the same file again still counts as a change.
    input.value = '';
    if (!file) return;

    var visit = editor.visit;
    var localUrl = URL.createObjectURL(file);
    ui.setMessage(el('art-photo-error'), '');
    // Show the chosen photo straight away, dimmed, while it uploads.
    el('art-photo-drop').hidden = true;
    el('art-photo-current').hidden = false;
    el('art-photo-current').classList.add('is-busy');
    el('art-photo-preview').src = localUrl;
    ui.setMessage(el('art-photo-status'), 'Uploading…');
    editor.photoBusy = true;
    beginUpload();

    try {
      var uploaded = await uploadFile('image', file);
      if (editor.visit === visit) {
        editor.imageFileId = uploaded.id;
        el('art-ext-image').value = '';
      }
    } catch (err) {
      if (editor.visit === visit) ui.setMessage(el('art-photo-error'), 'The photo was not uploaded. ' + err.message);
    } finally {
      URL.revokeObjectURL(localUrl);
      editor.photoBusy = false;
      el('art-photo-current').classList.remove('is-busy');
      endUpload();
      // Shows the new photo, or goes back to the one that was there if the upload failed.
      if (editor.visit === visit) showCoverPhoto();
    }
  }

  function onCoverPhotoRemoved() {
    editor.imageFileId = null;
    el('art-ext-image').value = '';
    ui.setMessage(el('art-photo-error'), '');
    showCoverPhoto();
  }

  // Typing a link swaps out an uploaded photo: an article has one cover, from one place.
  function onPhotoLinkChanged() {
    if (el('art-ext-image').value.trim()) editor.imageFileId = null;
    ui.setMessage(el('art-photo-error'), '');
    showCoverPhoto();
  }

  function onCoverPreviewFailed() {
    if (editor.photoBusy) return;
    ui.setMessage(
      el('art-photo-status'),
      editor.imageFileId ? 'This photo is not loading right now.' : 'The photo at this link is not loading.'
    );
  }

  async function onAttachmentChosen() {
    var input = el('art-attach-file');
    var file = input.files[0];
    input.value = '';
    if (!file) return;

    var visit = editor.visit;
    ui.setMessage(el('art-attach-error'), '');
    el('art-attach-status').textContent = 'Uploading “' + file.name + '”…';
    beginUpload();
    try {
      var uploaded = await uploadFile('document', file);
      if (editor.visit === visit) {
        editor.attachmentFileId = uploaded.id;
        editor.attachmentName = uploaded.originalName;
      }
    } catch (err) {
      if (editor.visit === visit) ui.setMessage(el('art-attach-error'), 'The file was not attached. ' + err.message);
    } finally {
      endUpload();
      if (editor.visit === visit) showAttachment();
    }
  }

  function onAttachmentRemoved() {
    editor.attachmentFileId = null;
    editor.attachmentName = '';
    ui.setMessage(el('art-attach-error'), '');
    showAttachment();
  }

  // Fills the headline, summary and text from a Word, text or Markdown file.
  async function onImportChosen() {
    var input = el('art-import-file');
    var file = input.files[0];
    input.value = '';
    if (!file) return;

    ui.setMessage(el('art-import-error'), '');
    ui.setMessage(el('art-import-status'), '');
    if (el('art-paragraphs').value.trim()) {
      var replace = await ui.confirm({
        title: 'Replace the current text?',
        message: 'Importing “' + file.name + '” replaces the headline and the article text that are here now.',
        confirmLabel: 'Replace',
      });
      if (!replace) return;
    }

    var visit = editor.visit;
    var form = new FormData();
    form.append('file', file);
    ui.setMessage(el('art-import-status'), 'Reading “' + file.name + '”…');
    beginUpload();
    try {
      var imported = await apiRequest('/articles/import-preview', { method: 'POST', form: form });
      if (editor.visit !== visit) return;
      el('art-title').value = imported.title;
      if (imported.dek) el('art-dek').value = imported.dek;
      el('art-paragraphs').value = imported.paragraphs.join('\n\n');
      updateWordCount();
      ui.setMessage(el('art-import-status'), 'Imported “' + file.name + '”. Read it over before you publish.');
    } catch (err) {
      if (editor.visit !== visit) return;
      ui.setMessage(el('art-import-status'), '');
      ui.setMessage(el('art-import-error'), 'Nothing was imported. ' + err.message);
    } finally {
      endUpload();
    }
  }

  async function onArticleSubmit(ev) {
    ev.preventDefault();
    if (editor.saving || editor.uploads > 0) return;

    var isNew = editor.articleId === null;
    ui.setMessage(el('article-error'), '');
    editor.saving = true;
    refreshArticleButton();
    try {
      if (isNew) {
        await apiRequest('/articles', { method: 'POST', json: articlePayload() });
      } else {
        await apiRequest('/articles/' + encodeURIComponent(editor.articleId), {
          method: 'PATCH',
          json: articlePayload(),
        });
      }
    } catch (err) {
      ui.setMessage(el('article-error'), err.message);
      return;
    } finally {
      editor.saving = false;
      refreshArticleButton();
    }

    ui.closeDialog(el('article-dialog'));
    ui.toast(isNew ? 'Article published' : 'Changes saved');
    await reloadAfterChange(el('new-article-btn'));
  }

  // Enter in a one-line field would otherwise submit the form, publishing an article that is
  // still being written. Publishing takes a deliberate press of the button.
  function onArticleKeydown(ev) {
    if (ev.key === 'Enter' && ev.target.matches('input:not([type="file"])')) ev.preventDefault();
  }

  // --- Document upload popup ---

  function documentSnapshot() {
    var file = el('doc-file').files[0];
    return JSON.stringify([
      file ? file.name : '',
      el('doc-title').value,
      el('doc-category').value,
      el('doc-date').value,
      el('doc-description').value,
    ]);
  }

  function documentUnsavedWork() {
    var inUse = upload.open || state.reopenAfterSignIn === 'document-dialog';
    if (!inUse || documentSnapshot() === upload.saved) return '';
    return 'This document has not been uploaded yet.';
  }

  function showChosenDocument() {
    var file = el('doc-file').files[0];
    var hint = el('doc-drop-hint');
    el('doc-drop').classList.toggle('has-file', Boolean(file));
    el('doc-drop-main').textContent = file ? file.name : 'Choose a file';
    hint.textContent = file
      ? site.formatBytes(file.size) + ' · Choose a different file'
      : hint.getAttribute('data-empty-text');
  }

  function openDocumentDialog() {
    el('document-form').reset();
    el('doc-date').value = todayISO();
    ui.setMessage(el('doc-file-error'), '');
    ui.setMessage(el('document-error'), '');
    setBusy(el('doc-submit-btn'), false, 'Upload');
    showChosenDocument();
    upload.suggestedTitle = '';
    upload.saved = documentSnapshot();
    upload.open = true;
    ui.openDialog(el('document-dialog'));
  }

  // Suggests a title from the file name, unless the owner has typed their own.
  function onDocumentChosen() {
    var file = el('doc-file').files[0];
    var title = el('doc-title');
    ui.setMessage(el('doc-file-error'), '');
    showChosenDocument();
    if (!file) return;
    if (title.value.trim() !== '' && title.value !== upload.suggestedTitle) return;
    upload.suggestedTitle = file.name
      .replace(/\.[^.]+$/, '')
      .replace(/[_-]+/g, ' ')
      .trim();
    title.value = upload.suggestedTitle;
  }

  async function onDocumentSubmit(ev) {
    ev.preventDefault();
    if (upload.saving) return;

    var file = el('doc-file').files[0];
    ui.setMessage(el('document-error'), '');
    if (!file) {
      ui.setMessage(el('doc-file-error'), 'Choose a file to upload.');
      return;
    }

    var form = new FormData();
    form.append('file', file);
    form.append('title', el('doc-title').value.trim());
    form.append('category', el('doc-category').value.trim());
    form.append('date', el('doc-date').value);
    form.append('description', el('doc-description').value.trim());

    var button = el('doc-submit-btn');
    upload.saving = true;
    setBusy(button, true, 'Uploading…');
    try {
      await apiRequest('/documents', { method: 'POST', form: form });
    } catch (err) {
      ui.setMessage(el('document-error'), err.message);
      return;
    } finally {
      upload.saving = false;
      setBusy(button, false, 'Upload');
    }

    ui.closeDialog(el('document-dialog'));
    ui.toast('Document uploaded');
    await reloadAfterChange(el('new-document-btn'));
  }

  // --- What manage.js calls ---

  // Shows the articles and documents that are in state, and the sections articles can be filed under.
  function render() {
    refreshSectionChoices();
    renderArticles();
    renderDocuments();
  }

  function unsavedWork() {
    return articleUnsavedWork() || documentUnsavedWork();
  }

  // The id of the article or upload popup if one is open, otherwise null.
  function openFormPopup() {
    if (el('article-dialog').open) return 'article-dialog';
    if (el('document-dialog').open) return 'document-dialog';
    return null;
  }

  // Puts a popup back, still filled in, after the owner had to sign in again.
  function reopenPopup(id) {
    if (id === 'article-dialog') {
      editor.open = true;
      ui.setMessage(el('article-error'), 'You are signed in again. Nothing was saved yet, so save once more.');
    } else {
      upload.open = true;
      ui.setMessage(el('document-error'), 'You are signed in again. Nothing was uploaded yet, so upload once more.');
    }
    ui.openDialog(el(id));
  }

  function wire() {
    // The picker's hint line gets replaced with the chosen file's details; keep its starting text.
    el('doc-drop-hint').setAttribute('data-empty-text', el('doc-drop-hint').textContent.trim());

    ui.setUpDialog(el('article-view-dialog'), { closeOnBackdrop: true });
    ui.setUpDialog(el('article-dialog'), {
      unsavedWork: articleUnsavedWork,
      isBusy: function () {
        return editor.saving;
      },
      onClosed: function () {
        editor.open = false;
      },
    });
    el('new-article-btn').addEventListener('click', function () {
      openArticleEditor(blankArticle());
    });
    el('article-view-edit-btn').addEventListener('click', function () {
      ui.closeDialog(el('article-view-dialog'));
      openArticleEditor(viewedArticle);
    });
    el('article-form').addEventListener('submit', onArticleSubmit);
    el('article-form').addEventListener('keydown', onArticleKeydown);
    // A field that fails the browser's check may sit inside the folded "More options".
    el('article-form').addEventListener(
      'invalid',
      function (ev) {
        if (el('art-more').contains(ev.target)) el('art-more').open = true;
      },
      true
    );
    el('art-paragraphs').addEventListener('input', updateWordCount);
    el('art-import-file').addEventListener('change', onImportChosen);
    el('art-image-file').addEventListener('change', onCoverPhotoChosen);
    el('art-replace-image-btn').addEventListener('click', function () {
      el('art-image-file').click();
    });
    el('art-clear-image-btn').addEventListener('click', onCoverPhotoRemoved);
    el('art-ext-image').addEventListener('change', onPhotoLinkChanged);
    el('art-photo-preview').addEventListener('error', onCoverPreviewFailed);
    el('art-attach-file').addEventListener('change', onAttachmentChosen);
    el('art-clear-attach-btn').addEventListener('click', onAttachmentRemoved);
    ui.acceptDroppedFile(el('art-photo-drop'), el('art-image-file'));

    ui.setUpDialog(el('document-dialog'), {
      unsavedWork: documentUnsavedWork,
      isBusy: function () {
        return upload.saving;
      },
      onClosed: function () {
        upload.open = false;
      },
    });
    el('new-document-btn').addEventListener('click', openDocumentDialog);
    el('document-form').addEventListener('submit', onDocumentSubmit);
    el('doc-file').addEventListener('change', onDocumentChosen);
    ui.acceptDroppedFile(el('doc-drop'), el('doc-file'));
  }

  manage.content = {
    render: render,
    unsavedWork: unsavedWork,
    openFormPopup: openFormPopup,
    reopenPopup: reopenPopup,
    wire: wire,
  };
})();
