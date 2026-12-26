/* ==========================================================================
   Motion: scroll reveals, headline splitting, parallax, magnetic buttons,
   floating petals. Everything is skipped when the visitor prefers reduced
   motion — content is then shown immediately.
   ========================================================================== */
(function () {
  'use strict';
  var UMA = window.UMA;
  var reduced = UMA.reducedMotion;

  /* ---- Split headlines into masked words ---------------------------------- */
  function split(el) {
    if (el.dataset.splitDone) return;
    el.dataset.splitDone = '1';
    var label = el.textContent.replace(/\s+/g, ' ').trim();
    var w = 0;
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (child) {
        if (child.nodeType === 3) {
          var parts = child.textContent.split(/(\s+)/);
          var frag = document.createDocumentFragment();
          parts.forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
            var outer = document.createElement('span');
            outer.className = 'split-w';
            var inner = document.createElement('span');
            inner.style.setProperty('--w', w++);
            inner.textContent = part;
            outer.appendChild(inner);
            frag.appendChild(outer);
          });
          child.parentNode.replaceChild(frag, child);
        } else if (child.nodeType === 1 && child.tagName !== 'BR') {
          walk(child);
        }
      });
    })(el);
    el.setAttribute('aria-label', label);
    Array.prototype.forEach.call(el.querySelectorAll('.split-w'), function (s) { s.setAttribute('aria-hidden', 'true'); });
  }

  /* ---- Reveal on scroll ----------------------------------------------------- */
  function initReveal() {
    var targets = document.querySelectorAll('[data-reveal], [data-split], .draw, .divider');
    if (reduced || !('IntersectionObserver' in window)) {
      Array.prototype.forEach.call(targets, function (t) { t.classList.add('is-in'); });
      return;
    }
    Array.prototype.forEach.call(document.querySelectorAll('[data-split]'), split);
    Array.prototype.forEach.call(document.querySelectorAll('[data-stagger]'), function (group) {
      Array.prototype.forEach.call(group.children, function (child, i) { child.style.setProperty('--i', i); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('.draw'), function (svg) {
      Array.prototype.forEach.call(svg.querySelectorAll('path, circle'), function (p) {
        try { p.style.setProperty('--len', Math.ceil(p.getTotalLength()) + 1); } catch (e) {}
      });
    });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.08 });
    Array.prototype.forEach.call(targets, function (t) { io.observe(t); });
  }

  /* ---- Parallax (transform only, rAF-throttled, only while on screen) ---- */
  function initParallax() {
    if (reduced) return;
    var items = Array.prototype.map.call(document.querySelectorAll('[data-parallax]'), function (el) {
      return { el: el, speed: parseFloat(el.dataset.parallax) || 0.15, visible: false };
    });
    if (!items.length) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        items.forEach(function (it) { if (it.el === e.target) it.visible = e.isIntersecting; });
      });
      tick();
    }, { rootMargin: '100px 0px' });
    items.forEach(function (it) { io.observe(it.el); });

    var queued = false;
    function tick() {
      if (queued) return;
      queued = true;
      requestAnimationFrame(function () {
        queued = false;
        var vh = window.innerHeight;
        items.forEach(function (it) {
          if (!it.visible) return;
          var box = (it.el.parentElement || it.el).getBoundingClientRect();
          var progress = (vh - box.top) / (vh + box.height);      // 0 -> 1 while passing
          var y = (progress - 0.5) * box.height * it.speed * 2;
          it.el.style.transform = 'translate3d(0,' + y.toFixed(1) + 'px,0)';
        });
      });
    }
    window.addEventListener('scroll', tick, { passive: true });
    window.addEventListener('resize', tick);
    tick();
  }

  /* ---- Magnetic CTA buttons (desktop pointers only) ----------------------- */
  function initMagnetic() {
    if (reduced || !UMA.finePointer) return;
    Array.prototype.forEach.call(document.querySelectorAll('[data-magnetic]'), function (el) {
      var strength = parseFloat(el.dataset.magnetic) || 0.3;
      el.addEventListener('pointermove', function (e) {
        var r = el.getBoundingClientRect();
        el.style.setProperty('--mx', ((e.clientX - r.left - r.width / 2) * strength).toFixed(1) + 'px');
        el.style.setProperty('--my', ((e.clientY - r.top - r.height / 2) * strength).toFixed(1) + 'px');
      });
      el.addEventListener('pointerleave', function () {
        el.style.setProperty('--mx', '0px');
        el.style.setProperty('--my', '0px');
      });
    });
  }

  /* ---- Floating petals ---------------------------------------------------- */
  function initPetals() {
    if (reduced) return;
    var palettes = [['#f6dcd6', '#c48b88'], ['#fbeee6', '#e3b9ae'], ['#f3e3c8', '#d8bd8f'], ['#f1c9c9', '#a8505c']];
    Array.prototype.forEach.call(document.querySelectorAll('[data-petals]'), function (box) {
      var count = window.innerWidth < 700 ? 7 : parseInt(box.dataset.petals, 10) || 14;
      for (var i = 0; i < count; i++) {
        var p = document.createElement('span');
        var pal = palettes[i % palettes.length];
        var size = 9 + Math.random() * 12;
        p.className = 'petal';
        p.style.cssText = [
          '--x:' + (Math.random() * 100).toFixed(1) + '%',
          '--s:' + size.toFixed(1) + 'px',
          '--d:' + (14 + Math.random() * 12).toFixed(1) + 's',
          '--delay:' + (-Math.random() * 20).toFixed(1) + 's',
          '--drift:' + (-80 + Math.random() * 200).toFixed(0) + 'px',
          '--r:' + (180 + Math.random() * 540).toFixed(0) + 'deg',
          '--o:' + (0.45 + Math.random() * 0.4).toFixed(2),
          '--c1:' + pal[0], '--c2:' + pal[1]
        ].join(';');
        box.appendChild(p);
      }
      // pause petals while the hero is off-screen to save battery
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (es) {
          box.style.display = es[0].isIntersecting ? '' : 'none';
        }).observe(box.parentElement);
      }
    });
  }

  UMA.motion = { split: split };

  function init() {
    initReveal();
    initParallax();
    initMagnetic();
    initPetals();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
