// =====================================================================
// Zë — Storefront Scripts
// =====================================================================
window.API_ROOT = window.API_ROOT || 'https://ze-fashion-backend.onrender.com';
const API_ROOT = window.API_ROOT;

// Fallback image helper (safe relative path that always exists)
const ZE_FALLBACK_IMG = 'images/greenoxgirlstandingplaceholder.jpeg';

function zeSafeImg(src) {
  if (!src || src === '/images/placeholder.png' || src === 'images/placeholder.png') {
    return ZE_FALLBACK_IMG;
  }
  return src;
}

// ---------------------------------------------------------------------
// Global Toast Notification
// ---------------------------------------------------------------------
function showToast(message, isError = false) {
  document.querySelectorAll('.ze-toast').forEach(t => t.remove());
  const el = document.createElement('div');
  el.className = isError ? 'ze-toast ze-toast--error' : 'ze-toast';
  el.setAttribute('role', 'status');
  el.textContent = message;
  document.body.appendChild(el);

  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(12px)';
    setTimeout(() => el.remove(), 400);
  }, 3200);
}
window.showToast = showToast;

// ---------------------------------------------------------------------
// Product Card & Skeleton Builders
// ---------------------------------------------------------------------
window.zeProductCard = function (p, opts = {}) {
  const images = Array.isArray(p.images) && p.images.length > 0
    ? p.images
    : [p.image || p.image_url || ZE_FALLBACK_IMG];
  const img1 = zeSafeImg(images[0]);
  const img2 = images[1] ? zeSafeImg(images[1]) : null;
  const displayTitle = p.title || p.name || 'Zë Art Piece';
  const title = displayTitle.replace(/"/g, '&quot;');
  const safeTitleJS = displayTitle.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const idLiteral = typeof p.id === 'number'
    ? p.id
    : `'${String(p.id || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  const price = Number(p.price) || 0;
  const compareAt = Number(p.compare_at_price) || 0;
  const category = (p.category || opts.category || 'Zë Edit');

  let badgeHTML = '';
  if (compareAt > price) {
    badgeHTML = `<span class="zp-badge zp-badge--sale">Sale</span>`;
  } else if (opts.badge) {
    badgeHTML = `<span class="zp-badge">${opts.badge}</span>`;
  } else if (p.new_arrival) {
    badgeHTML = `<span class="zp-badge">New</span>`;
  }

  return `
    <article class="zp-card">
      <a href="product.html?id=${encodeURIComponent(p.id)}" class="zp-card__media">
        ${badgeHTML}
        <img src="${img1}" alt="${title}" loading="lazy" onerror="this.src='${ZE_FALLBACK_IMG}'">
        ${img2 ? `<img src="${img2}" alt="${title}" class="zp-card__alt" loading="lazy" onerror="this.style.display='none'">` : ''}
        <button type="button"
          class="zp-card__quick"
          onclick="event.preventDefault(); event.stopPropagation(); addToCart(${idLiteral}, '${safeTitleJS}', '${img1}', ${price})"
          aria-label="Add ${title} to bag">
          <span class="label">Quick Add</span>
          <span class="plus">+</span>
        </button>
      </a>
      <div class="zp-card__info">
        <div class="min-w-0">
          <a href="product.html?id=${encodeURIComponent(p.id)}" class="block">
            <h3 class="zp-card__title">${displayTitle}</h3>
          </a>
          <span class="zp-card__cat">${category}</span>
        </div>
        <div class="zp-card__price">
          ₦${price.toLocaleString()}
          ${compareAt > price ? `<s>₦${compareAt.toLocaleString()}</s>` : ''}
        </div>
      </div>
    </article>
  `;
};

window.zeSkeletons = function (count = 4) {
  return Array.from({ length: count }).map(() => `
    <div class="zp-card zp-skeleton" aria-hidden="true">
      <div class="zp-card__media"></div>
      <div class="sk-line"></div>
      <div class="sk-line short"></div>
    </div>
  `).join('');
};

// ---------------------------------------------------------------------
// Scroll Reveal Observer & Header / Navigation Interactions
// ---------------------------------------------------------------------
function initReveal() {
  const targets = document.querySelectorAll('.reveal, .img-reveal');
  if (!targets.length) return;

  if (!('IntersectionObserver' in window)) {
    targets.forEach(el => el.classList.add('is-visible'));
    return;
  }

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });

  targets.forEach(el => observer.observe(el));
}

function initActiveNav() {
  const path = window.location.pathname.split('/').pop() || 'index.html';
  document.querySelectorAll('.site-nav .nav-link, .mobile-menu__links a').forEach(link => {
    const href = link.getAttribute('href');
    if (href === path || (path === '' && href === 'index.html')) {
      link.classList.add('is-active');
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initReveal();
  initActiveNav();

  // Header scroll behaviour
  const siteHeader = document.getElementById('siteHeader');
  const legacyNav = !siteHeader ? document.querySelector('nav') : null;

  function onScroll() {
    const scrolled = window.scrollY > 40;
    if (siteHeader) {
      siteHeader.classList.toggle('is-scrolled', scrolled);
    } else if (legacyNav) {
      if (scrolled) {
        legacyNav.style.background = 'rgba(244, 235, 221, 0.96)';
        legacyNav.style.borderBottom = '1px solid rgba(36, 26, 25, 0.14)';
      } else {
        legacyNav.style.background = '';
        legacyNav.style.borderBottom = '';
      }
    }
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  // Mobile menu functionality
  const mobileMenuBtn = document.getElementById('mobileMenuBtn');
  const mobileMenu = document.getElementById('mobileMenu');
  const closeMenu = document.getElementById('closeMenu');

  function toggleMenu() {
    if (!mobileMenu) return;
    mobileMenu.classList.toggle('hidden');
    document.body.classList.toggle('no-scroll');
  }

  function closeMobileMenu() {
    if (!mobileMenu) return;
    mobileMenu.classList.add('hidden');
    document.body.classList.remove('no-scroll');
  }

  if (mobileMenuBtn && mobileMenu) {
    mobileMenuBtn.addEventListener('click', toggleMenu);
  }
  if (closeMenu && mobileMenu) {
    closeMenu.addEventListener('click', closeMobileMenu);
  }
  if (mobileMenu) {
    mobileMenu.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', closeMobileMenu);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !mobileMenu.classList.contains('hidden')) {
        closeMobileMenu();
      }
    });
  }

  // Waitlist overlay dismiss listener
  window.addEventListener('message', (event) => {
    if (event.data === 'closeOverlay') {
      const overlay = document.getElementById('waitlist-overlay');
      if (overlay) overlay.style.display = 'none';
      localStorage.setItem('devMode', 'true');
    }
  });

  // Newsletter forms
  document.querySelectorAll('.newsletter-form').forEach(form => {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = form.querySelector('input[type="email"]');
      const val = input ? input.value.trim() : '';
      if (!val || !val.includes('@')) {
        showToast('Please enter a valid email address.');
        return;
      }
      showToast('Welcome to the Zë list.');
      if (input) input.value = '';
    });
  });

  // Hero Slider Logic (supports dynamic slide hydration)
  window.initHeroSlider();

  // Lookbook Scroll Arrows
  const scrollLeftBtn = document.getElementById('scrollLeft');
  const scrollRightBtn = document.getElementById('scrollRight');
  const scrollContainer = document.getElementById('lookbookContainer');

  if (scrollLeftBtn && scrollRightBtn && scrollContainer) {
    scrollLeftBtn.addEventListener('click', () => {
      scrollContainer.scrollBy({ left: -420, behavior: 'smooth' });
    });
    scrollRightBtn.addEventListener('click', () => {
      scrollContainer.scrollBy({ left: 420, behavior: 'smooth' });
    });
  }
});

let zeHeroSlideInterval = null;
let zeHeroControlsBound = false;

window.initHeroSlider = function () {
  const sliderEl = document.getElementById('hero-slider');
  if (!sliderEl) return;

  const slides = sliderEl.querySelectorAll('.hero-slide');
  const dots = document.querySelectorAll('.slider-dot');
  const prevBtn = document.getElementById('prev-slide');
  const nextBtn = document.getElementById('next-slide');
  const heroCurrent = document.getElementById('heroCurrent');
  const heroTotal = document.getElementById('heroTotal');
  let currentSlide = 0;

  if (zeHeroSlideInterval) {
    clearInterval(zeHeroSlideInterval);
    zeHeroSlideInterval = null;
  }

  if (heroTotal) {
    heroTotal.textContent = String(Math.max(slides.length, 1)).padStart(2, '0');
  }

  function showSlide(index) {
    const currentSlides = sliderEl.querySelectorAll('.hero-slide');
    const currentDots = document.querySelectorAll('.slider-dot');
    if (!currentSlides.length) return;
    const safeIdx = ((index % currentSlides.length) + currentSlides.length) % currentSlides.length;

    currentSlides.forEach(slide => slide.classList.remove('active'));
    currentDots.forEach(dot => {
      dot.classList.remove('active');
      void dot.offsetWidth;
    });

    currentSlides[safeIdx].classList.add('active');
    if (currentDots[safeIdx]) currentDots[safeIdx].classList.add('active');
    if (heroCurrent) heroCurrent.textContent = String(safeIdx + 1).padStart(2, '0');
    currentSlide = safeIdx;
  }

  function nextSlide() {
    const count = sliderEl.querySelectorAll('.hero-slide').length || 1;
    showSlide((currentSlide + 1) % count);
  }

  function prevSlide() {
    const count = sliderEl.querySelectorAll('.hero-slide').length || 1;
    showSlide((currentSlide - 1 + count) % count);
  }

  function startSlideShow() {
    if (zeHeroSlideInterval) clearInterval(zeHeroSlideInterval);
    const count = sliderEl.querySelectorAll('.hero-slide').length;
    if (count > 1) {
      zeHeroSlideInterval = setInterval(nextSlide, 6000);
    }
  }

  function resetSlideShow() {
    clearInterval(zeHeroSlideInterval);
    startSlideShow();
  }

  if (!zeHeroControlsBound) {
    zeHeroControlsBound = true;
    nextBtn?.addEventListener('click', () => {
      nextSlide();
      resetSlideShow();
    });
    prevBtn?.addEventListener('click', () => {
      prevSlide();
      resetSlideShow();
    });
  }

  dots.forEach((dot, index) => {
    dot.onclick = () => {
      showSlide(index);
      resetSlideShow();
    };
  });

  showSlide(0);
  startSlideShow();
};

// Smooth scrolling for in-page hash anchors
document.querySelectorAll('a[href^="#"]').forEach(anchor => {
  anchor.addEventListener('click', function (e) {
    const href = this.getAttribute('href');
    if (!href || href === '#') return;
    const target = document.querySelector(href);
    if (target) {
      e.preventDefault();
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
});

// ---------------------------------------------------------------------
// Cart Functionality
// ---------------------------------------------------------------------
async function syncCart(pushEmpty = false) {
  const token = sessionStorage.getItem('ze_token');
  if (!token) return;

  const localCart = JSON.parse(localStorage.getItem('ze_cart_v2') || '[]');
  if (localCart.length > 0 || pushEmpty) {
    try {
      await fetch(API_ROOT + '/api/cart', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ items: localCart })
      });
    } catch (e) { console.error(e); }
    if (pushEmpty && localCart.length === 0) return;
  }

  try {
    const res = await fetch(API_ROOT + '/api/cart', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    const data = await res.json();
    if (data.items) {
      localStorage.setItem('ze_cart_v2', JSON.stringify(data.items));
      updateCartCount();
      window.dispatchEvent(new CustomEvent('ze:cart-updated'));
    }
  } catch (e) { console.error(e); }
}
window.syncCart = syncCart;

window.addToCart = async function (id, title, image, price, opts = {}) {
  let cart = JSON.parse(localStorage.getItem('ze_cart_v2') || '[]');
  const safeImage = zeSafeImg(image);
  const safeTitle = title || 'Zë Art Piece';
  const size = opts.size || '';
  const color = opts.color || '';
  const qtyToAdd = Math.max(1, Number(opts.quantity) || 1);
  const existing = cart.find(item => String(item.id) === String(id) && (item.size || '') === size);
  if (existing) {
    existing.quantity = (existing.quantity || 1) + qtyToAdd;
  } else {
    cart.push({
      id: id,
      title: safeTitle,
      name: safeTitle,
      image: safeImage,
      price: price,
      size: size || undefined,
      color: color || undefined,
      quantity: qtyToAdd
    });
  }
  localStorage.setItem('ze_cart_v2', JSON.stringify(cart));
  showToast(qtyToAdd > 1 ? `Added ${qtyToAdd} × "${safeTitle}" to your bag` : `Added "${safeTitle}" to your bag`);
  updateCartCount();
  window.dispatchEvent(new CustomEvent('ze:cart-updated'));
  await syncCart();
};

function updateCartCount() {
  const cart = JSON.parse(localStorage.getItem('ze_cart_v2') || '[]');
  const count = cart.reduce((acc, item) => acc + (item.quantity || 1), 0);
  document.querySelectorAll('.cart-count').forEach(el => {
    el.textContent = count;
    el.style.display = count > 0 ? 'inline-flex' : 'none';
  });
}
window.updateCartCount = updateCartCount;

// Check for Google Login Token
const urlParams = new URLSearchParams(window.location.search);
const googleToken = urlParams.get('token');
const userStr = urlParams.get('user');

if (googleToken && userStr) {
  try {
    const user = JSON.parse(decodeURIComponent(userStr));
    sessionStorage.setItem('ze_token', googleToken);
    sessionStorage.setItem('ze_user', JSON.stringify(user));
    window.history.replaceState({}, document.title, window.location.pathname);
    window.location.href = 'index.html';
  } catch (e) {
    console.error('Error parsing user data', e);
  }
}

function zeEscapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function zeSafeMediaUrl(url) {
  const trimmed = String(url || '').trim();
  if (!trimmed) return '';
  if (/^\/api\/media\/asset\/[0-9a-f-]+$/i.test(trimmed)) {
    const base = typeof API_ROOT === 'string' ? API_ROOT.replace(/\/$/, '') : '';
    return `${base}${trimmed}`;
  }
  if (/^(https?:\/\/|images\/|\/images\/|Logo\.png)/i.test(trimmed)) {
    return trimmed;
  }
  return '';
}

function zeFormatEditorialTitle(text) {
  const escaped = zeEscapeHtml(text || '');
  return escaped
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/\r?\n/g, '<br>');
}

function applySiteMedia(media) {
  if (!media || typeof media !== 'object') return;
  const slots = media.slots || {};
  const isAdminOrWaitlist = /(admin|waitlist)\.html/i.test(window.location.pathname);

  // 1. Optional global site background
  if (!isAdminOrWaitlist && document.body) {
    const globalBg = slots.site_global_bg;
    const globalUrl = globalBg && Number(globalBg.is_active) === 1 ? zeSafeMediaUrl(globalBg.image_url) : '';
    if (globalUrl) {
      document.body.style.setProperty('--site-bg-image', `url("${globalUrl.replace(/"/g, '%22')}")`);
      document.body.classList.add('has-site-bg');
    } else {
      document.body.classList.remove('has-site-bg');
      document.body.style.removeProperty('--site-bg-image');
    }
  }

  // 2. Named background banners (.page-hero & manifesto)
  document.querySelectorAll('[data-media-bg]').forEach(el => {
    const key = el.getAttribute('data-media-bg');
    let slot = key ? slots[key] : null;
    if ((!slot || Number(slot.is_active) !== 1 || !zeSafeMediaUrl(slot.image_url)) && (el.classList.contains('page-hero') || el.classList.contains('ze-open-lookbook'))) {
      slot = slots.all_banners_bg;
    }
    const safeUrl = slot && Number(slot.is_active) === 1 ? zeSafeMediaUrl(slot.image_url) : '';
    if (el.classList.contains('theme-burgundy') || el.classList.contains('ze-manifesto')) {
      if (safeUrl) {
        el.style.setProperty('--section-bg-image', `url("${safeUrl.replace(/"/g, '%22')}")`);
        el.classList.add('has-section-bg');
      } else {
        el.classList.remove('has-section-bg');
        el.style.removeProperty('--section-bg-image');
      }
      return;
    }
    if (safeUrl) {
      el.style.setProperty('--hero-bg-image', `url("${safeUrl.replace(/"/g, '%22')}")`);
      el.classList.add('has-media-bg');
    } else {
      el.classList.remove('has-media-bg');
      el.style.removeProperty('--hero-bg-image');
    }
  });

  // 3. Named editorial / split-panel <img> slots
  document.querySelectorAll('img[data-media-slot]').forEach(img => {
    const key = img.getAttribute('data-media-slot');
    const slot = key ? slots[key] : null;
    if (!slot) return;
    const safeUrl = Number(slot.is_active) === 1 ? zeSafeMediaUrl(slot.image_url) : '';
    if (safeUrl) {
      img.src = safeUrl;
      if (slot.alt_text) img.alt = slot.alt_text;
      img.classList.remove('hidden');
    } else {
      img.classList.add('hidden');
    }
  });

  // 4. Homepage Hero Banner Slider
  const heroSlider = document.getElementById('hero-slider');
  const heroDots = document.getElementById('heroDots');
  if (heroSlider && Array.isArray(media.hero_banner)) {
    const slides = media.hero_banner;
    if (slides.length > 0) {
      heroSlider.innerHTML = slides.map((s, idx) => {
        const bgUrl = zeSafeMediaUrl(s.image_url);
        const mediaStyle = bgUrl ? `background-image:url('${bgUrl.replace(/'/g, '%27')}')` : 'background: radial-gradient(circle at 75% 30%, rgba(110,31,43,0.45), #241A19 72%)';
        const cta1 = s.cta_text && s.cta_href
          ? `<a href="${zeEscapeHtml(s.cta_href)}" class="btn-light">${zeEscapeHtml(s.cta_text)}</a>`
          : '';
        const cta2 = s.secondary_cta_text && s.secondary_cta_href
          ? `<a href="${zeEscapeHtml(s.secondary_cta_href)}" class="btn-outline">${zeEscapeHtml(s.secondary_cta_text)}</a>`
          : '';
        return `
          <div class="hero-slide ${idx === 0 ? 'active' : ''}">
            <div class="hero-slide__media" style="${mediaStyle}"></div>
            <div class="hero-slide__shade"></div>
            <div class="hero-slide__content">
              <div class="slide-content max-w-3xl">
                ${s.eyebrow ? `<span class="eyebrow eyebrow--line">${zeEscapeHtml(s.eyebrow)}</span>` : ''}
                <h2 class="hero-title mt-6">${zeFormatEditorialTitle(s.title || 'Zë')}</h2>
                ${s.subtitle ? `<p class="lede mt-6 max-w-md">${zeEscapeHtml(s.subtitle)}</p>` : ''}
                ${(cta1 || cta2) ? `<div class="flex flex-wrap gap-4 mt-10">${cta1}${cta2}</div>` : ''}
              </div>
            </div>
          </div>
        `;
      }).join('');
      if (heroDots) {
        heroDots.innerHTML = slides.map((_, idx) =>
          `<button class="slider-dot ${idx === 0 ? 'active' : ''}" data-index="${idx}" aria-label="Slide ${idx + 1}"></button>`
        ).join('');
      }
    } else {
      heroSlider.innerHTML = `
        <div class="hero-slide active">
          <div class="hero-slide__media" style="background: radial-gradient(ellipse at 70% 25%, rgba(110,31,43,0.45), #241A19 72%)"></div>
          <div class="hero-slide__shade"></div>
          <div class="hero-slide__content">
            <div class="slide-content max-w-3xl">
              <span class="eyebrow eyebrow--line">Zë Fashion · Est. 2025</span>
              <h2 class="hero-title mt-6">Clothing with a<br><em>point of view.</em></h2>
              <div class="flex flex-wrap gap-4 mt-10">
                <a href="collections.html" class="btn-light">Explore Collections</a>
                <a href="lookbook.html" class="btn-outline">View Lookbook</a>
              </div>
            </div>
          </div>
        </div>
      `;
      if (heroDots) heroDots.innerHTML = '<button class="slider-dot active" data-index="0" aria-label="Slide 1"></button>';
    }
    if (typeof window.initHeroSlider === 'function') {
      window.initHeroSlider();
    }
  }

  // 5. Homepage Lookbook Teaser Grid (first 4 lookbook items)
  const homeLookbookGrid = document.getElementById('homeLookbookGrid');
  if (homeLookbookGrid && Array.isArray(media.lookbook)) {
    const previewLooks = media.lookbook.slice(0, 4);
    if (previewLooks.length > 0) {
      homeLookbookGrid.innerHTML = previewLooks.map((item, i) => {
        const url = zeSafeMediaUrl(item.image_url) || ZE_FALLBACK_IMG;
        const offsetCls = i % 2 === 1 ? ' md:mt-20' : '';
        const eyebrow = item.eyebrow || `Look ${String(i + 1).padStart(2, '0')}`;
        const title = item.title || 'Editorial Study';
        return `
          <a href="${zeEscapeHtml(item.cta_href || 'lookbook.html')}" class="tile aspect-3/4${offsetCls}">
            <img src="${url}" alt="${zeEscapeHtml(item.alt_text || title)}" loading="lazy">
            <div class="tile__shade" style="opacity:.65"></div>
            <div class="tile__label"><div><span class="tile__index">${zeEscapeHtml(eyebrow)}</span><h3 class="mt-1 text-xl">${zeEscapeHtml(title)}</h3></div></div>
          </a>
        `;
      }).join('');
    } else {
      homeLookbookGrid.innerHTML = '<p class="col-span-full text-center text-[#241A19]/65 py-12 font-serif italic text-xl">Lookbook curation in preparation.</p>';
    }
  }

  // 6. Lookbook Page Runway Reel & Heading
  const lookbookContainer = document.getElementById('lookbookContainer');
  if (lookbookContainer && Array.isArray(media.lookbook)) {
    const looks = media.lookbook;
    const heading = document.getElementById('lookbookHeading');
    if (heading) {
      heading.textContent = looks.length > 0
        ? `Looks 01 — ${String(looks.length).padStart(2, '0')}`
        : 'Looks Archive';
    }
    if (looks.length > 0) {
      lookbookContainer.innerHTML = looks.map((item, idx) => {
        const url = zeSafeMediaUrl(item.image_url) || ZE_FALLBACK_IMG;
        const href = item.cta_href || 'collections.html';
        const eyebrow = item.eyebrow || `Look ${String(idx + 1).padStart(2, '0')}`;
        const title = item.title || 'Editorial Study';
        const cta = item.cta_text || 'Shop';
        return `
          <div class="lookbook-item">
            <a href="${zeEscapeHtml(href)}" class="tile block">
              <img src="${url}" alt="${zeEscapeHtml(item.alt_text || title)}" class="w-full h-[64vh] object-cover" loading="lazy" />
              <div class="tile__shade"></div>
              <div class="tile__label">
                <div><span class="tile__index">${zeEscapeHtml(eyebrow)}</span><h3 class="mt-1">${zeEscapeHtml(title)}</h3></div>
                <span class="tile__cta">${zeEscapeHtml(cta)}</span>
              </div>
            </a>
          </div>
        `;
      }).join('');
    } else {
      lookbookContainer.innerHTML = '<div class="w-full text-center py-20 border border-[#241A19]/15 bg-[#FFFDF8]"><p class="font-serif italic text-2xl text-[#241A19]/75">No lookbook studies currently published.</p></div>';
    }
  }

  // 7. Lookbook Page Still Life Grid
  const lookbookStillGrid = document.getElementById('lookbookStillGrid');
  if (lookbookStillGrid && Array.isArray(media.lookbook_still)) {
    const stills = media.lookbook_still;
    if (stills.length > 0) {
      lookbookStillGrid.innerHTML = stills.map((item, idx) => {
        const url = zeSafeMediaUrl(item.image_url) || ZE_FALLBACK_IMG;
        const staggerCls = idx % 2 === 1 ? ' md:mt-14' : '';
        return `<div class="tile aspect-3/4${staggerCls} reveal is-visible"><img src="${url}" alt="${zeEscapeHtml(item.alt_text || item.title || 'Still life detail')}" loading="lazy"></div>`;
      }).join('');
    } else {
      lookbookStillGrid.innerHTML = '<p class="col-span-full text-center text-[#241A19]/65 py-10 font-serif italic text-xl">Detail studies are being updated.</p>';
    }
  }

  window.dispatchEvent(new CustomEvent('ze:media-hydrated', { detail: { media } }));
}

async function hydrateSiteMedia() {
  if (/admin\.html/i.test(window.location.pathname)) return;
  try {
    const cached = localStorage.getItem('ze_site_media_v1');
    if (cached) {
      applySiteMedia(JSON.parse(cached));
    }
  } catch (e) { /* ignore malformed cache */ }

  try {
    const res = await fetch(`${API_ROOT}/api/media`, { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    localStorage.setItem('ze_site_media_v1', JSON.stringify(data));
    applySiteMedia(data);
  } catch (err) {
    console.warn('Site media sync skipped:', err.message);
  }
}

document.addEventListener('DOMContentLoaded', async () => {
  updateCartCount();
  hydrateSiteMedia();
  syncCart();
});

// ---------------------------------------------------------------------
// PLP Logic (Collections / Men / Women / Kids Pages)
// ---------------------------------------------------------------------
if (window.location.pathname.match(/(collections|men|women|kids)\.html/)) {
  let currentPage = 1;
  let loading = false;
  let hasMore = true;
  let currentSort = '';
  let loadedCount = 0;

  function getProductGrid() {
    return document.getElementById('plpProductGrid')
      || document.querySelector('.grid.grid-cols-2.md\\:grid-cols-3')
      || document.querySelector('.grid.grid-cols-2.lg\\:grid-cols-4');
  }

  async function loadProducts(reset = false) {
    const productGrid = getProductGrid();
    if (!productGrid) return;

    const params = new URLSearchParams(window.location.search);
    const path = window.location.pathname;
    if (path.includes('women.html')) params.set('category', 'women');
    else if (path.includes('men.html')) params.set('category', 'men');
    else if (path.includes('kids.html')) params.set('category', 'kids');

    const cat = params.get('category');
    if (!cat && path.includes('collections.html')) return;

    if (loading || (!hasMore && !reset)) return;
    loading = true;

    if (reset) {
      currentPage = 1;
      hasMore = true;
      loadedCount = 0;
      productGrid.innerHTML = window.zeSkeletons(6);
    }

    const queryParams = new URLSearchParams();
    if (cat === 'new-arrivals') {
      queryParams.set('new_arrival', 'true');
    } else if (cat) {
      queryParams.set('category', cat);
    }
    if (currentSort) {
      queryParams.set('sort', currentSort);
    }
    queryParams.set('page', currentPage);
    queryParams.set('limit', 12);

    try {
      const res = await fetch(`${API_ROOT}/api/products?${queryParams.toString()}`);
      const data = await res.json();
      const items = data.items || (Array.isArray(data) ? data : []);

      if (reset) productGrid.innerHTML = '';

      if (items.length === 0) {
        hasMore = false;
        if (currentPage === 1) {
          productGrid.innerHTML = `
            <div class="col-span-full text-center py-20 border border-[#241A19]/15 bg-[#FFFDF8]">
              <span class="eyebrow">In Preparation</span>
              <h3 class="font-serif text-3xl text-[#241A19] mt-4 mb-3">Art Pieces arriving soon</h3>
              <p class="lede max-w-md mx-auto mb-8">New releases for this category are currently being prepared. Explore all collections or join the Zë list for updates.</p>
              <a href="collections.html" class="btn-outline">Explore Collections</a>
            </div>
          `;
        }
      } else {
        productGrid.insertAdjacentHTML('beforeend', items.map(p => window.zeProductCard(p, { category: cat })).join(''));
        loadedCount += items.length;
        currentPage++;
        if (items.length < 12) hasMore = false;
        window.dispatchEvent(new CustomEvent('ze:products-rendered', { detail: { container: productGrid } }));
      }

      const countEl = document.getElementById('plpCountLabel');
      if (countEl) {
        countEl.textContent = loadedCount > 0
          ? `${loadedCount} ${loadedCount === 1 ? 'Art Piece' : 'Art Pieces'} Shown`
          : 'Selected Pieces';
      }
    } catch (e) {
      console.error(e);
      if (reset) {
        productGrid.innerHTML = '<p class="col-span-full text-center text-[#8C8175] py-12">Unable to load the catalog right now. Please try again shortly.</p>';
      }
      showToast('Unable to load collection pieces', true);
    } finally {
      loading = false;
    }
  }

  function highlightActiveCategory() {
    const params = new URLSearchParams(window.location.search);
    const category = params.get('category');

    document.querySelectorAll('.collection-card, .filter-pill').forEach(el => {
      el.classList.remove('ring-4', 'ring-gold', 'is-active');
      const href = el.getAttribute('href') || '';
      if (category && href.includes(`category=${category}`)) {
        el.classList.add('is-active');
      } else if (!category && (href === 'collections.html' || href === '?')) {
        el.classList.add('is-active');
      }
    });
  }

  window.addEventListener('scroll', () => {
    if ((window.innerHeight + window.scrollY) >= document.body.offsetHeight - 800) {
      loadProducts();
    }
  }, { passive: true });

  document.addEventListener('DOMContentLoaded', () => {
    highlightActiveCategory();
    const params = new URLSearchParams(window.location.search);
    const categoryCards = document.getElementById('categoryCards');
    const plpToolbar = document.getElementById('plpToolbar');
    const sortSelect = document.getElementById('plpSortSelect');
    const pageTitle = document.getElementById('plpHeroTitle') || document.querySelector('.page-hero h1, .ze-open-collections h1, .ze-open-dept h1') || document.querySelector('h1');
    const pageSubtitle = document.getElementById('plpHeroSub') || document.querySelector('.page-hero p, .ze-open-collections p.lede, .ze-open-dept p.lede') || document.querySelector('.text-xl.text-gray-400');

    if (sortSelect) {
      sortSelect.addEventListener('change', (e) => {
        currentSort = e.target.value || '';
        loadProducts(true);
      });
    }

    let category = params.get('category');
    const path = window.location.pathname;
    if (path.includes('women.html')) category = 'women';
    else if (path.includes('men.html')) category = 'men';
    else if (path.includes('kids.html')) category = 'kids';

    const copyMap = {
      men: { title: 'Men', sub: 'Considered garments for everyday and statement wear, made with attention to structure, fit and personal expression.' },
      women: { title: 'Women', sub: 'Thoughtfully made clothing that moves between understated simplicity and expressive form.' },
      kids: { title: 'Kids', sub: 'Practical, well-made clothing designed with care for comfort, movement and character.' },
      wardrobe: { title: 'The Wardrobe', sub: 'Foundational silhouettes, versatile separates and considered daily pieces.' },
      curations: { title: 'Curations', sub: 'Focused creative themes explored through form, texture and colour.' },
      accents: { title: 'Accents', sub: 'Finishing details, leather pieces, fragrance and thoughtful objects.' },
      'new-arrivals': { title: 'New Arrivals', sub: 'Recent releases from Zë, bringing together structure, warmth and intent.' }
    };

    if (category) {
      if (categoryCards) categoryCards.classList.add('hidden');
      if (plpToolbar) plpToolbar.classList.remove('hidden');
      const info = copyMap[category] || {
        title: category.charAt(0).toUpperCase() + category.slice(1).replace(/-/g, ' '),
        sub: `Explore our ${category.replace(/-/g, ' ')} selection.`
      };
      if (pageTitle) pageTitle.textContent = info.title;
      if (pageSubtitle) pageSubtitle.textContent = info.sub;
      loadProducts(true);
    } else {
      if (categoryCards) categoryCards.classList.remove('hidden');
      if (plpToolbar) plpToolbar.classList.add('hidden');
      if (pageTitle) pageTitle.textContent = 'Zë Collections';
      if (pageSubtitle) pageSubtitle.textContent = 'Clothing shaped by perspective — moving cleanly between foundational pieces and expressive statements.';
      const productGrid = getProductGrid();
      if (productGrid) productGrid.innerHTML = '';
    }
  });
}

// ---------------------------------------------------------------------
// Authentication Handlers & User Menu
// ---------------------------------------------------------------------
(function () {
  const signInForm = document.getElementById('signInForm');
  if (signInForm) {
    signInForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      const email = document.getElementById('email').value.trim();
      const password = document.getElementById('password').value;
      if (!email || !password) { showToast('Enter email and password'); return; }

      try {
        const res = await fetch(API_ROOT + '/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password })
        });
        const data = await res.json();

        if (!res.ok) {
          showToast(data.error || 'Sign in failed');
          return;
        }

        sessionStorage.setItem('ze_token', data.token);
        sessionStorage.setItem('ze_user', JSON.stringify(data.user || {}));
        showToast('Signed in successfully');
        await syncCart();

        const redirectTarget = new URLSearchParams(window.location.search).get('redirect');
        if (redirectTarget) {
          setTimeout(() => window.location.href = redirectTarget, 800);
        } else if (data.user?.role === 'admin') {
          setTimeout(() => window.location.href = 'admin.html', 800);
        } else {
          setTimeout(() => window.location.href = 'index.html', 800);
        }
      } catch (err) {
        console.error(err);
        showToast('Login error');
      }
    });
  }

  const signUpForm = document.getElementById('signUpForm');
  if (signUpForm) {
    signUpForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      const name = document.getElementById('signup-name').value.trim();
      const email = document.getElementById('signup-email').value.trim();
      const password = document.getElementById('signup-password').value;

      try {
        const res = await fetch(API_ROOT + '/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, email, password })
        });
        const data = await res.json();
        if (!res.ok) { showToast(data.error || 'Sign up failed'); return; }

        showToast(data.message || 'Account created. Please verify your email.');

        if (data.devLink) {
          const linkContainer = document.createElement('div');
          linkContainer.className = 'mt-4 p-5 bg-[#FFFDF8] border border-[#6E1F2B] text-center';
          linkContainer.innerHTML = `
            <p class="text-[#241A19] font-serif text-lg mb-2">Verification Link (Demo Mode)</p>
            <a href="${data.devLink}" target="_blank" class="block w-full break-all text-[#6E1F2B] hover:text-[#241A19] underline p-3 bg-[#F4EBDD] text-sm">
              Click to Verify Account
            </a>
            <p class="text-xs text-[#8C8175] mt-3">Open this link to activate your account.</p>
          `;

          signUpForm.innerHTML = '';
          signUpForm.appendChild(linkContainer);

          const backBtn = document.createElement('button');
          backBtn.type = 'button';
          backBtn.className = 'mt-4 w-full text-center text-[#8C8175] hover:text-[#6E1F2B] text-xs uppercase tracking-[0.2em] underline';
          backBtn.textContent = 'Back to Sign In';
          backBtn.onclick = () => location.reload();
          signUpForm.appendChild(backBtn);
        } else {
          const signInContainer = document.getElementById('signInContainer');
          const signUpContainer = document.getElementById('signUpContainer');
          if (signInContainer && signUpContainer) {
            signUpContainer.classList.add('hidden');
            signInContainer.classList.remove('hidden');
          }
        }
      } catch (err) {
        console.error(err);
        showToast('Sign up error');
      }
    });
  }

  document.addEventListener('click', (e) => {
    if (e.target.id === 'signOutBtn' || e.target.closest('#signOutBtn') || e.target.classList.contains('signout')) {
      e.preventDefault();
      if (confirm('Are you sure you want to sign out?')) {
        sessionStorage.removeItem('ze_token');
        sessionStorage.removeItem('ze_user');
        localStorage.removeItem('ze_cart_v2');
        showToast('Signed out');
        setTimeout(() => window.location.href = 'index.html', 500);
      }
    }
  });

  function setupUserMenu() {
    try {
      const token = sessionStorage.getItem('ze_token');
      const user = JSON.parse(sessionStorage.getItem('ze_user') || '{}');
      if (!token) return;

      const signInLinks = document.querySelectorAll('a[href="signin.html"]');
      signInLinks.forEach(link => {
        link.href = 'account.html';
        const name = user.name ? user.name.split(' ')[0] : 'Account';
        if (link.querySelector('svg')) {
          link.title = `My Account (${name})`;
        } else {
          link.textContent = `My Account (${name})`;
        }
        const newLink = link.cloneNode(true);
        link.parentNode.replaceChild(newLink, link);
      });

      if (user.role === 'admin') {
        const navContainer = document.querySelector('.nav-icons') || document.querySelector('nav .flex.items-center.space-x-4');
        if (navContainer && !document.querySelector('a[href="admin.html"]')) {
          const adminLink = document.createElement('a');
          adminLink.href = 'admin.html';
          adminLink.className = 'text-[#241A19] hover:text-[#6E1F2B] transition-colors text-xs uppercase tracking-widest border border-[#241A19]/25 px-3 py-1 hover:border-[#6E1F2B]';
          adminLink.textContent = 'Admin';
          navContainer.insertBefore(adminLink, navContainer.firstChild);
        }
      }

      const mobileSignOutBtn = document.getElementById('mobileSignOutBtn');
      if (mobileSignOutBtn) {
        mobileSignOutBtn.classList.remove('hidden');
        mobileSignOutBtn.classList.add('signout');
      }
    } catch (e) { console.error('User menu setup error:', e); }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', setupUserMenu);
  } else {
    setupUserMenu();
  }
})();
