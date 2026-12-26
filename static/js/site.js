/* ==========================================================================
   Site behaviour: navigation, mobile menu, hero slideshow, featured track,
   malai preview list, enquiry form (opens WhatsApp), floating actions.
   ========================================================================== */
(function () {
  'use strict';
  var UMA = window.UMA;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  /* ---- Navigation: transparent -> compact frosted bar on scroll ---------- */
  function initNav() {
    var nav = $('.nav');
    if (!nav) return;
    var fab = $('.wa-fab');
    var bar = $('.action-bar');
    var hero = $('.hero, .banner');
    var onScroll = function () {
      var y = window.scrollY;
      nav.classList.toggle('is-scrolled', y > 40);
      var past = !hero || y > hero.offsetHeight * 0.6;
      if (fab) fab.classList.toggle('is-visible', past);
      if (bar) bar.classList.toggle('is-visible', y > 120);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ---- Mobile menu --------------------------------------------------------- */
  function initMenu() {
    var toggle = $('.nav__toggle');
    var menu = $('#mobile-menu');
    var nav = $('.nav');
    if (!toggle || !menu) return;
    $$('.m-menu__links a', menu).forEach(function (a, i) { a.style.setProperty('--i', i); });
    var lastFocus = null;
    function setOpen(open) {
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      menu.classList.toggle('is-open', open);
      menu.setAttribute('aria-hidden', String(!open));
      nav.classList.toggle('menu-open', open);
      document.documentElement.classList.toggle('is-locked', open);
      if (open) {
        lastFocus = document.activeElement;
        setTimeout(function () { var f = $('a', menu); if (f) f.focus({ preventScroll: true }); }, 350);
      } else if (lastFocus && document.activeElement && menu.contains(document.activeElement)) {
        toggle.focus({ preventScroll: true });
      }
    }
    toggle.addEventListener('click', function () { setOpen(toggle.getAttribute('aria-expanded') !== 'true'); });
    $$('a', menu).forEach(function (a) { a.addEventListener('click', function () { setOpen(false); }); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && menu.classList.contains('is-open')) setOpen(false);
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth >= 1100 && menu.classList.contains('is-open')) setOpen(false);
    });
  }

  /* ---- Highlight the nav link of the section in view (home page) -------- */
  function initActiveLinks() {
    var links = $$('.nav__links a[href^="#"]');
    if (!links.length || !('IntersectionObserver' in window)) return;
    var map = {};
    links.forEach(function (a) { map[a.getAttribute('href').slice(1)] = a; });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var a = map[e.target.id];
        if (!a) return;
        if (e.isIntersecting) {
          links.forEach(function (l) { l.removeAttribute('aria-current'); });
          a.setAttribute('aria-current', 'true');
        }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(map).forEach(function (id) { var s = document.getElementById(id); if (s) io.observe(s); });
  }

  /* ---- Hero: entrance + cinematic slideshow -------------------------------- */
  function initHero() {
    var hero = $('.hero');
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { document.documentElement.classList.add('is-entered'); });
    });
    if (!hero) return;

    var slides = $$('.hero__slide', hero);
    var dots = $$('.hero__dot', hero);
    var countEl = $('.hero__count b', hero);
    var caption = $('.hero__caption', hero);
    var interval = parseFloat(getComputedStyle(hero).getPropertyValue('--hero-interval')) * 1000 || 6500;
    var index = 0;
    var timer = null;
    var paused = false;

    function load(slide) {
      var img = $('img', slide);
      if (img && img.dataset.src) {
        if (img.dataset.srcset) img.srcset = img.dataset.srcset;
        img.src = img.dataset.src;
        delete img.dataset.src;
        delete img.dataset.srcset;
      }
    }
    function show(i) {
      var prev = index;
      index = (i + slides.length) % slides.length;
      load(slides[index]);
      load(slides[(index + 1) % slides.length]);
      slides.forEach(function (s, k) {
        s.classList.toggle('is-active', k === index);
        s.setAttribute('aria-hidden', String(k !== index));
      });
      dots.forEach(function (d, k) {
        d.classList.remove('is-active');
        d.setAttribute('aria-current', String(k === index));
      });
      if (dots[index]) { void dots[index].offsetWidth; dots[index].classList.add('is-active'); }
      if (countEl) countEl.textContent = String(index + 1).padStart(2, '0');
      if (caption) caption.textContent = slides[index].dataset.caption || '';
      if (prev !== index) restart();
    }
    function restart() {
      clearTimeout(timer);
      if (UMA.reducedMotion || paused) return;
      timer = setTimeout(function () { show(index + 1); }, interval);
    }
    function pause(p) {
      paused = p;
      hero.classList.toggle('is-paused', p);
      if (p) clearTimeout(timer); else restart();
    }

    $('.hero__prev', hero) && $('.hero__prev', hero).addEventListener('click', function () { show(index - 1); });
    $('.hero__next', hero) && $('.hero__next', hero).addEventListener('click', function () { show(index + 1); });
    dots.forEach(function (d, k) { d.addEventListener('click', function () { show(k); }); });

    // swipe
    var sx = null, sy = null;
    hero.addEventListener('touchstart', function (e) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    hero.addEventListener('touchend', function (e) {
      if (sx === null) return;
      var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) show(index + (dx < 0 ? 1 : -1));
      sx = sy = null;
    });
    hero.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') show(index + 1);
      if (e.key === 'ArrowLeft') show(index - 1);
    });
    var controls = $('.hero__controls', hero);
    if (controls) {
      controls.addEventListener('mouseenter', function () { pause(true); });
      controls.addEventListener('mouseleave', function () { pause(false); });
      controls.addEventListener('focusin', function () { pause(true); });
      controls.addEventListener('focusout', function () { pause(false); });
    }
    document.addEventListener('visibilitychange', function () { pause(document.hidden); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        if (!document.hidden) pause(!es[0].isIntersecting);
      }).observe(hero);
    }
    // hero parallax + content fade
    if (!UMA.reducedMotion) {
      var media = $('.hero__media', hero), content = $('.hero__content', hero), q = false;
      window.addEventListener('scroll', function () {
        if (q) return; q = true;
        requestAnimationFrame(function () {
          q = false;
          var y = window.scrollY, h = hero.offsetHeight;
          if (y > h) return;
          media.style.transform = 'translate3d(0,' + (y * 0.35).toFixed(1) + 'px,0)';
          content.style.transform = 'translate3d(0,' + (y * 0.18).toFixed(1) + 'px,0)';
          content.style.opacity = String(Math.max(0, 1 - y / (h * 0.75)).toFixed(3));
        });
      }, { passive: true });
    }
    show(0);
  }

  /* ---- Horizontal track: arrows, drag-to-scroll, progress ---------------- */
  UMA.initTrack = function (wrap) {
    var track = $('.track', wrap);
    if (!track || track.dataset.ready) return;
    track.dataset.ready = '1';
    var prev = $('[data-track-prev]', wrap), next = $('[data-track-next]', wrap);
    var bar = $('.track-progress i', wrap);
    function step() { var c = track.children[0]; return c ? c.getBoundingClientRect().width + 24 : 320; }
    function update() {
      var max = track.scrollWidth - track.clientWidth;
      var p = max > 0 ? track.scrollLeft / max : 1;
      if (bar) bar.style.setProperty('--p', Math.max(0.08, Math.min(1, p * 0.92 + 0.08)).toFixed(3));
      if (prev) prev.disabled = track.scrollLeft < 8;
      if (next) next.disabled = track.scrollLeft > max - 8;
    }
    if (prev) prev.addEventListener('click', function () { track.scrollBy({ left: -step() * 1.5, behavior: 'smooth' }); });
    if (next) next.addEventListener('click', function () { track.scrollBy({ left: step() * 1.5, behavior: 'smooth' }); });
    track.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    // mouse drag
    var down = false, startX = 0, startLeft = 0, moved = false;
    track.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      down = true; moved = false; startX = e.clientX; startLeft = track.scrollLeft;
    });
    window.addEventListener('pointermove', function (e) {
      if (!down) return;
      var dx = e.clientX - startX;
      if (Math.abs(dx) > 6 && !moved) { moved = true; track.classList.add('is-dragging'); }
      if (moved) track.scrollLeft = startLeft - dx;
    });
    window.addEventListener('pointerup', function () {
      if (!down) return;
      down = false;
      if (moved) {
        track.classList.remove('is-dragging');
        var block = function (ev) { ev.preventDefault(); ev.stopPropagation(); track.removeEventListener('click', block, true); };
        track.addEventListener('click', block, true);
        setTimeout(function () { track.removeEventListener('click', block, true); }, 50);
      }
    });
    update();
  };

  /* ---- Malai list: hover swaps the arched preview image ------------------ */
  function initMalaiPreview() {
    var list = $('.malai-list');
    var preview = $('.malai__preview');
    if (!list || !preview) return;
    var imgs = $$('img', preview);
    $$('li', list).forEach(function (li, i) {
      var activate = function () {
        $$('li', list).forEach(function (o) { o.classList.toggle('is-active', o === li); });
        imgs.forEach(function (img, k) { img.classList.toggle('is-active', k === i); });
      };
      li.addEventListener('mouseenter', activate);
      li.addEventListener('focusin', activate);
    });
  }

  /* ---- Enquiry form -> WhatsApp ------------------------------------------- */
  function initEnquiry() {
    var form = $('#enquiry');
    if (!form) return;
    var status = $('.form-status', form);
    var date = form.elements.date;
    if (date) {
      var t = new Date();
      date.min = t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
    }
    function setError(field, msg) {
      var wrap = field.closest('.field');
      var err = wrap && $('.field__error', wrap);
      if (wrap) wrap.classList.toggle('has-error', !!msg);
      if (err) err.textContent = msg || '';
      field.setAttribute('aria-invalid', msg ? 'true' : 'false');
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = form.elements;
      var ok = true;
      setError(f.name, ''); setError(f.event, '');
      if (!f.name.value.trim()) { setError(f.name, 'Please tell us your name.'); ok = false; }
      if (!f.event.value) { setError(f.event, 'Please choose an event type.'); ok = false; }
      if (!ok) { (form.querySelector('[aria-invalid="true"]') || f.name).focus(); return; }

      var when = '';
      if (f.date.value) {
        var d = new Date(f.date.value + 'T00:00:00');
        when = isNaN(d) ? f.date.value : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
      }
      var lines = [
        'Hello ' + UMA.name + ', I would like to enquire about a decoration.',
        '',
        'Name: ' + f.name.value.trim(),
        'Event: ' + f.event.value,
        when ? 'Event date: ' + when : null,
        f.venue && f.venue.value.trim() ? 'Venue / area: ' + f.venue.value.trim() : null,
        f.details.value.trim() ? 'Requirements: ' + f.details.value.trim() : null,
        '',
        'Please share the price and availability.'
      ].filter(function (l) { return l !== null; });
      var url = UMA.wa(lines.join('\n'));
      var win = window.open(url, '_blank');
      if (win) { try { win.opener = null; } catch (err) {} } else { window.location.href = url; }
      if (status) status.textContent = 'WhatsApp is opening with your message ready — just press send. (Nothing is stored on this website.)';
    });
  }

  /* ---- Pre-filled WhatsApp links declared in HTML -------------------------- */
  function initWaLinks() {
    $$('[data-wa]').forEach(function (a) {
      a.href = UMA.wa(a.getAttribute('data-wa'));
      a.target = '_blank';
      a.rel = 'noopener';
    });
  }

  function initYear() {
    $$('[data-year]').forEach(function (el) { el.textContent = String(new Date().getFullYear()); });
  }

  function init() {
    initNav();
    initMenu();
    initActiveLinks();
    initHero();
    initMalaiPreview();
    initEnquiry();
    initWaLinks();
    initYear();
    $$('[data-track]').forEach(UMA.initTrack);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
