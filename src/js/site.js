// Navigation and small progressive enhancements. Everything works without this file.
(function () {
  'use strict';
  var header = document.querySelector('.site-header');
  var nav = document.querySelector('.site-nav');
  var toggle = nav && nav.querySelector('.nav-toggle');
  var menu = nav && nav.querySelector('.nav-menu');

  if (header) {
    // The header's own minimum height is this property, so each measurement is taken against the stylesheet's
    // value: taken on top of the last measurement, it could only ever grow. While the front page shows, the
    // header is hidden with the site and has no height to measure, so the last measurement stays: the bar
    // across the top of the front page is sized by it too.
    var setHeaderHeight = function () {
      if (!header.offsetHeight) return;
      var rootStyle = document.documentElement.style;
      rootStyle.removeProperty('--header-h');
      rootStyle.setProperty('--header-h', header.offsetHeight + 'px');
    };
    setHeaderHeight();
    window.addEventListener('resize', setHeaderHeight);
  }

  if (toggle && menu) {
    var text = toggle.querySelector('.nav-toggle-text');
    var setOpen = function (open) {
      nav.classList.toggle('is-open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      if (text) text.textContent = open ? 'Close' : 'Menu';
    };
    toggle.addEventListener('click', function () { setOpen(!nav.classList.contains('is-open')); });
    menu.addEventListener('click', function (e) { if (e.target.closest('a')) setOpen(false); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('is-open')) { setOpen(false); toggle.focus(); }
    });
    document.addEventListener('click', function (e) {
      if (nav.classList.contains('is-open') && !header.contains(e.target)) setOpen(false);
    });
    var mq = window.matchMedia('(min-width: 768px)');
    (mq.addEventListener ? mq.addEventListener.bind(mq, 'change') : mq.addListener.bind(mq))(function () { setOpen(false); });
  }

  // Keep keyboard focus in step with same-page anchor navigation.
  document.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#"]');
    if (!a) return;
    var id = a.getAttribute('href').slice(1);
    var target = id && document.getElementById(id);
    if (!target) return;
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  });
})();

// Front page → site. The front page shows the programs, each one a link into the site, with the
// invitation's envelope as a small control in the lower right-hand corner (Rob, 17 Dec 2026). In the site
// the invitation is docked bottom-left and re-opens in a dialog. The front page and the site are two
// entries in the browser's history: Back returns to the programs and a reload stays where the guest was.
// Keyboard operable, and static under reduced motion (PRD HOME-03). Without JavaScript the programs sit
// above the site and the invitation at the top of the page.
(function () {
  'use strict';
  var card = document.getElementById('invitation-card');
  var entry = document.getElementById('entry');
  var site = document.getElementById('site');
  var keepsake = document.getElementById('keepsake');
  var dialog = document.getElementById('invitation-dialog');
  var envelope = document.getElementById('envelope');
  if (!card || !entry || !site || !keepsake || !dialog || !envelope) return;

  var slots = {
    envelope: document.getElementById('envelope-slot'),
    keepsake: document.getElementById('keepsake-slot'),
    dialog: document.getElementById('dialog-slot'),
    inline: document.getElementById('invitation'),
  };
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var motion = function () { return !reduceMotion.matches; };
  var state = 'inline';
  var busy = false;

  function afterTransition(el, prop, ms, cb) {
    if (!motion()) { cb(); return; }
    var done = false;
    var finish = function () { if (done) return; done = true; el.removeEventListener('transitionend', onEnd); cb(); };
    var onEnd = function (e) { if (e.target === el && (!prop || e.propertyName === prop)) finish(); };
    el.addEventListener('transitionend', onEnd);
    setTimeout(finish, ms + 80);
  }

  function settleCard() {
    card.style.transition = '';
    card.style.transform = '';
    card.style.transformOrigin = '';
    card.classList.remove('card-moving');
    document.body.classList.remove('is-animating');
  }

  // Move the card to a new parent, animating from its old screen position (FLIP).
  var flipToken = 0; // a newer move supersedes an unfinished one
  function flipMove(newParent, cb) {
    var token = ++flipToken;
    var first = card.getBoundingClientRect();
    var wasHidden = isHidden(card);
    newParent.appendChild(card);
    card.style.transition = 'none'; // a glide still under way is measured from where it had got to
    card.style.transform = '';
    // No glide to or from a place the guest cannot see (the keepsake is parked out of view on phones).
    if (!motion() || first.width === 0 || wasHidden || isHidden(card)) { settleCard(); if (cb) cb(); return; }
    var last = card.getBoundingClientRect();
    var parentScale = newParent.offsetWidth ? newParent.getBoundingClientRect().width / newParent.offsetWidth : 1;
    var sx = first.width / last.width;
    var dx = (first.left - last.left) / parentScale;
    var dy = (first.top - last.top) / parentScale;
    document.body.classList.add('is-animating');
    card.classList.add('card-moving');
    card.style.transition = 'none';
    card.style.transformOrigin = 'top left';
    card.style.transform = 'translate(' + dx + 'px, ' + dy + 'px) scale(' + sx + ')';
    card.getBoundingClientRect();
    requestAnimationFrame(function () {
      if (token !== flipToken) return;
      card.style.transition = 'transform 0.75s cubic-bezier(0.2, 0.7, 0.2, 1)';
      card.style.transform = '';
      afterTransition(card, 'transform', 750, function () {
        if (token !== flipToken) return;
        settleCard();
        if (cb) cb();
      });
    });
  }

  function isHidden(el) { return getComputedStyle(el).visibility === 'hidden'; }
  function isShown(el) { return !!el && document.contains(el) && el.getClientRects().length > 0 && !isHidden(el); }

  // The keepsake floats in the left gutter (review P2 #6). Below 1256px the gutter is too narrow and the
  // stylesheet parks it out of view ("Invitation" is in the menu instead); above that it is sized to the
  // gutter so it never covers the text column: 110px wide from about 1300px, smaller just above 1256px.
  var contentRef = document.querySelector('#main .section .container');
  var keepsakeTarget = 110;
  function updateKeepsakeTarget() {
    var room = 110;
    if (contentRef && contentRef.getClientRects().length) {
      room = Math.floor(contentRef.getBoundingClientRect().left + (parseFloat(getComputedStyle(contentRef).paddingLeft) || 0) - 24);
    }
    keepsakeTarget = Math.max(64, Math.min(110, room));
    keepsake.classList.toggle('is-compact', keepsakeTarget < 100);
  }

  function sizeKeepsake() {
    updateKeepsakeTarget();
    var scale = slots.keepsake;
    var width = scale.offsetWidth;
    var height = card.offsetHeight;
    if (!width || !height) return;
    var k = Math.min(keepsakeTarget / width, (keepsakeTarget * 160 / 110) / height);
    scale.style.transform = 'scale(' + k + ')';
    keepsake.style.width = Math.round(width * k) + 'px';
    keepsake.style.height = Math.round(height * k) + 'px';
  }

  // Lay the card out at its page width inside the envelope, scaled so it sits behind the
  // pocket and rises to show its upper part when the flap opens.
  function sizeEnvelopeCard() {
    var lift = slots.envelope;
    var W = envelope.offsetWidth;
    var H = envelope.offsetHeight;
    if (!W || !lift.offsetWidth) return;
    var k = (0.58 * W) / lift.offsetWidth;
    lift.style.setProperty('--lift-scale', k.toFixed(4));
    lift.style.setProperty('--lift-rise', '-' + Math.round(1.1 * H) + 'px');
    lift.style.top = Math.round(0.7 * H + 0.6 * H) + 'px';
  }

  var skipLink = document.querySelector('.skip-link');
  function setState(next) {
    state = next;
    document.body.setAttribute('data-entry-state', next);
    // While the site is hidden, the global skip link enters the site instead of pointing at hidden content.
    if (skipLink) { if (next === 'landing') skipLink.setAttribute('data-action', 'enter'); else skipLink.removeAttribute('data-action'); }
  }

  function showSite() {
    site.hidden = false;
    site.removeAttribute('inert');
    document.body.classList.remove('is-entry');
    slots.inline.classList.add('is-empty');
  }

  function focusHero() {
    var h = document.getElementById('hero-title');
    if (h) { if (!h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }

  // The stylesheet scrolls smoothly; a change of view starts at the top at once.
  function jumpToTop() {
    var root = document.documentElement;
    root.style.scrollBehavior = 'auto';
    window.scrollTo(0, 0);
    root.style.scrollBehavior = '';
  }

  function showLanding() {
    document.body.classList.add('is-entry');
    site.hidden = true;
    site.setAttribute('inert', '');
    slots.inline.classList.add('is-empty');
    keepsake.hidden = true;
    card.setAttribute('aria-hidden', 'true'); // the envelope is decoration inside its link
    slots.envelope.appendChild(card);
    entry.hidden = false;
    setState('landing');
    sizeEnvelopeCard();
  }

  function startSite() {
    showSite();
    keepsake.hidden = false;
    card.setAttribute('aria-hidden', 'true');
    slots.keepsake.appendChild(card);
    setState('site');
    sizeKeepsake();
  }

  // The site fades in; the invitation glides from the envelope to its place bottom-left where that is in view.
  function arrive() {
    if (!motion()) return;
    var done = function () { site.classList.remove('is-arriving'); site.removeEventListener('animationend', onEnd); };
    var onEnd = function (e) { if (e.target === site) done(); };
    site.classList.add('is-arriving');
    site.addEventListener('animationend', onEnd);
    setTimeout(done, 700);
  }

  // Each view is an entry in the browser's history. Entering adds one for the site, so Back returns to the
  // front page; an entry that has shown the site is marked, so a reload or a return to it shows the site again.
  function historyState() { try { return window.history.state; } catch (e) { return null; } }
  function markEntry(push) {
    try {
      if (push) window.history.pushState({ rn: 'site' }, '');
      else if (!historyState() || historyState().rn !== 'site') window.history.replaceState({ rn: 'site' }, '');
    } catch (e) { /* the view still changes; only Back and reload lose their place */ }
  }

  function enterSite(push) {
    if (busy || state !== 'landing') return;
    markEntry(push);
    showSite();
    keepsake.hidden = false;
    sizeKeepsake();
    flipMove(slots.keepsake, sizeKeepsake);
    entry.hidden = true;
    setState('site');
    arrive();
    jumpToTop();
    focusHero();
  }

  // The dialog doubles as the invitation viewer (review P2 #3): "Enlarge text" (or a tap on the card)
  // lays the card out at up to the artwork's native 1122px width, so its live text reads at about
  // 17-28px; the slot scrolls in both directions to pan. The artwork itself is never altered.
  var zoomBtn = dialog.querySelector('[data-action="zoom-invitation"]');
  var dialogOpener = null;

  function setZoom(on, point) {
    var before = card.getBoundingClientRect();
    var fx = point && before.width ? (point.x - before.left) / before.width : 0.5;
    var fy = point && before.height ? (point.y - before.top) / before.height : 0;
    dialog.classList.toggle('is-zoomed', on);
    if (zoomBtn) zoomBtn.textContent = on ? 'Fit to screen' : 'Enlarge text';
    var slot = slots.dialog;
    if (!on) { slot.scrollLeft = 0; return; }
    // Keep the tapped point (or the card's centre line) where it was on screen.
    var after = card.getBoundingClientRect();
    slot.scrollLeft += (after.left + fx * after.width) - (point ? point.x : window.innerWidth / 2);
    if (point) slot.scrollTop += (after.top + fy * after.height) - point.y;
  }

  function shutDialog() {
    if (dialog.open && typeof dialog.close === 'function') dialog.close(); else dialog.removeAttribute('open');
    setZoom(false);
  }

  function openDialog() {
    if (busy || state !== 'site') return;
    busy = true;
    dialogOpener = document.activeElement;
    card.removeAttribute('aria-hidden');
    setZoom(false);
    if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
    flipMove(slots.dialog, function () {
      busy = false;
      setState('dialog');
      var close = dialog.querySelector('[data-action="close-invitation"]');
      if (close) close.focus();
    });
  }

  function closeDialog() {
    if (busy || state !== 'dialog') return;
    busy = true;
    card.setAttribute('aria-hidden', 'true');
    flipMove(slots.keepsake, function () {
      shutDialog();
      busy = false;
      setState('site');
      sizeKeepsake();
      returnFocus(dialogOpener);
    });
  }

  // Focus goes back to whatever opened the dialog if it is still visible; otherwise to the keepsake, then
  // (on phones, where it is parked) the menu button, then the hero heading.
  function returnFocus(el) {
    var candidates = [el, keepsake.querySelector('.keepsake-btn'), document.querySelector('.nav-toggle'), document.getElementById('hero-title')];
    for (var i = 0; i < candidates.length; i++) {
      var c = candidates[i];
      if (c && c !== document.body && isShown(c)) {
        if (c.id === 'hero-title' && !c.hasAttribute('tabindex')) c.setAttribute('tabindex', '-1');
        c.focus();
        return;
      }
    }
  }

  // Which view this history entry shows: the site for an entry that has shown it, for a deep link and on the
  // /celebration route; otherwise the front page. /?envelope=1 opens the front page wherever it is used.
  var params = new URLSearchParams(window.location.search);
  function hashTarget() {
    var hash = window.location.hash;
    return hash && hash.length > 1 ? document.getElementById(hash.slice(1)) : null;
  }
  function wantedView() {
    var marked = historyState();
    if (marked && marked.rn === 'site') return 'site';
    if (params.get('envelope') === '1') return 'landing';
    return document.body.getAttribute('data-start') === 'site' || hashTarget() ? 'site' : 'landing';
  }
  function followHash() {
    var target = hashTarget();
    if (window.location.hash === '#invitation') setTimeout(openDialog, 0);
    else if (target) target.scrollIntoView();
  }

  // Back, Forward and a typed fragment move between entries of this page. Only an entry without a fragment
  // goes back to the front page: a fragment that names nothing leaves the guest in the site.
  function syncView() {
    var want = wantedView();
    if (want === 'landing' && state !== 'landing' && window.location.hash.length > 1) want = 'site';
    if (want === 'landing') {
      if (state === 'landing') return;
      flipToken++;
      settleCard();
      shutDialog();
      busy = false;
      showLanding();
      return;
    }
    if (state === 'landing') { enterSite(false); followHash(); }
    else markEntry(false);
  }

  // With the script running, the level-one heading is the front page's or the hero's, never the card's.
  var namesHeading = document.getElementById('invitation-title');
  if (namesHeading) { namesHeading.setAttribute('role', 'heading'); namesHeading.setAttribute('aria-level', '2'); }
  // The front page is the page's main content while it shows; the site's own <main> is hidden with the site.
  entry.setAttribute('role', 'main');

  if (wantedView() === 'site') {
    startSite();
    markEntry(false);
    followHash();
  } else {
    showLanding();
  }

  document.addEventListener('click', function (e) {
    var enter = e.target.closest('[data-action="enter"]');
    if (enter) {
      // A modified click on a link is the browser's: a new tab opens on the site.
      if (enter.tagName === 'A' && (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)) return;
      e.preventDefault();
      enterSite(true);
      return;
    }
    var inv = e.target.closest('a[href="#invitation"], a[href$="#invitation"]');
    if (inv && state === 'site') { e.preventDefault(); openDialog(); return; }
    var t = e.target.closest('[data-action], #invitation-card');
    if (!t) return;
    if (t.id === 'invitation-card') { if (state === 'dialog' && !busy) setZoom(!dialog.classList.contains('is-zoomed'), { x: e.clientX, y: e.clientY }); return; }
    var action = t.getAttribute('data-action');
    if (action === 'view-invitation') openDialog();
    else if (action === 'zoom-invitation') { if (!busy) setZoom(!dialog.classList.contains('is-zoomed')); }
    else if (action === 'close-invitation') closeDialog();
  });
  dialog.addEventListener('cancel', function (e) { e.preventDefault(); closeDialog(); });
  dialog.addEventListener('click', function (e) { if (e.target === dialog) closeDialog(); });
  window.addEventListener('popstate', syncView);
  window.addEventListener('hashchange', syncView);
  window.addEventListener('resize', function () { if (state === 'site') sizeKeepsake(); if (state === 'landing') sizeEnvelopeCard(); });
})();
