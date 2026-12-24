/* Vanilla GSAP Flip card port for Bethany's portfolio (static, no React). */
(function () {
  'use strict';

  var REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
  var MOBILE_MAX = 0; // Keep the interactive card deck enabled at every viewport width.
  var STAGE_HEIGHT = 540;

  function prefersReducedMotion() {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia(REDUCED_MOTION_QUERY).matches;
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function pad2(n) { return String(n).padStart(2, '0'); }

  function clampPhoto(idx, count) {
    if (!count) return 0;
    return ((Number(idx) || 0) % count + count) % count;
  }

  function mount(container, options) {
    if (!container) return function () {};
    var opts = options || {};
    var items = (opts.items || []).map(function (it) {
      var rawPhotos = (it.photos && it.photos.length) ? it.photos : [{ src: it.image, alt: it.alt, pos: it.pos }];
      var photos = rawPhotos.map(function (p) {
        return { src: p.src || '', alt: p.alt || it.alt || it.title || '', pos: p.pos || '' };
      }).filter(function (p) { return !!p.src; });
      if (!photos.length) photos = [{ src: it.image || '', alt: it.alt || it.title || '', pos: it.pos || '' }];
      return {
        id: it.id,
        title: it.title || '',
        caption: it.caption || '',
        photos: photos,
        image: photos[0].src,
        alt: photos[0].alt
      };
    });
    if (!items.length) { container.innerHTML = ''; return function () {}; }

    var title = opts.title || 'Personal Interests';
    var meta = opts.meta || 'Off the clock / personal photos';
    var description = opts.description || '';
    var backgroundColor = opts.backgroundColor || '#f8f3ea';
    var textColor = opts.textColor || '#26332a';
    var rounded = typeof opts.rounded === 'number' ? opts.rounded : 16;
    var thumbWidth = opts.thumbWidth || 104;
    var thumbHeight = opts.thumbHeight || 118;
    var thumbGap = opts.thumbGap || 10;
    var heroWidth = opts.heroWidth || 460;
    var heroHeight = opts.heroHeight || 570;
    var duration = opts.duration || 0.7;
    var ease = opts.ease || 'power3.inOut';
    var stackOffsetX = opts.stackOffsetX || 3;
    var stackOffsetY = opts.stackOffsetY || 9;
    var stackRotation = opts.stackRotation || 0;
    var showCounter = opts.showCounter !== false;
    var captionFadeDuration = opts.captionFadeDuration || 0.25;
    var captionRevealDuration = opts.captionRevealDuration || 0.55;
    var captionLineStagger = opts.captionLineStagger || 0.07;
    var onClose = opts.onClose || function () {};

    var order = items.map(function (_, i) { return i; });
    var photoIndexes = items.map(function () { return 0; });
    var opened = false;
    var stageWidth = 0;
    var containerWidth = 0;
    var isAnimating = false;
    var shownCaption = items[0] ? items[0].caption : '';
    var reduced = prefersReducedMotion();
    var flipState = null;
    var captionTween = null;
    var captionSplit = null;
    var destroyed = false;
    var ro = null;
    var drag = null;
    var suppressClickUntil = 0;

    container.innerHTML = '';
    var root = document.createElement('div');
    root.className = 'gfc';
    root.style.background = backgroundColor;
    root.style.color = textColor;
    container.appendChild(root);

    containerWidth = container.clientWidth || 0;
    stageWidth = root.clientWidth || containerWidth;

    /* ---------- small HTML builders ---------- */

    function slidesHtml(item, activeIdx) {
      var active = clampPhoto(activeIdx, item.photos.length);
      return '<div class="gfc-photo-slides" data-photo-slides>' + item.photos.map(function (p, i) {
        var isActive = i === active;
        return '<img class="gfc-slide' + (isActive ? ' is-active' : '') + '" data-photo-slide="' + i + '"' +
          ' src="' + esc(p.src) + '" alt="' + esc(p.alt || item.title || '') + '"' +
          (p.pos ? ' style="object-position:' + esc(p.pos) + '"' : '') +
          ' draggable="false" loading="' + (isActive ? 'eager' : 'lazy') + '" decoding="async"' +
          (isActive ? '' : ' aria-hidden="true"') + '>';
      }).join('') + '</div>';
    }

    function photoUiHtml(item, activeIdx) {
      var count = item.photos.length;
      if (count < 2) return '';
      var active = clampPhoto(activeIdx, count);
      var dots = item.photos.map(function (_, i) {
        var on = i === active;
        return '<button type="button" class="gfc-photo-dot' + (on ? ' is-active' : '') + '"' +
          ' data-photo-dot="' + i + '" aria-label="Show photo ' + (i + 1) + ' of ' + count + '"' +
          (on ? ' aria-current="true"' : '') + '></button>';
      }).join('');
      return '<div class="gfc-photo-ui">' +
        '<button type="button" class="gfc-photo-btn" data-photo-prev aria-label="Previous photo of ' + esc(item.title || 'this topic') + '">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m14.5 6-6 6 6 6"/></svg>' +
        '</button>' +
        '<div class="gfc-photo-meta">' +
          '<span class="gfc-photo-count"><span data-photo-current>' + (active + 1) + '</span> / ' + count + '</span>' +
          '<span class="gfc-photo-dots" role="group" aria-label="Choose photo">' + dots + '</span>' +
        '</div>' +
        '<button type="button" class="gfc-photo-btn" data-photo-next aria-label="Next photo of ' + esc(item.title || 'this topic') + '">' +
          '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m9.5 6 6 6-6 6"/></svg>' +
        '</button>' +
      '</div>';
    }

    function counterHtml(current, total) {
      return '<div class="gfc-counter" role="note" aria-label="Interest ' + current + ' of ' + total + '">' +
        '<span class="gfc-counter-current">' + pad2(current) + '</span>' +
        '<span class="gfc-counter-total"> / ' + pad2(total) + '</span>' +
      '</div>';
    }

    function hintText() {
      return opened
        ? 'Swipe the hero photo or use the arrows to browse photos · Click another card to swap topics · Press Escape to close the stack.'
        : 'Click the stack to open it.';
    }

    function stageVarsInline(m) {
      return '--gfc-rail-x:' + m.railX + 'px;--gfc-t-w:' + m.tW + 'px;--gfc-h-w:' + m.hW + 'px;--gfc-stage-h:' + m.stageHeight + 'px;';
    }

    function isMobile() { return containerWidth > 0 && containerWidth <= MOBILE_MAX; }

    function layoutMetrics() {
      var mobile = isMobile();
      var narrow = stageWidth > 0 && stageWidth < 980;
      var railCount = Math.max(items.length - 1, 0);
      var scale = stageWidth > 0 ? Math.min(1, stageWidth / 980) : 1;
      var stageHeight = STAGE_HEIGHT;
      var gap = thumbGap * scale;
      var fitH = railCount > 0 ? Math.floor((stageHeight - 20 - (railCount - 1) * gap) / railCount) : thumbHeight * scale;
      var tH = Math.max(30, Math.min(thumbHeight * scale, fitH));
      var tW = tH * (thumbWidth / (thumbHeight || 1));
      var hW = Math.min(heroWidth * scale, stageWidth * 0.48);
      if (hW < 220) hW = Math.max(180, stageWidth * 0.48);
      var hH = heroHeight * (hW / (heroWidth || 1));
      var maxHeroH = stageHeight - 24;
      if (hH > maxHeroH) {
        hH = maxHeroH;
        hW = hH * (heroWidth / (heroHeight || 1));
      }
      var railX = Math.max(18, stageWidth * 0.04);
      var heroX = Math.max(railX + tW + 20, stageWidth - hW - railX);
      if (heroX < railX + tW + 24) {
        hW = Math.max(160, stageWidth - railX - tW - railX - 24);
        hH = heroHeight * (hW / (heroWidth || 1));
        if (hH > maxHeroH) {
          hH = maxHeroH;
          hW = hH * (heroWidth / (heroHeight || 1));
        }
        heroX = stageWidth - hW - railX;
      }
      var stackWidth = Math.min(240 * Math.max(scale, 0.75), Math.max(180, stageWidth * 0.42));
      var stackHeight = stackWidth * 1.35;
      return {
        mobile: mobile, narrow: narrow, railCount: railCount, scale: scale,
        stageHeight: stageHeight, tW: tW, tH: tH, gap: gap,
        hW: hW, hH: hH, railX: railX, heroX: heroX,
        stackWidth: stackWidth, stackHeight: stackHeight
      };
    }

    function slotBox(slot, m) {
      if (slot === 0) {
        return { x: m.heroX, y: 0, w: m.hW, h: m.hH, r: rounded * m.scale, z: items.length + 1 };
      }
      var railHeight = m.railCount * m.tH + Math.max(0, m.railCount - 1) * m.gap;
      var top = -railHeight / 2 + (slot - 1) * (m.tH + m.gap);
      return {
        x: m.railX,
        y: top + m.tH / 2,
        w: m.tW,
        h: m.tH,
        r: rounded * 0.6 * m.scale,
        z: items.length - slot
      };
    }

    function cardByIndex(i) {
      return root.querySelector('[data-gfc-card="' + i + '"]');
    }

    function orderedCards() {
      return order.map(function (i) { return cardByIndex(i); }).filter(Boolean);
    }

    function getCaptionEl() {
      return root.querySelector(isMobile() ? '[data-gfc-caption-mobile]' : '[data-gfc-caption]');
    }

    /* ---------- render ---------- */

    function render() {
      var m = layoutMetrics();
      var heroIndex = order[0];
      var hero = items[heroIndex] || items[0];
      shownCaption = hero.caption || '';
      var heroPhotoIdx = clampPhoto(photoIndexes[heroIndex] || 0, hero.photos.length);

      root.classList.toggle('is-open', opened);
      root.classList.toggle('is-mobile-mode', m.mobile);

      var cardsDesktop = items.map(function (item, itemIndex) {
        var slot = order.indexOf(itemIndex);
        var isHero = opened && itemIndex === heroIndex;
        var activePhoto = isHero ? clampPhoto(photoIndexes[itemIndex] || 0, item.photos.length) : 0;
        var style = '';
        if (!opened) {
          var w = m.stackWidth;
          var h = m.stackHeight;
          var left = (stageWidth / 2) - (w / 2);
          style = 'left:' + left + 'px;top:50%;width:' + w + 'px;height:' + h + 'px;' +
            'border-radius:' + (rounded * 0.75 * Math.max(m.scale, 0.8)) + 'px;' +
            'transform:translateY(-50%) translate(' + (slot * stackOffsetX) + 'px,' + (slot * stackOffsetY) + 'px) rotate(' + (slot * stackRotation) + 'deg);' +
            'z-index:' + (items.length - slot) + ';';
        } else {
          var box = slotBox(slot, m);
          style = 'left:' + box.x + 'px;top:50%;width:' + box.w + 'px;height:' + box.h + 'px;' +
            'border-radius:' + box.r + 'px;' +
            'transform:translateY(calc(-50% + ' + box.y + 'px));z-index:' + box.z + ';';
        }
        var cls = 'gfc-card' + (isHero ? ' is-hero' : ' is-clickable');
        var role = isHero ? 'group' : 'button';
        var aria = isHero
          ? ((item.title || 'Topic') + ' photo gallery')
          : (!opened ? ('Open Personal Interests, ' + items.length + ' cards') : ('Show ' + (item.title || 'topic')));
        var tab = !opened ? (itemIndex === order[0] ? '0' : '-1') : (isHero ? '-1' : '0');
        return '<article class="' + cls + '" data-gfc-card="' + itemIndex + '" data-photo-scope data-photo-item="' + itemIndex + '"' +
          ' data-active-photo="' + activePhoto + '" data-flip-id="gfc-' + itemIndex + '" role="' + role + '"' +
          ' aria-label="' + esc(aria) + '" tabindex="' + tab + '" style="' + style + '">' +
          slidesHtml(item, activePhoto) + photoUiHtml(item, activePhoto) +
        '</article>';
      }).join('');

      var mobileThumbs = order.slice(1).map(function (itemIndex) {
        var item = items[itemIndex];
        if (!item) return '';
        var cover = item.photos[0] || {};
        return '<button type="button" class="gfc-mobile-thumb" data-gfc-card="' + itemIndex + '" data-flip-id="gfc-m-' + itemIndex + '"' +
          ' aria-label="Show ' + esc(item.title || ('Image ' + (itemIndex + 1))) + '" style="border-radius:' + Math.max(10, rounded * 0.6) + 'px">' +
          '<img src="' + esc(cover.src) + '" alt="' + esc(cover.alt || item.title || '') + '"' +
            (cover.pos ? ' style="object-position:' + esc(cover.pos) + '"' : '') +
            ' draggable="false" loading="lazy" decoding="async">' +
          '<span class="gfc-mobile-thumb-label">' + esc(item.title || '') + '</span>' +
        '</button>';
      }).join('');

      root.innerHTML =
        '<div class="gfc-desktop" aria-hidden="' + (m.mobile ? 'true' : 'false') + '">' +
          '<div class="gfc-topbar">' + (showCounter ? counterHtml(heroIndex + 1, items.length) : '') + '</div>' +
          '<div class="gfc-stage" data-gfc-stage style="' + stageVarsInline(m) + '">' +
            '<div class="gfc-info">' +
              '<p class="gfc-kicker">' + esc(meta) + '</p>' +
              '<h2 class="gfc-title">' + esc(title) + '</h2>' +
              '<p class="gfc-desc">' + esc(description) + '</p>' +
              '<div class="gfc-caption-wrap">' +
                '<p class="gfc-caption-label">Now looking at</p>' +
                '<p class="gfc-caption-title">' + esc(hero.title || '') + '</p>' +
                '<p class="gfc-caption" data-gfc-caption>' + esc(hero.caption || '') + '</p>' +
              '</div>' +
            '</div>' +
            cardsDesktop +
          '</div>' +
          '<p class="gfc-hint">' + esc(hintText()) + '</p>' +
        '</div>' +
        '<div class="gfc-mobile" aria-hidden="' + (m.mobile ? 'false' : 'true') + '">' +
          '<div class="gfc-mobile-top">' + (showCounter ? counterHtml(heroIndex + 1, items.length) : '') + '</div>' +
          '<div class="gfc-mobile-hero" data-photo-scope data-photo-item="' + heroIndex + '" data-active-photo="' + heroPhotoIdx + '"' +
            ' role="group" aria-label="' + esc((hero.title || 'Personal Interests') + ' photos') + '" style="border-radius:' + rounded + 'px">' +
            slidesHtml(hero, heroPhotoIdx) + photoUiHtml(hero, heroPhotoIdx) +
          '</div>' +
          '<div class="gfc-mobile-info">' +
            '<p class="gfc-kicker">' + esc(meta) + '</p>' +
            '<h2 class="gfc-title">' + esc(title) + '</h2>' +
            '<p class="gfc-desc">' + esc(description) + '</p>' +
            '<div class="gfc-caption-wrap">' +
              '<p class="gfc-caption-label">Now looking at</p>' +
              '<p class="gfc-caption-title">' + esc(hero.title || '') + '</p>' +
              '<p class="gfc-caption" data-gfc-caption-mobile>' + esc(hero.caption || '') + '</p>' +
            '</div>' +
          '</div>' +
          '<div class="gfc-mobile-rail">' + mobileThumbs + '</div>' +
        '</div>';
    }

    /* ---------- text transitions ---------- */

    function revertCaptionSplit() {
      if (captionSplit) {
        try { captionSplit.revert(); } catch (e) {}
        captionSplit = null;
      }
    }

    function killCaptionTween() {
      if (captionTween) {
        try { captionTween.kill(); } catch (e) {}
        captionTween = null;
      }
    }

    function setCaptionText(nextTitle, nextCaption) {
      var titleEl = root.querySelector(isMobile() ? '.gfc-mobile-info .gfc-caption-title' : '.gfc-info .gfc-caption-title');
      var captionEl = getCaptionEl();
      if (titleEl) titleEl.textContent = nextTitle || '';
      if (captionEl) captionEl.textContent = nextCaption || '';
      shownCaption = nextCaption || '';
    }

    function animateCaptionSwap(nextTitle, nextCaption) {
      var el = getCaptionEl();
      if (reduced || nextCaption === shownCaption || !el || typeof gsap === 'undefined') {
        killCaptionTween();
        revertCaptionSplit();
        setCaptionText(nextTitle, nextCaption);
        animateCaptionIn();
        return;
      }
      killCaptionTween();
      captionTween = gsap.to(el, {
        opacity: 0,
        y: -8,
        duration: captionFadeDuration,
        ease: 'power2.in',
        onComplete: function () {
          revertCaptionSplit();
          setCaptionText(nextTitle, nextCaption);
          animateCaptionIn();
        }
      });
    }

    function animateCaptionIn() {
      var el = getCaptionEl();
      if (!el) return;
      if (reduced || typeof gsap === 'undefined' || typeof SplitText === 'undefined') {
        revertCaptionSplit();
        if (typeof gsap !== 'undefined') gsap.set(el, { opacity: 1, y: 0, clearProps: 'transform' });
        else { el.style.opacity = '1'; el.style.transform = 'none'; }
        return;
      }
      killCaptionTween();
      revertCaptionSplit();
      try { gsap.set(el, { opacity: 1, y: 0 }); } catch (e) {}
      try {
        captionSplit = new SplitText(el, { type: 'lines', linesClass: 'gfc-line', mask: 'lines' });
        var lines = captionSplit.lines;
        if (lines && lines.length) {
          gsap.set(lines, { yPercent: 100 });
          captionTween = gsap.to(lines, {
            yPercent: 0,
            duration: captionRevealDuration,
            stagger: captionLineStagger,
            ease: 'power3.out',
            onComplete: function () {
              var cur = getCaptionEl();
              revertCaptionSplit();
              if (cur && typeof gsap !== 'undefined') {
                try { gsap.set(cur, { opacity: 1, y: 0, clearProps: 'transform' }); } catch (e) {}
              }
            }
          });
        } else {
          revertCaptionSplit();
        }
      } catch (e) {
        revertCaptionSplit();
        if (typeof gsap !== 'undefined') gsap.set(el, { opacity: 1, y: 0 });
        else { el.style.opacity = '1'; el.style.transform = 'none'; }
      }
    }

    /* ---------- per-topic photo carousel ---------- */

    function setPhotoActive(scope, idx, dir, animate) {
      if (!scope) return;
      var slides = Array.prototype.slice.call(scope.querySelectorAll('[data-photo-slide]'));
      if (!slides.length) return;
      var count = slides.length;
      idx = clampPhoto(idx, count);
      var prevIdx = scope.dataset.activePhoto !== undefined ? Number(scope.dataset.activePhoto) : 0;
      if (!Number.isFinite(prevIdx)) prevIdx = 0;
      prevIdx = clampPhoto(prevIdx, count);
      var prevSlide = slides[prevIdx];
      var nextSlide = slides[idx];

      if (!animate || reduced || typeof gsap === 'undefined' || prevIdx === idx) {
        slides.forEach(function (s, i) {
          s.classList.toggle('is-active', i === idx);
          if (typeof gsap !== 'undefined') {
            try { gsap.killTweensOf(s); gsap.set(s, { clearProps: 'opacity,transform,zIndex' }); } catch (e) {}
          } else {
            s.style.opacity = ''; s.style.transform = ''; s.style.zIndex = '';
          }
          if (i === idx) s.removeAttribute('aria-hidden'); else s.setAttribute('aria-hidden', 'true');
        });
      } else {
        try {
          slides.forEach(function (s) {
            gsap.killTweensOf(s);
            try { gsap.set(s, { clearProps: 'opacity,transform,zIndex' }); } catch (e) {}
          });
          prevSlide.classList.remove('is-active');
          nextSlide.classList.add('is-active');
          gsap.set(prevSlide, { zIndex: 2, opacity: 1, x: 0 });
          gsap.set(nextSlide, { zIndex: 1, opacity: 0, x: dir * 18 });
          gsap.to(prevSlide, {
            opacity: 0, x: -dir * 12, duration: 0.32, ease: 'power2.out',
            onComplete: function () {
              try { gsap.set(prevSlide, { clearProps: 'opacity,transform,zIndex' }); } catch (e) {}
            }
          });
          gsap.fromTo(nextSlide, { opacity: 0, x: dir * 18 }, {
            opacity: 1, x: 0, duration: 0.42, ease: 'power2.out',
            onComplete: function () {
              try { gsap.set(nextSlide, { clearProps: 'opacity,transform,zIndex' }); } catch (e) {}
            }
          });
          slides.forEach(function (s, i) {
            if (i === idx) s.removeAttribute('aria-hidden'); else s.setAttribute('aria-hidden', 'true');
          });
        } catch (e) {
          slides.forEach(function (s, i) {
            s.classList.toggle('is-active', i === idx);
            s.style.opacity = ''; s.style.transform = ''; s.style.zIndex = '';
            if (i === idx) s.removeAttribute('aria-hidden'); else s.setAttribute('aria-hidden', 'true');
          });
        }
      }

      scope.dataset.activePhoto = String(idx);
      var cur = scope.querySelector('[data-photo-current]');
      if (cur) cur.textContent = String(idx + 1);
      var dots = scope.querySelectorAll('[data-photo-dot]');
      for (var j = 0; j < dots.length; j++) {
        var on = j === idx;
        dots[j].classList.toggle('is-active', on);
        if (on) dots[j].setAttribute('aria-current', 'true');
        else dots[j].removeAttribute('aria-current');
      }
    }

    function goToPhoto(itemIndex, nextIdx, dir, animate) {
      var item = items[itemIndex];
      if (!item || item.photos.length < 2) return;
      var count = item.photos.length;
      var prev = clampPhoto(photoIndexes[itemIndex] || 0, count);
      nextIdx = clampPhoto(nextIdx, count);
      if (nextIdx === prev) return;
      photoIndexes[itemIndex] = nextIdx;
      var step = dir || (nextIdx > prev ? 1 : -1);
      if (!isMobile()) {
        var card = cardByIndex(itemIndex);
        if (card && opened && itemIndex === order[0]) setPhotoActive(card, nextIdx, step, animate);
      } else {
        var mh = root.querySelector('.gfc-mobile-hero[data-photo-item="' + itemIndex + '"]');
        if (mh) setPhotoActive(mh, nextIdx, step, animate);
      }
    }

    function syncCardPhotos() {
      orderedCards().forEach(function (card) {
        if (!card) return;
        var idx = Number(card.getAttribute('data-gfc-card'));
        var item = items[idx];
        if (!item) return;
        var active = (opened && idx === order[0]) ? clampPhoto(photoIndexes[idx] || 0, item.photos.length) : 0;
        setPhotoActive(card, active, 1, false);
      });
    }

    function applyDesktopStyles() {
      var m = layoutMetrics();
      if (m.mobile) return;
      var stage = root.querySelector('[data-gfc-stage]');
      if (stage) {
        stage.style.setProperty('--gfc-rail-x', m.railX + 'px');
        stage.style.setProperty('--gfc-t-w', m.tW + 'px');
        stage.style.setProperty('--gfc-h-w', m.hW + 'px');
        stage.style.setProperty('--gfc-stage-h', m.stageHeight + 'px');
      }
      var heroIndex = order[0];
      order.forEach(function (itemIndex, slot) {
        var card = cardByIndex(itemIndex);
        if (!card) return;
        var item = items[itemIndex];
        var style;
        if (!opened) {
          var w = m.stackWidth;
          var h = m.stackHeight;
          var left = (stageWidth / 2) - (w / 2);
          style = {
            position: 'absolute', left: left + 'px', top: '50%', width: w + 'px', height: h + 'px',
            borderRadius: (rounded * 0.75 * Math.max(m.scale, 0.8)) + 'px',
            transform: 'translateY(-50%) translate(' + (slot * stackOffsetX) + 'px,' + (slot * stackOffsetY) + 'px) rotate(' + (slot * stackRotation) + 'deg)',
            zIndex: String(items.length - slot)
          };
        } else {
          var box = slotBox(slot, m);
          style = {
            position: 'absolute', left: box.x + 'px', top: '50%', width: box.w + 'px', height: box.h + 'px',
            borderRadius: box.r + 'px', transform: 'translateY(calc(-50% + ' + box.y + 'px))', zIndex: String(box.z)
          };
        }
        Object.keys(style).forEach(function (k) { card.style[k] = style[k]; });
        var isHero = opened && itemIndex === heroIndex;
        card.classList.toggle('is-hero', isHero);
        card.classList.toggle('is-clickable', !isHero);
        card.setAttribute('role', isHero ? 'group' : 'button');
        card.setAttribute('aria-label', isHero
          ? ((item.title || 'Topic') + ' photo gallery')
          : (!opened ? ('Open Personal Interests, ' + items.length + ' cards') : ('Show ' + (item.title || 'topic'))));
        card.tabIndex = !opened ? (itemIndex === order[0] ? 0 : -1) : (isHero ? -1 : 0);
      });
      syncCardPhotos();
    }

    function updateChrome() {
      root.classList.toggle('is-open', opened);
      root.classList.toggle('is-mobile-mode', isMobile());
      var currentText = pad2(order[0] + 1);
      var counters = root.querySelectorAll('.gfc-counter');
      for (var i = 0; i < counters.length; i++) {
        counters[i].setAttribute('aria-label', 'Interest ' + (order[0] + 1) + ' of ' + items.length);
        var cur = counters[i].querySelector('.gfc-counter-current');
        if (cur) cur.textContent = currentText;
      }
      var hint = root.querySelector('.gfc-hint');
      if (hint) hint.textContent = hintText();
    }

    /* ---------- open / close / swap topics ---------- */

    function select(itemIndex) {
      if (destroyed || itemIndex === order[0] || isAnimating) return;
      if (!items[itemIndex]) return;
      var m = layoutMetrics();
      if (!m.mobile && typeof Flip !== 'undefined') {
        try { flipState = Flip.getState(orderedCards(), { props: 'borderRadius' }); } catch (e) { flipState = null; }
      } else {
        flipState = null;
      }
      var next = order.slice();
      var from = next.indexOf(itemIndex);
      if (from < 0) return;
      next[from] = next[0];
      next[0] = itemIndex;
      order = next;
      var nextItem = items[order[0]] || items[0];
      var nextCaption = nextItem ? (nextItem.caption || '') : '';
      var nextTitle = nextItem ? (nextItem.title || '') : '';

      if (m.mobile) {
        shownCaption = nextCaption;
        render();
        bind();
        animateCaptionIn();
        return;
      }

      applyDesktopStyles();
      updateChrome();
      animateCaptionSwap(nextTitle, nextCaption);

      var state = flipState;
      flipState = null;
      if (!state || reduced || typeof Flip === 'undefined') return;
      isAnimating = true;
      try {
        Flip.from(state, {
          duration: duration,
          ease: ease,
          absolute: true,
          nested: true,
          prune: true,
          props: 'borderRadius',
          onComplete: function () { isAnimating = false; },
          onInterrupt: function () { isAnimating = false; }
        });
      } catch (e) {
        isAnimating = false;
      }
    }

    function open() {
      var m = layoutMetrics();
      if (opened || isAnimating || stageWidth === 0 || m.mobile) return;
      if (reduced || typeof Flip === 'undefined') {
        opened = true;
        render();
        bind();
        animateCaptionIn();
        return;
      }
      var state = null;
      try { state = Flip.getState(orderedCards(), { props: 'borderRadius' }); } catch (e) { state = null; }
      opened = true;
      applyDesktopStyles();
      updateChrome();
      if (!state) return;
      isAnimating = true;
      requestAnimationFrame(function () {
        try {
          Flip.from(state, {
            duration: duration * 1.0,
            ease: ease,
            absolute: true,
            nested: true,
            prune: true,
            props: 'borderRadius',
            stagger: 0.04,
            onComplete: function () { isAnimating = false; },
            onInterrupt: function () { isAnimating = false; }
          });
        } catch (e) { isAnimating = false; }
      });
    }

    function close() {
      var m = layoutMetrics();
      if (!opened || isAnimating || m.mobile) return;
      if (reduced || typeof Flip === 'undefined') {
        opened = false;
        render();
        bind();
        animateCaptionIn();
        onClose();
        return;
      }
      var state = null;
      try { state = Flip.getState(orderedCards(), { props: 'borderRadius' }); } catch (e) { state = null; }
      opened = false;
      applyDesktopStyles();
      updateChrome();
      if (!state) { onClose(); return; }
      isAnimating = true;
      requestAnimationFrame(function () {
        try {
          Flip.from(state, {
            duration: duration * 0.9,
            ease: ease,
            absolute: true,
            nested: true,
            prune: true,
            props: 'borderRadius',
            stagger: { each: 0.035, from: 'end' },
            onComplete: function () { isAnimating = false; },
            onInterrupt: function () { isAnimating = false; }
          });
        } catch (e) { isAnimating = false; }
      });
      onClose();
    }

    /* ---------- events ---------- */

    function onRootClick(e) {
      if (Date.now() < suppressClickUntil) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      var ctrl = e.target && e.target.closest ? e.target.closest('[data-photo-prev],[data-photo-next],[data-photo-dot]') : null;
      if (ctrl && root.contains(ctrl)) {
        e.preventDefault();
        e.stopPropagation();
        var scope = ctrl.closest('[data-photo-scope]');
        if (!scope) return;
        var itemIndex = Number(scope.getAttribute('data-photo-item'));
        if (!Number.isFinite(itemIndex) || !items[itemIndex]) return;
        if (items[itemIndex].photos.length < 2) return;
        var cur = clampPhoto(photoIndexes[itemIndex] || 0, items[itemIndex].photos.length);
        if (ctrl.hasAttribute('data-photo-prev')) {
          goToPhoto(itemIndex, cur - 1, -1, true);
        } else if (ctrl.hasAttribute('data-photo-next')) {
          goToPhoto(itemIndex, cur + 1, 1, true);
        } else {
          var target = Number(ctrl.getAttribute('data-photo-dot'));
          if (Number.isFinite(target)) {
            var step = target >= cur ? 1 : -1;
            goToPhoto(itemIndex, target, step, true);
          }
        }
        return;
      }
      onCardClick(e);
    }

    function onCardClick(e) {
      var card = e.target && e.target.closest ? e.target.closest('[data-gfc-card]') : null;
      if (!card || !root.contains(card)) return;
      e.preventDefault();
      e.stopPropagation();
      var idx = Number(card.getAttribute('data-gfc-card'));
      if (!Number.isFinite(idx)) return;
      var m = layoutMetrics();
      if (m.mobile) {
        select(idx);
        return;
      }
      if (!opened) {
        open();
        return;
      }
      if (idx === order[0]) return;
      select(idx);
    }

    function onStageClick(e) {
      if (e.target && e.target.closest && e.target.closest('[data-gfc-card]')) return;
      if (e.target && e.target.closest && e.target.closest('.gfc-info')) return;
      close();
    }

    function onKeyDown(e) {
      if (destroyed) return;
      if (e.key === 'Escape') {
        if (opened) {
          e.preventDefault();
          e.stopPropagation();
          close();
        }
        return;
      }
      var active = document.activeElement;
      if (active && active.matches && active.matches('.gfc-card.is-clickable') &&
          (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar')) {
        e.preventDefault();
        e.stopPropagation();
        active.click();
        return;
      }
      var m = layoutMetrics();
      if (m.mobile || !opened) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (items.length < 2) return;
        e.preventDefault();
        if (e.key === 'ArrowDown') select(order[1]);
        else select(order[order.length - 1]);
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        var step = e.key === 'ArrowRight' ? 1 : -1;
        var heroItem = items[order[0]];
        if (heroItem && heroItem.photos.length > 1) {
          e.preventDefault();
          goToPhoto(order[0], (photoIndexes[order[0]] || 0) + step, step, true);
          return;
        }
        if (items.length < 2) return;
        e.preventDefault();
        if (step > 0) select(order[1]);
        else select(order[order.length - 1]);
      }
    }

    function onPointerDown(e) {
      if (destroyed) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (e.target && e.target.closest && e.target.closest('button')) return;
      var scope = e.target && e.target.closest
        ? e.target.closest('.gfc-card.is-hero[data-photo-scope], .gfc-mobile-hero[data-photo-scope]')
        : null;
      if (!scope || !root.contains(scope)) return;
      var itemIndex = Number(scope.getAttribute('data-photo-item'));
      if (!Number.isFinite(itemIndex) || !items[itemIndex] || items[itemIndex].photos.length < 2) return;
      drag = {
        scope: scope,
        itemIndex: itemIndex,
        startX: e.clientX,
        startY: e.clientY,
        pointerId: e.pointerId
      };
    }

    function endDrag(e, cancelled) {
      if (!drag) return;
      if (e && drag.pointerId !== undefined && e.pointerId !== undefined && e.pointerId !== drag.pointerId) return;
      var d = drag;
      drag = null;
      if (cancelled || !e) return;
      var dx = e.clientX - d.startX;
      var dy = e.clientY - d.startY;
      if (Math.abs(dx) >= 36 && Math.abs(dx) > Math.abs(dy)) {
        suppressClickUntil = Date.now() + 350;
        var step = dx < 0 ? 1 : -1;
        goToPhoto(d.itemIndex, (photoIndexes[d.itemIndex] || 0) + step, step, true);
      }
    }

    function onPointerUp(e) { endDrag(e, false); }
    function onPointerCancel(e) { endDrag(e, true); }

    function bind() {
      root.onclick = onRootClick;
      var stage = root.querySelector('[data-gfc-stage]');
      if (stage) stage.onclick = onStageClick;
    }

    function measure() {
      var cw = container.clientWidth || root.clientWidth || 0;
      var w = root.clientWidth || cw;
      var changedMode = (cw > 0 && cw <= MOBILE_MAX) !== (containerWidth > 0 && containerWidth <= MOBILE_MAX);
      containerWidth = cw;
      stageWidth = w;
      if (changedMode) {
        shownCaption = items[order[0]] ? (items[order[0]].caption || '') : shownCaption;
        opened = false;
        isAnimating = false;
        drag = null;
        render();
        bind();
        animateCaptionIn();
      } else if (!isMobile()) {
        applyDesktopStyles();
        updateChrome();
      }
    }

    /* ---------- lifecycle ---------- */

    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    root.addEventListener('pointerdown', onPointerDown);

    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(function () { if (!destroyed) measure(); });
      ro.observe(root);
    } else {
      window.addEventListener('resize', measure);
    }

    render();
    bind();
    requestAnimationFrame(function () {
      if (destroyed) return;
      measure();
      animateCaptionIn();
    });

    return function destroy() {
      destroyed = true;
      drag = null;
      killCaptionTween();
      revertCaptionSplit();
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      root.removeEventListener('pointerdown', onPointerDown);
      if (ro) { try { ro.disconnect(); } catch (e) {} ro = null; }
      else { window.removeEventListener('resize', measure); }
      root.onclick = null;
      var stage = root.querySelector('[data-gfc-stage]');
      if (stage) stage.onclick = null;
      if (root.parentNode) root.parentNode.removeChild(root);
    };
  }

  window.mountGsapFlipCard = mount;

  window.mountInterestsFlip = function (rootEl) {
    if (!rootEl) return;
    var container = rootEl.querySelector ? (rootEl.querySelector('#interestsFlip') || rootEl) : rootEl;
    if (container && container.id !== 'interestsFlip') {
      var found = container.querySelector('#interestsFlip');
      if (found) container = found;
    }
    var data = (window.INTERESTS_DATA || []).map(function (it, i) {
      var photos = (it.photos || []).map(function (p) {
        return { src: p.src, alt: p.alt || it.title || '', pos: p.pos || '' };
      });
      if (!photos.length) photos = [{ src: '', alt: it.title || '', pos: '' }];
      return {
        id: i,
        title: it.title || '',
        caption: it.text || '',
        image: photos[0].src,
        alt: photos[0].alt,
        photos: photos
      };
    });
    if (container._gfcDestroy) { try { container._gfcDestroy(); } catch (e) {} }
    container._gfcDestroy = mount(container, {
      items: data,
      title: 'Personal Interests',
      meta: 'Off the clock / personal photos',
      description: 'Things I do away from class and work. These are my own photos.',
      backgroundColor: '#f8f3ea',
      textColor: '#26332a',
      rounded: 16,
      stackRotation: 2,
      thumbWidth: 104,
      thumbHeight: 118,
      heroWidth: 460,
      heroHeight: 570
    });
  };
})();
