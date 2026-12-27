/* ==========================================================================
   Gallery engine
   Reads GALLERY_DATA / GALLERY_INSPIRATION (static/gallery_data.js, generated
   by build_static.py) and renders:
     [data-gallery]            filterable masonry gallery + lightbox
     [data-featured]           horizontal showcase of items marked "featured"
     [data-inspiration-strip]  licensed stock inspiration photos (by topic)
     [data-subs]               sub-collection cards that set the gallery filter
     [data-count]              live photo counts
   ========================================================================== */
(function () {
  'use strict';
  var UMA = window.UMA;
  var DATA = window.GALLERY_DATA || (typeof GALLERY_DATA !== 'undefined' ? GALLERY_DATA : {});
  var INSPO = window.GALLERY_INSPIRATION || (typeof GALLERY_INSPIRATION !== 'undefined' ? GALLERY_INSPIRATION : []);
  var ORDER = ['bouquet', 'decoration', 'malai'];
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  /* ---- Data helpers --------------------------------------------------------- */
  function interleave(lists) {
    var out = [], max = Math.max.apply(null, lists.map(function (l) { return l.length; }).concat(0));
    for (var i = 0; i < max; i++) lists.forEach(function (l) { if (l[i]) out.push(l[i]); });
    return out;
  }
  function categoryItems(cat, mixed) {
    var d = DATA[cat];
    if (!d) return [];
    if (d.images) return d.images.slice();
    var lists = d.subcategories.map(function (s) { return s.images; });
    return mixed ? interleave(lists) : [].concat.apply([], lists);
  }
  function allItems() { return interleave(ORDER.map(function (c) { return categoryItems(c, true); })); }
  function largeWidth(it) {
    if (!it.w) return 0;
    var s = Math.min(1, (it.inspiration ? 1920 : 1600) / Math.max(it.w, it.h));
    return Math.round(it.w * s);
  }
  function imgAttrs(it, sizes) {
    var a = 'src="' + esc(UMA.asset(it.thumb)) + '"';
    if (it.large && it.large !== it.thumb && it.w) {
      a += ' srcset="' + esc(UMA.asset(it.thumb)) + ' 600w, ' + esc(UMA.asset(it.large)) + ' ' + largeWidth(it) + 'w"';
      a += ' sizes="' + sizes + '"';
    }
    if (it.w && it.h) {
      var tw = Math.min(600, it.w);
      a += ' width="' + tw + '" height="' + Math.round(tw * it.h / it.w) + '"';
    }
    return a + ' alt="' + esc(it.alt || it.title) + '"';
  }
  function creditLine(it) {
    var c = it.credit;
    if (!c) return '';
    return 'Stock photo: ' + esc(c.author) + ' · <a href="' + esc(c.license_url) + '" target="_blank" rel="noopener license">' +
      esc(c.license) + '</a> · <a href="' + esc(c.source_url) + '" target="_blank" rel="noopener">' + esc(c.source) + '</a>';
  }

  /* ==========================================================================
     Lightbox (single shared instance)
     ========================================================================== */
  var LB = (function () {
    var el, fig, img, ph, items = [], index = 0, lastFocus = null, token = 0, pushed = false;

    function build() {
      el = document.createElement('div');
      el.className = 'lb';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-modal', 'true');
      el.setAttribute('aria-label', 'Photo viewer');
      el.setAttribute('aria-hidden', 'true');
      el.innerHTML =
        '<div class="lb__top">' +
          '<span class="lb__count" aria-live="polite"></span>' +
          '<span class="lb__hint lb__hint--keys">← → to browse · Esc to close</span>' +
          '<span class="lb__hint lb__hint--touch">Swipe to browse</span>' +
          '<button type="button" class="lb__btn lb__close" aria-label="Close viewer">' + UMA.icons.close + '</button>' +
        '</div>' +
        '<div class="lb__stage">' +
          '<button type="button" class="lb__btn lb__nav lb__prev" aria-label="Previous photo">' + UMA.icons.left + '</button>' +
          '<figure class="lb__figure"><img class="lb__ph" alt="" aria-hidden="true"><img class="lb__img" alt=""></figure>' +
          '<button type="button" class="lb__btn lb__nav lb__next" aria-label="Next photo">' + UMA.icons.right + '</button>' +
        '</div>' +
        '<div class="lb__bar">' +
          '<div class="lb__info"><div class="lb__sub"></div><h2 class="lb__title"></h2><p class="lb__ref"></p></div>' +
          '<div class="lb__actions"><a class="btn btn--wa lb__wa" target="_blank" rel="noopener">' + UMA.icons.whatsapp + '<span>Enquire on WhatsApp</span></a></div>' +
        '</div>';
      document.body.appendChild(el);
      fig = $('.lb__figure', el); img = $('.lb__img', el); ph = $('.lb__ph', el);

      $('.lb__close', el).addEventListener('click', function () { close(); });
      $('.lb__prev', el).addEventListener('click', function () { go(-1); });
      $('.lb__next', el).addEventListener('click', function () { go(1); });
      $('.lb__stage', el).addEventListener('click', function (e) { if (e.target === e.currentTarget) close(); });
      img.addEventListener('load', function () { img.classList.add('is-loaded'); fig.classList.add('is-ready'); });
      // Tap on the empty letterbox area around the photo closes, like tapping the backdrop
      fig.addEventListener('click', function (e) {
        if (e.target !== img || !img.naturalWidth) return;
        var r = img.getBoundingClientRect(), s = Math.min(r.width / img.naturalWidth, r.height / img.naturalHeight);
        var w = img.naturalWidth * s, h = img.naturalHeight * s;
        if (Math.abs(e.clientX - (r.left + r.width / 2)) > w / 2 || Math.abs(e.clientY - (r.top + r.height / 2)) > h / 2) close();
      });

      document.addEventListener('keydown', function (e) {
        if (!el.classList.contains('is-open')) return;
        if (e.key === 'Escape') { e.preventDefault(); close(); }
        else if (e.key === 'ArrowRight') go(1);
        else if (e.key === 'ArrowLeft') go(-1);
        else if (e.key === 'Tab') trap(e);
      });
      window.addEventListener('popstate', function () {
        if (el.classList.contains('is-open')) { pushed = false; close(true); }
      });
      initSwipe($('.lb__stage', el));
    }

    function trap(e) {
      var f = $$('button, a[href]', el).filter(function (n) { return n.offsetParent !== null; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }

    function initSwipe(stage) {
      var startX = 0, startY = 0, dx = 0, active = false, horizontal = null;
      stage.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' || e.target.closest('button')) return;
        active = true; horizontal = null; dx = 0; startX = e.clientX; startY = e.clientY;
      });
      stage.addEventListener('pointermove', function (e) {
        if (!active) return;
        var mx = e.clientX - startX, my = e.clientY - startY;
        if (horizontal === null && (Math.abs(mx) > 8 || Math.abs(my) > 8)) horizontal = Math.abs(mx) > Math.abs(my);
        if (!horizontal) return;
        dx = mx;
        fig.classList.add('is-dragging');
        fig.style.transform = 'translate3d(' + dx + 'px,0,0)';
      });
      var end = function () {
        if (!active) return;
        active = false;
        fig.classList.remove('is-dragging');
        if (horizontal && Math.abs(dx) > 60) {
          var dir = dx < 0 ? 1 : -1;
          fig.style.transform = 'translate3d(' + (dir * -40) + '%,0,0)';
          fig.style.opacity = '0';
          setTimeout(function () {
            go(dir, true);
            fig.classList.add('is-dragging');
            fig.style.transform = 'translate3d(' + (dir * 40) + '%,0,0)';
            void fig.offsetWidth;
            fig.classList.remove('is-dragging');
            fig.style.transform = '';
            fig.style.opacity = '';
          }, 180);
        } else {
          fig.style.transform = '';
        }
      };
      stage.addEventListener('pointerup', end);
      stage.addEventListener('pointercancel', end);
    }

    function render() {
      var it = items[index];
      var my = ++token;
      img.classList.remove('is-loaded');
      fig.classList.remove('is-ready');
      ph.src = UMA.asset(it.thumb);
      img.alt = it.alt || it.title;
      img.removeAttribute('src');
      img.src = UMA.asset(it.large || it.thumb);
      if (img.complete && img.naturalWidth && my === token) { img.classList.add('is-loaded'); fig.classList.add('is-ready'); }
      $('.lb__count', el).innerHTML = '<b>' + String(index + 1).padStart(2, '0') + '</b> / ' + String(items.length).padStart(2, '0');
      $('.lb__sub', el).textContent = it.inspiration ? 'Inspiration · stock photo' : (it.sub || '');
      $('.lb__title', el).textContent = it.title;
      $('.lb__ref', el).innerHTML = it.inspiration ? creditLine(it) + '<br>Not UMA\u2019s own work — share it with us and we will quote for something similar.'
        : (it.ref ? 'Design reference ' + esc(it.ref) : '');
      $('.lb__wa', el).href = UMA.wa(UMA.itemMessage(it));
      var many = items.length > 1;
      $('.lb__prev', el).hidden = !many;
      $('.lb__next', el).hidden = !many;
      // preload neighbours
      [1, -1].forEach(function (d) {
        var n = items[(index + d + items.length) % items.length];
        if (n) { var pre = new Image(); pre.src = UMA.asset(n.large || n.thumb); }
      });
    }

    function go(d) {
      if (items.length < 2) return;
      index = (index + d + items.length) % items.length;
      render();
    }

    function open(list, i) {
      if (!el) build();
      items = list; index = i || 0;
      lastFocus = document.activeElement;
      render();
      el.classList.add('is-open');
      el.setAttribute('aria-hidden', 'false');
      document.documentElement.classList.add('is-locked');
      try { history.pushState({ umaLightbox: true }, ''); pushed = true; } catch (e) { pushed = false; }
      setTimeout(function () { $('.lb__close', el).focus({ preventScroll: true }); }, 60);
    }

    function close(fromHistory) {
      if (!el || !el.classList.contains('is-open')) return;
      el.classList.remove('is-open');
      el.setAttribute('aria-hidden', 'true');
      document.documentElement.classList.remove('is-locked');
      if (!fromHistory && pushed) { pushed = false; history.back(); }
      if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    }

    return { open: open, close: close };
  })();
  UMA.lightbox = LB;

  /* ==========================================================================
     Masonry gallery
     ========================================================================== */
  function Gallery(root) {
    this.root = root;
    this.collection = root.getAttribute('data-collection') || 'all';
    this.pageSize = parseInt(root.getAttribute('data-page-size'), 10) || 24;
    this.withInspo = root.hasAttribute('data-with-inspiration') && INSPO.length > 0;
    this.cat = this.collection === 'all' ? 'all' : this.collection;
    this.filter = 'all';
    this.list = [];
    this.shown = 0;
    this.build();
  }

  Gallery.prototype.build = function () {
    var self = this;
    this.root.innerHTML =
      '<div class="g-filters">' +
        '<div class="g-tabs" role="group" aria-label="Collections"></div>' +
        '<div class="g-chips" role="group" aria-label="Filter designs"></div>' +
      '</div>' +
      '<div class="g-meta"><span class="g-status" aria-live="polite"></span><span class="g-tip">Tap a photo to view it full-screen</span></div>' +
      '<div class="g-note"></div>' +
      '<div class="g-grid"></div>' +
      '<div class="g-more"><p class="g-left"></p><button type="button" class="btn btn--outline g-more-btn">Show more designs</button></div>';
    this.tabs = $('.g-tabs', this.root);
    this.chips = $('.g-chips', this.root);
    this.grid = $('.g-grid', this.root);
    this.status = $('.g-status', this.root);
    this.note = $('.g-note', this.root);
    this.moreWrap = $('.g-more', this.root);
    $('.g-more-btn', this.root).addEventListener('click', function () { self.renderMore(); });

    this.grid.addEventListener('click', function (e) {
      var btn = e.target.closest('.g-media');
      if (!btn) return;
      LB.open(self.list, parseInt(btn.getAttribute('data-index'), 10));
    });

    if ('ResizeObserver' in window) {
      var lastW = 0;
      new ResizeObserver(function (entries) {
        var w = entries[0].contentRect.width;
        if (Math.abs(w - lastW) > 1) { lastW = w; self.layout(); }
      }).observe(this.grid);
    } else {
      window.addEventListener('resize', function () { self.layout(); });
    }

    this.renderTabs();
    var fromHash = this.readHash();
    this.apply(false, fromHash);
  };

  Gallery.prototype.readHash = function () {
    var m = /[#&]f=([\w-]+)/.exec(window.location.hash);
    return m ? m[1] : null;
  };

  Gallery.prototype.renderTabs = function () {
    var self = this, html = '';
    if (this.collection === 'all') {
      var tabs = [{ id: 'all', label: 'All Work', n: ORDER.reduce(function (s, c) { return s + categoryItems(c).length; }, 0) }]
        .concat(ORDER.filter(function (c) { return DATA[c]; }).map(function (c) {
          return { id: c, label: DATA[c].name, n: categoryItems(c).length };
        }));
      if (this.withInspo) tabs.push({ id: 'inspiration', label: 'Inspiration', n: INSPO.length });
      html = tabs.map(function (t) {
        return '<button type="button" class="g-tab" data-cat="' + t.id + '" aria-pressed="' + (t.id === self.cat) + '">' +
          esc(t.label) + '<sup>' + t.n + '</sup></button>';
      }).join('');
      this.tabs.innerHTML = html;
      this.tabs.addEventListener('click', function (e) {
        var b = e.target.closest('.g-tab');
        if (!b || b.getAttribute('data-cat') === self.cat) return;
        self.cat = b.getAttribute('data-cat');
        self.filter = 'all';
        $$('.g-tab', self.tabs).forEach(function (t) { t.setAttribute('aria-pressed', String(t === b)); });
        self.apply(true);
      });
    } else {
      // collection page: filters are the (serif) tabs, no chips
      var d = DATA[this.collection];
      var all = categoryItems(this.collection);
      var list = [{ id: 'all', label: 'All', n: all.length }].concat((d.filters || []).map(function (f) {
        return { id: f.id, label: f.label, n: all.filter(function (i) { return i.filters.indexOf(f.id) > -1; }).length };
      }));
      this.tabs.setAttribute('aria-label', 'Filter ' + d.name);
      this.tabs.innerHTML = list.map(function (t) {
        return '<button type="button" class="g-tab" data-filter="' + t.id + '" aria-pressed="' + (t.id === 'all') + '">' +
          esc(t.label) + '<sup>' + t.n + '</sup></button>';
      }).join('');
      this.tabs.addEventListener('click', function (e) {
        var b = e.target.closest('.g-tab');
        if (b) self.setFilter(b.getAttribute('data-filter'), true);
      });
    }
  };

  Gallery.prototype.renderChips = function () {
    var self = this;
    if (this.collection !== 'all' || this.cat === 'all' || this.cat === 'inspiration') { this.chips.innerHTML = ''; return; }
    var d = DATA[this.cat];
    var chips = [{ id: 'all', label: 'All ' + d.name }].concat(d.filters || []);
    this.chips.innerHTML = chips.map(function (f) {
      return '<button type="button" class="g-chip" data-filter="' + f.id + '" aria-pressed="' + (f.id === self.filter) + '">' + esc(f.label) + '</button>';
    }).join('');
    if (!this.chipsBound) {
      this.chipsBound = true;
      this.chips.addEventListener('click', function (e) {
        var b = e.target.closest('.g-chip');
        if (b) self.setFilter(b.getAttribute('data-filter'), true);
      });
    }
  };

  /** Public: set a filter (used by sub-collection cards and #f= links) */
  Gallery.prototype.setFilter = function (id, animate) {
    if (id === this.filter) return;
    this.filter = id;
    $$('[data-filter]', this.root).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-filter') === id)); });
    this.apply(animate);
  };

  Gallery.prototype.compute = function () {
    var items;
    if (this.cat === 'inspiration') items = INSPO.slice();
    else if (this.cat === 'all') items = allItems();
    else items = categoryItems(this.cat, this.filter === 'all');
    var f = this.filter;
    if (f !== 'all') items = items.filter(function (i) { return (i.filters || []).indexOf(f) > -1; });
    return items;
  };

  Gallery.prototype.apply = function (animate, presetFilter) {
    var self = this;
    if (presetFilter) {
      var valid = this.collection !== 'all' && (DATA[this.collection].filters || []).some(function (f) { return f.id === presetFilter; });
      if (valid) {
        this.filter = presetFilter;
        $$('[data-filter]', this.root).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-filter') === presetFilter)); });
      }
    }
    var run = function () {
      self.renderChips();
      self.list = self.compute();
      self.shown = 0;
      self.grid.innerHTML = '';
      self.note.innerHTML = self.cat === 'inspiration'
        ? '<p class="inspo-note"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 8h.01M11 12h1v5h1"/></svg>' +
          '<span>These are licensed stock photographs collected as ideas — they are <strong>not</strong> UMA\u2019s completed projects. Share any look you love on WhatsApp and we will quote for creating something similar.</span></p>'
        : '';
      self.renderMore(true);
      self.grid.classList.remove('is-leaving');
    };
    if (animate && !UMA.reducedMotion) {
      this.grid.classList.add('is-leaving');
      setTimeout(run, 320);
    } else run();
  };

  Gallery.prototype.itemHTML = function (it, i, localIndex) {
    var ratio = it.w && it.h ? Math.min(1.8, Math.max(0.62, it.h / it.w)) : 1.25;
    var wa = UMA.wa(UMA.itemMessage(it));
    return '<figure class="g-item" data-ratio="' + ratio.toFixed(4) + '" style="--c:' + esc(it.color || '#e8dccb') +
      ';--i:' + Math.min(localIndex, 12) + ';aspect-ratio:1/' + ratio.toFixed(4) + '">' +
      (it.inspiration ? '<span class="g-badge">Inspiration</span>' : '') +
      '<button type="button" class="g-media" data-index="' + i + '" aria-label="View ' + esc(it.title) + ' full-screen">' +
        '<img ' + imgAttrs(it, '(min-width: 1100px) 25vw, (min-width: 700px) 33vw, 50vw') + ' loading="lazy" decoding="async">' +
      '</button>' +
      '<figcaption class="g-cap"><b>' + esc(it.title) + '</b><small>' + esc(it.inspiration ? 'Stock inspiration' : (it.ref ? it.sub + ' · ' + it.ref : it.sub)) + '</small></figcaption>' +
      '<a class="g-wa" href="' + esc(wa) + '" target="_blank" rel="noopener" aria-label="Enquire about ' + esc(it.title) + ' on WhatsApp">' + UMA.icons.whatsapp + '</a>' +
    '</figure>';
  };

  Gallery.prototype.renderMore = function (first) {
    var start = this.shown, end = Math.min(this.list.length, start + this.pageSize);
    if (!this.list.length) {
      this.grid.innerHTML = '<p class="g-empty">No photos here yet — ask us on WhatsApp for more designs.</p>';
    } else {
      var html = '';
      for (var i = start; i < end; i++) html += this.itemHTML(this.list[i], i, i - start);
      this.grid.insertAdjacentHTML('beforeend', html);
    }
    this.shown = end;
    var fresh = $$('.g-item:not([data-bound])', this.grid);
    fresh.forEach(function (fig) {
      fig.setAttribute('data-bound', '');
      var img = $('img', fig);
      var done = function () { fig.classList.add('is-loaded'); };
      if (img.complete && img.naturalWidth) done();
      else { img.addEventListener('load', done); img.addEventListener('error', done); }
    });
    this.layout();
    var left = this.list.length - this.shown;
    this.status.textContent = this.list.length
      ? 'Showing ' + this.shown + ' of ' + this.list.length + (this.cat === 'inspiration' ? ' inspiration photos' : ' designs') : '';
    this.moreWrap.hidden = left <= 0;
    $('.g-left', this.root).textContent = left > 0 ? left + ' more to explore' : '';
    if (!first && fresh[0]) {
      var b = $('.g-media', fresh[0]);
      if (b) b.focus({ preventScroll: true });
    }
  };

  /** Masonry: each item spans rows proportional to its aspect ratio */
  Gallery.prototype.layout = function () {
    var cs = getComputedStyle(this.grid);
    var cols = parseInt(cs.getPropertyValue('--cols'), 10) || 2;
    var gap = parseFloat(cs.columnGap) || 12;
    var colW = (this.grid.clientWidth - gap * (cols - 1)) / cols;
    $$('.g-item', this.grid).forEach(function (fig) {
      var r = parseFloat(fig.getAttribute('data-ratio')) || 1.25;
      fig.style.gridRowEnd = 'span ' + Math.ceil((colW * r + gap) / 4);
    });
  };

  /* ==========================================================================
     Cards for horizontal tracks (featured + inspiration)
     ========================================================================== */
  function cardHTML(it, i, showCredit) {
    var wa = UMA.wa(UMA.itemMessage(it));
    return '<article class="card">' +
      '<button type="button" class="card__media" data-index="' + i + '" style="--c:' + esc(it.color || '#e8dccb') + '" aria-label="View ' + esc(it.title) + ' full-screen">' +
        '<img ' + imgAttrs(it, '340px') + ' loading="lazy" decoding="async">' +
        '<span class="card__num">' + String(i + 1).padStart(2, '0') + '</span>' +
        (it.inspiration ? '<span class="g-badge" style="left:auto;right:.7rem">Inspiration</span>' : '') +
      '</button>' +
      '<div class="card__body"><div>' +
        '<h3>' + esc(it.title) + '</h3>' +
        '<span class="card__sub">' + esc(it.inspiration ? 'Stock inspiration' : it.sub) + '</span>' +
        (showCredit && it.credit ? '<p class="muted" style="font-size:.72rem;margin:.4rem 0 0">' + creditLine(it) + '</p>' : '') +
      '</div>' +
      '<a class="icon-btn" href="' + esc(wa) + '" target="_blank" rel="noopener" aria-label="Enquire about ' + esc(it.title) + ' on WhatsApp">' + UMA.icons.whatsapp + '</a>' +
      '</div></article>';
  }

  function mountTrack(host, items, showCredit) {
    var track = $('.track', host);
    if (!track || !items.length) { if (host) host.hidden = !items.length; return; }
    track.innerHTML = items.map(function (it, i) { return cardHTML(it, i, showCredit); }).join('');
    track.addEventListener('click', function (e) {
      var b = e.target.closest('.card__media');
      if (b) LB.open(items, parseInt(b.getAttribute('data-index'), 10));
    });
    if (UMA.initTrack) UMA.initTrack(host);
    track.dispatchEvent(new Event('scroll'));   // refresh arrows/progress now that cards exist
  }

  function initFeatured() {
    $$('[data-featured]').forEach(function (host) {
      var cat = host.getAttribute('data-featured');
      var pool = cat && cat !== 'all' ? categoryItems(cat) : allItems();
      var items = pool.filter(function (i) { return i.featured; });
      mountTrack(host, items.slice(0, 14), false);
    });
    $$('[data-inspiration-strip]').forEach(function (host) {
      var topics = host.getAttribute('data-inspiration-strip').split(',');
      var items = INSPO.filter(function (i) { return topics.indexOf(i.topic) > -1; });
      mountTrack(host, items, true);
      var section = host.closest('[data-inspiration-section]');
      if (section && !items.length) section.hidden = true;
    });
  }

  /* ---- Sub-collection cards ------------------------------------------------- */
  function initSubs(galleries) {
    $$('[data-subs]').forEach(function (host) {
      var cat = host.getAttribute('data-subs');
      var d = DATA[cat];
      if (!d) return;
      var all = categoryItems(cat);
      var cards = (d.filters || []).map(function (f) {
        var items = all.filter(function (i) { return i.filters.indexOf(f.id) > -1; });
        var cover = items.filter(function (i) { return i.w >= 500; })[0] || items[0];
        return { f: f, n: items.length, cover: cover };
      }).filter(function (c) { return c.cover; });
      host.innerHTML = cards.map(function (c) {
        return '<a class="sub" href="#f=' + c.f.id + '" data-set-filter="' + c.f.id + '">' +
          '<span class="sub__img"><img src="' + esc(UMA.asset(c.cover.thumb)) + '" alt="" loading="lazy" decoding="async"></span>' +
          '<span class="sub__name">' + esc(c.f.label) + '</span>' +
          '<span class="sub__count">' + c.n + ' design' + (c.n === 1 ? '' : 's') + '</span></a>';
      }).join('');
    });
    document.addEventListener('click', function (e) {
      var a = e.target.closest('[data-set-filter]');
      if (!a || !galleries[0]) return;
      e.preventDefault();
      var g = galleries[0];
      g.setFilter(a.getAttribute('data-set-filter'), true);
      try { history.replaceState(null, '', '#f=' + a.getAttribute('data-set-filter')); } catch (err) {}
      g.root.closest('section').scrollIntoView({ behavior: UMA.reducedMotion ? 'auto' : 'smooth', block: 'start' });
    });
  }

  /* ---- Live counts ---------------------------------------------------------- */
  function initCounts() {
    $$('[data-count]').forEach(function (el) {
      var parts = el.getAttribute('data-count').split('/');
      var items = categoryItems(parts[0]);
      if (parts[1]) items = items.filter(function (i) { return i.filters.indexOf(parts[1]) > -1; });
      if (items.length) el.textContent = items.length;
    });
  }

  function init() {
    if (!DATA || !Object.keys(DATA).length) return;
    var galleries = $$('[data-gallery]').map(function (el) { return new Gallery(el); });
    UMA.galleries = galleries;
    initFeatured();
    initSubs(galleries);
    initCounts();
    if (galleries[0] && galleries[0].readHash()) {
      setTimeout(function () { galleries[0].root.closest('section').scrollIntoView({ block: 'start' }); }, 300);
    }
    // Same-page #f=<filter> links (e.g. typed or pasted while already on the page)
    window.addEventListener('hashchange', function () {
      var g = galleries[0];
      var id = g && g.readHash();
      if (!id || !g.root.querySelector('[data-filter="' + id + '"]')) return;
      g.setFilter(id, true);
      g.root.closest('section').scrollIntoView({ block: 'start' });
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
