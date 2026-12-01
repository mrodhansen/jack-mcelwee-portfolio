// Popups, confirmations and short status messages for the management page (assets/manage.js).
// Nothing in here knows about portfolios; it only drives the <dialog> elements and the toast area
// that build.py puts on manage/index.html.
(function () {
  'use strict';

  var TOAST_MS = 4500;

  // Ids of popups that are being closed on purpose: the work was saved, or the owner chose to drop it.
  var closingOnPurpose = {};

  // What to call when a popup has closed, by popup id (the onClosed option of setUpDialog).
  var afterClose = {};

  // The confirmation popup's current question, or null when it is not showing.
  var question = null;

  function el(id) {
    var node = document.getElementById(id);
    if (!node) throw new Error('The management page is missing #' + id);
    return node;
  }

  // Shows text in a status or error line, or hides the line when there is nothing to say.
  function setMessage(node, message) {
    node.textContent = message || '';
    node.hidden = !message;
  }

  // A short note at the bottom of the window that goes away by itself.
  function toast(message) {
    var note = document.createElement('p');
    note.className = 'm-toast';
    note.textContent = message;
    el('toasts').appendChild(note);
    setTimeout(function () {
      note.remove();
    }, TOAST_MS);
  }

  function openDialog(dialog) {
    if (!dialog.open) dialog.showModal();
  }

  // Closes without asking: the work was saved, or the owner already agreed to drop it.
  function closeDialog(dialog) {
    if (!dialog.open) return;
    closingOnPurpose[dialog.id] = true;
    dialog.close();
    // Told right away rather than from the "close" event, which the browser sends a moment later.
    if (afterClose[dialog.id]) afterClose[dialog.id]();
  }

  // Connects a popup's close button, Cancel button and Esc key.
  // options.unsavedWork: returns a sentence describing what would be lost, or '' if nothing would.
  // options.isBusy: returns true while the popup is saving; it cannot be closed until that ends.
  // options.onClosed: called when the popup has closed for good.
  // options.closeOnBackdrop: clicking the dimmed page behind the popup closes it too. Leave it off
  // for popups with a form, so a stray click cannot throw away typing.
  function setUpDialog(dialog, options) {
    var opts = options || {};
    afterClose[dialog.id] = opts.onClosed;

    function isBusy() {
      return Boolean(opts.isBusy) && opts.isBusy();
    }

    async function requestClose() {
      if (isBusy()) return;
      var loss = opts.unsavedWork ? opts.unsavedWork() : '';
      if (loss) {
        var discard = await confirm({
          title: 'Discard your changes?',
          message: loss,
          confirmLabel: 'Discard',
          cancelLabel: 'Keep editing',
          danger: true,
        });
        if (!discard) return;
      }
      closeDialog(dialog);
    }

    // Esc. When Esc is pressed again without a click or typing in between, browsers shut the
    // popup no matter what the page says (the event is then not cancelable). Asking a question at
    // that point would leave it stranded, so that case is left to the close handler below.
    dialog.addEventListener('cancel', function (ev) {
      if (!ev.cancelable) return;
      ev.preventDefault();
      requestClose();
    });

    dialog.querySelectorAll('[data-dialog-close]').forEach(function (button) {
      button.addEventListener('click', requestClose);
    });

    if (opts.closeOnBackdrop) closeOnBackdropClick(dialog, requestClose);

    // The browser shut the popup by itself. If that would lose typing or hide a save in progress,
    // put it straight back with everything still in it. Any question that was showing goes away
    // first, so it cannot end up hidden underneath.
    dialog.addEventListener('close', function () {
      var onPurpose = closingOnPurpose[dialog.id];
      closingOnPurpose[dialog.id] = false;
      // Closed by closeDialog (already dealt with), or opened again before this event arrived.
      if (onPurpose || dialog.open) return;
      if (isBusy() || (opts.unsavedWork && opts.unsavedWork())) {
        if (question && !question.busy) answer(false);
        dialog.showModal();
        return;
      }
      if (opts.onClosed) opts.onClosed();
    });
  }

  // A click counts as "outside" only when it both starts and ends on the dimmed page, so dragging
  // to select text and letting go outside the popup does not close it.
  function closeOnBackdropClick(dialog, close) {
    var pressedOutside = false;
    dialog.addEventListener('mousedown', function (ev) {
      pressedOutside = ev.target === dialog;
    });
    dialog.addEventListener('click', function (ev) {
      if (pressedOutside && ev.target === dialog) close();
      pressedOutside = false;
    });
  }

  // Asks the owner to confirm something and resolves true if they agree.
  // options: title, message, confirmLabel, cancelLabel (default "Cancel"), danger (red button).
  // options.action, when given, is an async function run after they agree. The popup stays open
  // while it runs (showing options.busyLabel); if it fails, the error is shown in the popup and
  // they can try again or cancel.
  function confirm(options) {
    if (question) answer(false);
    var dialog = el('confirm-dialog');
    var okButton = el('confirm-ok-btn');
    var cancelButton = el('confirm-cancel-btn');

    el('confirm-title').textContent = options.title;
    el('confirm-message').textContent = options.message;
    setMessage(el('confirm-error'), '');
    okButton.textContent = options.confirmLabel;
    okButton.className = 'm-btn ' + (options.danger ? 'm-btn-danger' : 'm-btn-primary');
    okButton.disabled = false;
    cancelButton.textContent = options.cancelLabel || 'Cancel';
    cancelButton.disabled = false;

    return new Promise(function (resolve) {
      question = { resolve: resolve, options: options, busy: false };
      dialog.showModal();
      // Enter must not trigger something destructive, so those questions start on Cancel.
      (options.danger ? cancelButton : okButton).focus();
    });
  }

  function answer(agreed) {
    var asked = question;
    question = null;
    closeDialog(el('confirm-dialog'));
    if (asked) asked.resolve(agreed);
  }

  async function onConfirmClicked() {
    var asked = question;
    if (!asked || asked.busy) return;
    if (!asked.options.action) {
      answer(true);
      return;
    }

    var okButton = el('confirm-ok-btn');
    var cancelButton = el('confirm-cancel-btn');
    asked.busy = true;
    okButton.disabled = true;
    cancelButton.disabled = true;
    okButton.textContent = asked.options.busyLabel || 'Working…';
    setMessage(el('confirm-error'), '');

    try {
      await asked.options.action();
    } catch (err) {
      // The popup may have been dismissed meanwhile (for example the sign-in ran out).
      if (question !== asked) return;
      asked.busy = false;
      okButton.disabled = false;
      cancelButton.disabled = false;
      okButton.textContent = asked.options.confirmLabel;
      setMessage(el('confirm-error'), err.message);
      return;
    }
    if (question === asked) answer(true);
  }

  function setUpConfirmDialog() {
    var dialog = el('confirm-dialog');

    function cancel() {
      if (question && !question.busy) answer(false);
    }

    el('confirm-ok-btn').addEventListener('click', onConfirmClicked);
    el('confirm-cancel-btn').addEventListener('click', cancel);
    closeOnBackdropClick(dialog, cancel);
    dialog.addEventListener('cancel', function (ev) {
      ev.preventDefault();
      cancel();
    });
    dialog.addEventListener('close', function () {
      var onPurpose = closingOnPurpose[dialog.id];
      closingOnPurpose[dialog.id] = false;
      if (onPurpose || !question) return;
      // Forced shut by the browser. Mid-action the outcome is still unknown, so show it again.
      if (question.busy) dialog.showModal();
      else answer(false);
    });
  }

  // Closes every popup without asking and without clearing its form. Used when the sign-in runs
  // out, so the sign-in form is reachable; the page reopens the popup afterwards.
  function dismissAll() {
    if (question) answer(false);
    document.querySelectorAll('dialog[open]').forEach(closeDialog);
  }

  // Lets a file be dragged onto a picker area. It lands in the area's own file input, exactly as
  // if it had been chosen there.
  function acceptDroppedFile(zone, input) {
    ['dragenter', 'dragover'].forEach(function (type) {
      zone.addEventListener(type, function (ev) {
        ev.preventDefault();
        zone.classList.add('is-dragover');
      });
    });
    ['dragleave', 'drop'].forEach(function (type) {
      zone.addEventListener(type, function () {
        zone.classList.remove('is-dragover');
      });
    });
    zone.addEventListener('drop', function (ev) {
      ev.preventDefault();
      var dropped = ev.dataTransfer && ev.dataTransfer.files;
      if (!dropped || dropped.length === 0) return;
      var one = new DataTransfer();
      one.items.add(dropped[0]);
      input.files = one.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  function isFileDrag(ev) {
    return Boolean(ev.dataTransfer) && Array.prototype.indexOf.call(ev.dataTransfer.types, 'Files') !== -1;
  }

  // A file dropped beside a picker would otherwise make the browser open it and leave this page.
  ['dragover', 'drop'].forEach(function (type) {
    window.addEventListener(type, function (ev) {
      if (isFileDrag(ev)) ev.preventDefault();
    });
  });

  document.addEventListener('DOMContentLoaded', setUpConfirmDialog);

  window.ManageUI = {
    el: el,
    setMessage: setMessage,
    toast: toast,
    confirm: confirm,
    setUpDialog: setUpDialog,
    openDialog: openDialog,
    closeDialog: closeDialog,
    dismissAll: dismissAll,
    acceptDroppedFile: acceptDroppedFile,
  };
})();
