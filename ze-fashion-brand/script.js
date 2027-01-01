// =====================================================================
// ZË — Fashion Storefront Scripts
// =====================================================================
window.API_ROOT = window.API_ROOT || 'https://ze-fashion-backend.onrender.com';
const API_ROOT = window.API_ROOT;

const ZE_STAFF_ROLES = ['super_admin', 'admin', 'operations', 'stylist', 'content', 'finance'];
window.zeIsStaffRole = function (role) {
  return ZE_STAFF_ROLES.includes(String(role || '').toLowerCase());
};

window.zeIsPreorderMode = function (mode) {
  const m = String(mode || 'pre_order').toLowerCase();
  return m === 'pre_order' || m === 'preorder' || m === 'in_stock_and_preorder';
};

window.zeSellingModeLabel = function (mode) {
  switch (String(mode || 'pre_order').toLowerCase()) {
    case 'pre_order':
    case 'preorder':
      return 'Pre-order';
    case 'in_stock_and_preorder':
      return 'Ready & Pre-order';
    case 'ready_to_buy':
    case 'in_stock':
      return 'Ready to buy';
    case 'custom_wear':
      return 'Custom wear';
    case 'temporarily_unavailable':
      return 'Temporarily unavailable';
    case 'not_for_sale':
      return 'Archive / Not for sale';
    default:
      return 'Pre-order';
  }
};

window.zeExtractSizes = function (product) {
  if (Array.isArray(product?.sizes) && product.sizes.length) {
    return product.sizes.map(s => String(s).trim()).filter(Boolean);
  }
  if (Array.isArray(product?.variants) && product.variants.length) {
    const out = product.variants
      .map(v => (typeof v === 'string' ? v : (v?.size || v?.name || '')))
      .map(s => String(s).trim())
      .filter(Boolean);
    if (out.length) return [...new Set(out)];
  }
  return ['XS', 'S', 'M', 'L', 'XL'];
};

window.zeBuildPreorderTermsText = function (product, globalPreorder) {
  const mode = String(product?.selling_mode || 'pre_order').toLowerCase();
  if (!window.zeIsPreorderMode(mode)) return '';
  const openD = product?.preorder_open_date || globalPreorder?.open_date || globalPreorder?.default_open_date || '2026-12-13';
  const closeD = product?.preorder_close_date || globalPreorder?.close_date || globalPreorder?.default_close_date || '2027-01-13';
  const fulfil = product?.expected_fulfilment_text || globalPreorder?.expected_fulfilment || globalPreorder?.default_fulfilment_text || 'Expected delivery begins February 2027';
  return `Pre-order (${openD} to ${closeD}) · ${fulfil}`;
};

// Fallback image helper (safe relative path that always exists)
const ZE_FALLBACK_IMG = 'images/ze-empty.svg';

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
  if (isError) {
    el.style.borderColor = '#B0646D';
    el.style.background = '#4A1C22';
  }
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
function zeColorToHex(colorName) {
  const c = String(colorName || '').trim().toLowerCase();
  if (!c) return '#6B4C4F';
  if (c.includes('black') || c.includes('noir') || c.includes('onyx')) return '#1C1917';
  if (c.includes('white') || c.includes('chalk')) return '#F7F4EF';
  if (c.includes('cream') || c.includes('ivory') || c.includes('beige') || c.includes('ecru')) return '#E8D9C5';
  if (c.includes('burgundy') || c.includes('maroon') || c.includes('oxblood') || c.includes('wine')) return '#5A0E15';
  if (c.includes('brown') || c.includes('espresso') || c.includes('chocolate') || c.includes('cocoa')) return '#5C3A28';
  if (c.includes('olive') || c.includes('green') || c.includes('sage') || c.includes('emerald')) return '#4A5B44';
  if (c.includes('navy') || c.includes('blue') || c.includes('cobalt') || c.includes('denim')) return '#263B59';
  if (c.includes('gold') || c.includes('tan') || c.includes('sand') || c.includes('camel')) return '#C8A464';
  if (c.includes('grey') || c.includes('gray') || c.includes('charcoal') || c.includes('ash')) return '#777472';
  if (c.includes('red') || c.includes('crimson') || c.includes('scarlet')) return '#9E2424';
  if (c.includes('pink') || c.includes('blush') || c.includes('rose')) return '#C98B96';
  return '#6B4C4F';
}
window.zeColorToHex = zeColorToHex;

window.zeResolvePrice = function (p) {
  const mode = String(p?.selling_mode || 'pre_order').toLowerCase();
  const isPre = window.zeIsPreorderMode(mode);
  const rawPrice = Number(p?.price) || 0;
  const regPrice = Number(p?.regular_price) || rawPrice;
  const prePrice = Number(p?.preorder_price) > 0 ? Number(p.preorder_price) : 0;
  const rawCompare = Number(p?.compare_at_price) > 0 ? Number(p.compare_at_price) : 0;
  const isAlreadyEnriched = p && p.regular_price !== undefined;
  const effective = isAlreadyEnriched ? rawPrice : ((isPre && prePrice > 0) ? prePrice : rawPrice);
  const candidateCompare = (isPre && prePrice > 0 && regPrice > effective)
    ? Math.max(regPrice, rawCompare)
    : rawCompare;
  const compareAt = candidateCompare > effective ? candidateCompare : 0;
  return { price: effective, compareAt, hasSlash: compareAt > effective && effective > 0 };
};

window.zeProductCard = function (p, opts = {}) {
  const images = Array.isArray(p.images) && p.images.length > 0
    ? p.images
    : [p.image || p.image_url || ZE_FALLBACK_IMG];
  const img1 = zeSafeImg(images[0]);
  const img2 = images[1] ? zeSafeImg(images[1]) : null;
  const displayTitle = p.title || p.name || 'Art Piece';
  const title = displayTitle.replace(/"/g, '&quot;');
  const safeTitleJS = displayTitle.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const idLiteral = typeof p.id === 'number'
    ? p.id
    : `'${String(p.id || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  const { price, compareAt, hasSlash } = window.zeResolvePrice(p);
  const rawPalette = String(p.palette_name || '').trim();
  const paletteLabel = rawPalette
    ? (/palette/i.test(rawPalette) ? rawPalette : `${rawPalette} Palette`)
    : (p.category_name || p.category || opts.category || 'Art Piece');
  const sellingMode = String(p.selling_mode || 'pre_order').toLowerCase();
  const isUnavailable = sellingMode === 'temporarily_unavailable' || sellingMode === 'not_for_sale';

  // Extract deduplicated color swatches from variants
  const variantList = Array.isArray(p.variants) ? p.variants : [];
  const colorSet = [];
  const seenColors = new Set();
  for (const v of variantList) {
    const rawColor = String(v?.color || v?.colour || '').trim();
    if (!rawColor) continue;
    const key = rawColor.toLowerCase();
    if (!seenColors.has(key)) {
      seenColors.add(key);
      colorSet.push({ label: rawColor, hex: zeColorToHex(rawColor) });
    }
  }
  const visibleSwatches = colorSet.slice(0, 3);
  const extraCount = Math.max(0, colorSet.length - 3);
  const swatchesHTML = colorSet.length > 0
    ? `<span class="zp-card__swatches" aria-label="${colorSet.length} ${colorSet.length === 1 ? 'color' : 'colors'}">
        ${visibleSwatches.map(s => `<span class="zp-swatch" style="background:${s.hex}" title="${s.label.replace(/"/g, '&quot;')}"></span>`).join('')}
        ${extraCount > 0 ? `<span class="zp-swatch-more">+${extraCount}</span>` : ''}
      </span>`
    : '';

  let badgeHTML = '';
  if (sellingMode === 'temporarily_unavailable') {
    badgeHTML = `<span class="zp-badge zp-badge--unavailable">Unavailable</span>`;
  } else if (window.zeIsPreorderMode(sellingMode)) {
    badgeHTML = `<span class="zp-badge zp-badge--preorder">Pre-order</span>`;
  } else if (sellingMode === 'custom_wear') {
    badgeHTML = `<span class="zp-badge zp-badge--custom">Custom wear</span>`;
  } else if (compareAt > price) {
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
        ${isUnavailable ? '' : `<button type="button"
          class="zp-card__quick"
          onclick="event.preventDefault(); event.stopPropagation(); addToCart(${idLiteral}, '${safeTitleJS}', '${img1}', ${price}, { selling_mode: '${sellingMode}', compare_at_price: ${compareAt} })"
          aria-label="Add ${title} to bag">
          <span class="label">Quick Add</span>
          <span class="plus">+</span>
        </button>`}
      </a>
      <div class="zp-card__info">
        <a href="product.html?id=${encodeURIComponent(p.id)}" class="block min-w-0">
          <h3 class="zp-card__title">${displayTitle}</h3>
        </a>
        <div class="zp-card__price">
          ₦${price.toLocaleString()}
          ${hasSlash ? `<s>₦${compareAt.toLocaleString()}</s>` : ''}
        </div>
        <div class="zp-card__meta">
          ${swatchesHTML}
          <span class="zp-card__cat">${paletteLabel}</span>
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
        legacyNav.style.background = 'rgba(14, 7, 8, 0.96)';
        legacyNav.style.borderBottom = '1px solid rgba(54, 0, 0, 0.45)';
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
      showToast('Welcome to The Zë Letter.');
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
let zeHeroCurrentSlide = 0;

window.initHeroSlider = function () {
  const sliderEl = document.getElementById('hero-slider');
  if (!sliderEl) return;

  const slides = sliderEl.querySelectorAll('.hero-slide');
  const dots = document.querySelectorAll('.slider-dot');
  const prevBtn = document.getElementById('prev-slide');
  const nextBtn = document.getElementById('next-slide');
  const heroCurrent = document.getElementById('heroCurrent');
  const heroTotal = document.getElementById('heroTotal');
  zeHeroCurrentSlide = 0;

  if (zeHeroSlideInterval) {
    clearInterval(zeHeroSlideInterval);
    zeHeroSlideInterval = null;
  }

  if (heroTotal) {
    heroTotal.textContent = String(Math.max(slides.length, 1)).padStart(2, '0');
  }

  function showSlide(index, direction = 1) {
    const currentSlides = sliderEl.querySelectorAll('.hero-slide');
    const currentDots = document.querySelectorAll('.slider-dot');
    if (!currentSlides.length) return;
    const safeIdx = ((index % currentSlides.length) + currentSlides.length) % currentSlides.length;
    const prevIdx = zeHeroCurrentSlide;

    currentSlides.forEach(slide => {
      slide.classList.remove('from-left', 'from-right', 'is-exiting-left', 'is-exiting-right');
    });

    if (currentSlides.length > 1 && prevIdx !== safeIdx && currentSlides[prevIdx]) {
      currentSlides[prevIdx].classList.remove('active');
      currentSlides[prevIdx].classList.add(direction >= 0 ? 'is-exiting-left' : 'is-exiting-right');
      const incoming = currentSlides[safeIdx];
      incoming.classList.remove('active');
      incoming.classList.add(direction >= 0 ? 'from-right' : 'from-left');
      void incoming.offsetWidth;
      incoming.classList.remove('from-right', 'from-left');
      incoming.classList.add('active');
    } else {
      currentSlides.forEach(slide => slide.classList.remove('active'));
      currentSlides[safeIdx].classList.add('active');
    }

    currentDots.forEach(dot => {
      dot.classList.remove('active');
      void dot.offsetWidth;
    });

    if (currentDots[safeIdx]) currentDots[safeIdx].classList.add('active');
    if (heroCurrent) heroCurrent.textContent = String(safeIdx + 1).padStart(2, '0');
    zeHeroCurrentSlide = safeIdx;
  }

  function nextSlide() {
    const count = sliderEl.querySelectorAll('.hero-slide').length || 1;
    showSlide((zeHeroCurrentSlide + 1) % count, 1);
  }

  function prevSlide() {
    const count = sliderEl.querySelectorAll('.hero-slide').length || 1;
    showSlide((zeHeroCurrentSlide - 1 + count) % count, -1);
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

  if (!sliderEl.dataset.swipeBound) {
    sliderEl.dataset.swipeBound = '1';
    let touchStartX = 0;
    let touchStartY = 0;
    sliderEl.addEventListener('touchstart', (e) => {
      if (!e.touches || !e.touches.length) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }, { passive: true });
    sliderEl.addEventListener('touchend', (e) => {
      if (!e.changedTouches || !e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        if (dx < 0) nextSlide();
        else prevSlide();
        resetSlideShow();
      }
    }, { passive: true });
  }

  dots.forEach((dot, index) => {
    dot.onclick = () => {
      showSlide(index, index < zeHeroCurrentSlide ? -1 : 1);
      resetSlideShow();
    };
  });

  showSlide(0);
  startSlideShow();

  const heroSection = sliderEl.closest('.hero');
  if (
    heroSection &&
    !heroSection.dataset.parallaxBound &&
    window.matchMedia &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
    window.matchMedia('(pointer: fine)').matches
  ) {
    heroSection.dataset.parallaxBound = '1';
    heroSection.addEventListener('pointermove', (e) => {
      const rect = heroSection.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      const activeSlide = sliderEl.querySelector('.hero-slide.active');
      if (!activeSlide) return;
      const stage = activeSlide.querySelector('.hero-slide__content');
      const media = activeSlide.querySelector('.hero-slide__media');
      if (stage) {
        stage.style.transform = `translate3d(${(nx * 10).toFixed(2)}px, ${(ny * 7).toFixed(2)}px, 0)`;
      }
      if (media) {
        media.style.transform = `scale(1.07) translate3d(${(-nx * 12).toFixed(2)}px, ${(-ny * 9).toFixed(2)}px, 0)`;
      }
    });
    heroSection.addEventListener('pointerleave', () => {
      sliderEl.querySelectorAll('.hero-slide__content, .hero-slide__media').forEach((el) => {
        el.style.transform = '';
      });
    });
  }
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

window.addToCart = async function (id, title, image, price, extra = {}) {
  let cart = JSON.parse(localStorage.getItem('ze_cart_v2') || '[]');
  const safeImage = zeSafeImg(image);
  const safeTitle = title || 'Art Piece';
  const qtyToAdd = Math.max(1, Number(extra?.quantity) || 1);
  const sizeVal = extra?.size || '';
  const colorVal = extra?.color || '';
  const sellingMode = extra?.selling_mode || 'in_stock';
  const preorderSnapshot = extra?.preorder_terms_snapshot || '';
  const compareAtVal = Number(extra?.compare_at_price) > Number(price) ? Number(extra.compare_at_price) : null;

  const existing = cart.find(item =>
    String(item.id) === String(id) &&
    String(item.size || '') === String(sizeVal) &&
    String(item.color || '') === String(colorVal)
  );
  if (existing) {
    existing.quantity = (existing.quantity || 1) + qtyToAdd;
    existing.price = Number(price) || existing.price;
    if (compareAtVal) existing.compare_at_price = compareAtVal;
    else delete existing.compare_at_price;
    if (preorderSnapshot && !existing.preorder_terms_snapshot) {
      existing.preorder_terms_snapshot = preorderSnapshot;
    }
  } else {
    cart.push({
      id: id,
      title: safeTitle,
      name: safeTitle,
      image: safeImage,
      price: price,
      quantity: qtyToAdd,
      ...(compareAtVal ? { compare_at_price: compareAtVal } : {}),
      ...(sizeVal ? { size: sizeVal } : {}),
      ...(colorVal ? { color: colorVal } : {}),
      ...(sellingMode ? { selling_mode: sellingMode } : {}),
      ...(preorderSnapshot ? { preorder_terms_snapshot: preorderSnapshot } : {})
    });
  }
  localStorage.setItem('ze_cart_v2', JSON.stringify(cart));
  showToast(`Added "${safeTitle}"${sizeVal ? ` (${sizeVal})` : ''} to your bag`);
  updateCartCount();
  window.dispatchEvent(new CustomEvent('ze:cart-updated'));
  if (typeof window.zeTrackEvent === 'function') {
    window.zeTrackEvent('add_to_cart', {
      product_id: /^\d+$/.test(String(id)) ? Number(id) : null,
      value: Number(price) || 0
    });
  }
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
    let user;
    try {
      user = JSON.parse(userStr);
    } catch (_) {
      user = JSON.parse(decodeURIComponent(userStr));
    }
    sessionStorage.setItem('ze_token', googleToken);
    sessionStorage.setItem('ze_user', JSON.stringify(user));
    if (window.zeIsStaffRole && window.zeIsStaffRole(user?.role)) {
      try { localStorage.setItem('ze_launch_preview', JSON.stringify({ mode: 'staff', ts: Date.now() })); } catch (_) {}
    }
    window.history.replaceState({}, document.title, window.location.pathname);
    if (!window.location.pathname.endsWith('index.html') && window.location.pathname !== '/') {
      window.location.href = 'index.html';
    }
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
    if ((!slot || Number(slot.is_active) !== 1 || !zeSafeMediaUrl(slot.image_url)) && el.classList.contains('page-hero')) {
      slot = slots.all_banners_bg;
    }
    const safeUrl = slot && Number(slot.is_active) === 1 ? zeSafeMediaUrl(slot.image_url) : '';
    if (el.classList.contains('theme-burgundy')) {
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
    const mediaCol = img.closest('.img-reveal');
    const splitParent = mediaCol ? mediaCol.parentElement : null;
    if (safeUrl) {
      img.src = safeUrl;
      if (slot.alt_text) img.alt = slot.alt_text;
      img.classList.remove('hidden');
      if (mediaCol) mediaCol.classList.remove('hidden');
      if (splitParent) splitParent.classList.remove('is-media-empty');
    } else {
      img.classList.add('hidden');
      if (mediaCol) mediaCol.classList.add('hidden');
      if (splitParent) splitParent.classList.add('is-media-empty');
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
        const mediaStyle = bgUrl ? `background-image:url('${bgUrl.replace(/'/g, '%27')}')` : 'background: radial-gradient(circle at 75% 30%, rgba(54, 0, 0,0.45), #0E0708 70%)';
        const alignCls = 'hero-slide--left';
        const ctaLabel = s.cta_text || 'Shop Now';
        const ctaHref = s.cta_href || 'collections.html?category=all';
        const HeadingTag = idx === 0 ? 'h1' : 'h2';
        return `
          <div class="hero-slide ${alignCls} ${idx === 0 ? 'active' : ''}">
            <div class="hero-slide__media" style="${mediaStyle}"></div>
            <div class="hero-slide__shade"></div>
            <div class="hero-slide__content">
              <div class="slide-content">
                ${s.eyebrow ? `<span class="hero-eyebrow">${zeEscapeHtml(s.eyebrow)}</span>` : ''}
                <${HeadingTag} class="hero-title mt-2">${zeFormatEditorialTitle(s.title || 'ZË')}</${HeadingTag}>
                <a href="${zeEscapeHtml(ctaHref)}" class="hero-ghost-btn mt-5">${zeEscapeHtml(ctaLabel)}</a>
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
        <div class="hero-slide hero-slide--left active">
          <div class="hero-slide__media" style="background: radial-gradient(ellipse at 70% 25%, rgba(54, 0, 0,0.55), #0E0708 72%)"></div>
          <div class="hero-slide__shade"></div>
          <div class="hero-slide__content">
            <div class="slide-content">
              <span class="hero-eyebrow">ZË</span>
              <h1 class="hero-title mt-2">Made with thought. <em>Worn your way.</em></h1>
              <a href="collections.html?category=all" class="hero-ghost-btn mt-5">Shop Now</a>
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
  const homeLookbookSection = document.getElementById('homeLookbookSection');
  const homeLookbookGrid = document.getElementById('homeLookbookGrid');
  if (homeLookbookGrid && Array.isArray(media.lookbook)) {
    const previewLooks = media.lookbook.slice(0, 4);
    if (previewLooks.length > 0) {
      homeLookbookSection?.classList.remove('hidden');
      homeLookbookGrid.innerHTML = previewLooks.map((item, i) => {
        const url = zeSafeMediaUrl(item.image_url) || ZE_FALLBACK_IMG;
        const offsetCls = i % 2 === 1 ? ' md:mt-20' : '';
        return `
          <a href="${zeEscapeHtml(item.cta_href || 'lookbook.html')}" class="tile aspect-3/4${offsetCls} reveal is-visible">
            <img src="${url}" alt="${zeEscapeHtml(item.alt_text || item.title || 'Lookbook image')}" loading="lazy">
            <div class="tile__shade" style="opacity:.5"></div>
          </a>
        `;
      }).join('');
    } else {
      homeLookbookGrid.innerHTML = '';
      homeLookbookSection?.classList.add('hidden');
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
      lookbookContainer.innerHTML = '<div class="w-full text-center py-20 border border-[#F7EDE2]/15"><p class="font-serif italic text-2xl text-[#F7EDE2]/70">No lookbook studies currently published.</p></div>';
    }
  }

  // 7. Lookbook Page Still Life Grid
  const lookbookStillSection = document.getElementById('lookbookStillSection');
  const lookbookStillGrid = document.getElementById('lookbookStillGrid');
  if (lookbookStillGrid && Array.isArray(media.lookbook_still)) {
    const stills = media.lookbook_still;
    if (stills.length > 0) {
      lookbookStillSection?.classList.remove('hidden');
      lookbookStillGrid.innerHTML = stills.map((item, idx) => {
        const url = zeSafeMediaUrl(item.image_url) || ZE_FALLBACK_IMG;
        const staggerCls = idx % 2 === 1 ? ' md:mt-14' : '';
        return `<div class="tile aspect-3/4${staggerCls} reveal is-visible"><img src="${url}" alt="${zeEscapeHtml(item.alt_text || item.title || 'Still life detail')}" loading="lazy"></div>`;
      }).join('');
    } else {
      lookbookStillGrid.innerHTML = '';
      lookbookStillSection?.classList.add('hidden');
    }
  }
}

async function hydrateSiteMedia() {
  if (/admin\.html/i.test(window.location.pathname)) return;
  try {
    localStorage.removeItem('ze_site_media_v1');
    localStorage.removeItem('ze_site_media_v2');
    localStorage.removeItem('ze_site_media_v3');
    localStorage.removeItem('ze_site_media_v4');
  } catch (_) {}
  let cachedStr = null;
  try {
    cachedStr = localStorage.getItem('ze_site_media_v5');
    if (cachedStr) {
      applySiteMedia(JSON.parse(cachedStr));
    }
  } catch (e) { /* ignore malformed cache */ }

  try {
    const res = await fetch(`${API_ROOT}/api/media`, { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    const serialized = JSON.stringify(data);
    if (serialized !== cachedStr) {
      localStorage.setItem('ze_site_media_v5', serialized);
      applySiteMedia(data);
    }
  } catch (err) {
    console.warn('Site media sync skipped:', err.message);
  }
}

function applyZeCms(cms) {
  if (!cms || typeof cms !== 'object') return;
  window.ZE_CMS_DATA = cms;
  const settings = cms.settings || {};
  const consult = settings.consultation_config || {};
  const delivery = settings.delivery_config || {};
  const preorder = settings.preorder_defaults || {};
  const spa = settings.spa_config || {};

  // Consultation pricing & launch week status
  document.querySelectorAll('.consultation-cta-fee').forEach(el => {
    if (consult.is_currently_free) {
      el.textContent = 'Complimentary during Launch Week';
    } else {
      el.textContent = `₦${Number(consult.fee || 25000).toLocaleString()} Personal Styling`;
    }
  });
  document.querySelectorAll('.consultation-cta-note').forEach(el => {
    if (consult.booking_note) el.textContent = consult.booking_note;
  });

  // Pre-order default window banner
  document.querySelectorAll('[data-ze-preorder-window]').forEach(el => {
    const openD = preorder.open_date || preorder.default_open_date || '2026-12-13';
    const closeD = preorder.close_date || preorder.default_close_date || '2027-01-13';
    const fulfil = preorder.expected_fulfilment || preorder.default_fulfilment_text || 'Expected delivery begins February 2027';
    el.textContent = preorder.banner_text || `Pre-order window: ${openD} to ${closeD} · ${fulfil}`;
  });

  // Free delivery & spa policy notes
  document.querySelectorAll('[data-ze-delivery-note]').forEach(el => {
    const freeEnabled = delivery.free_delivery_enabled ?? delivery.free_threshold_enabled;
    const freeThreshold = delivery.free_delivery_threshold ?? delivery.free_threshold ?? 100000;
    if (freeEnabled) {
      el.textContent = delivery.note || `Complimentary delivery on orders over ₦${Number(freeThreshold).toLocaleString()} within Abuja.`;
    } else {
      el.textContent = 'Nationwide & Abuja delivery calculated by weight and location at checkout.';
    }
  });
  document.querySelectorAll('[data-ze-spa-note]').forEach(el => {
    const spaThreshold = spa.threshold ?? spa.min_spend ?? 65000;
    if (spa.enabled) {
      el.textContent = spa.note || `Complimentary spa service for orders over ₦${Number(spaThreshold).toLocaleString()} (${spa.location || 'Gwarinpa, Abuja'}).`;
    } else {
      el.textContent = '';
    }
  });

  // Quotations renderers
  const quotes = Array.isArray(cms.quotations) ? cms.quotations : [];
  ['homeQuotations', 'aboutQuotations'].forEach(id => {
    const container = document.getElementById(id);
    if (!container) return;
    if (quotes.length === 0) {
      container.innerHTML = '<p class="text-sm text-[#F7EDE2]/55 italic">Look closer. Think deeper. Feel more. Create.</p>';
      return;
    }
    container.innerHTML = quotes.map(q => `
      <blockquote class="ze-quote-card">
        <p class="font-serif italic text-xl md:text-2xl text-[#F7EDE2] leading-relaxed">“${zeEscapeHtml(q.quote_text)}”</p>
        ${(q.author || q.source) ? `<footer class="mt-3 text-[0.68rem] uppercase tracking-[0.22em] text-[#B0646D]">${zeEscapeHtml(q.author || 'Zë')}${q.source ? ` · ${zeEscapeHtml(q.source)}` : ''}</footer>` : ''}
      </blockquote>
    `).join('');
  });

  // CMS block hydration (our_story, creative_studio, delivery_info, care_overview)
  const blocks = cms.blocks || {};
  document.querySelectorAll('[data-cms-block]').forEach(el => {
    const key = el.getAttribute('data-cms-block');
    const block = blocks[key];
    if (!block) return;
    if (key === 'our_story' && el.hasAttribute('data-butterfly-story')) {
      const butterflyBody = block.meta?.butterfly_note || block.meta?.butterfly_story;
      const showButterfly = Boolean(block.meta?.butterfly_published && butterflyBody);
      if (showButterfly) {
        el.textContent = butterflyBody;
        el.closest('[data-butterfly-wrapper]')?.classList.remove('hidden');
      } else {
        el.closest('[data-butterfly-wrapper]')?.classList.add('hidden');
      }
      return;
    }
    const field = el.getAttribute('data-cms-field') || 'content';
    if (field === 'title' && block.title) el.textContent = block.title;
    else if (field === 'content' && block.content) el.textContent = block.content;
    else if (field === 'paragraphs' && block.content) {
      el.innerHTML = String(block.content).split(/\n{2,}/).map(p => `<p class="mb-4">${zeEscapeHtml(p.trim())}</p>`).join('');
    }
  });

  window.dispatchEvent(new CustomEvent('ze:cms-ready', { detail: cms }));
}

async function hydrateZeCms() {
  if (/admin\.html/i.test(window.location.pathname)) return;
  try {
    const cached = sessionStorage.getItem('ze_cms_cache_v1');
    if (cached) applyZeCms(JSON.parse(cached));
  } catch (e) { /* ignore */ }

  try {
    const res = await fetch(`${API_ROOT}/api/cms`, { cache: 'no-store' });
    if (!res.ok) return;
    const data = await res.json();
    sessionStorage.setItem('ze_cms_cache_v1', JSON.stringify(data));
    applyZeCms(data);
  } catch (err) {
    console.warn('CMS sync skipped:', err.message);
  }
}

// ---------------------------------------------------------------------
// Unified Shopping Platform Catalog (collections.html & search.html)
// ---------------------------------------------------------------------
window.zeInitShopCatalog = function (config = {}) {
  const grid = document.getElementById(config.gridId || 'plpProductGrid');
  if (!grid) return;

  const titleEl = document.getElementById('shopPageTitle');
  const countEl = document.getElementById('shopCountMeta');
  const sortEl = document.getElementById('shopSortSelect');
  const filterBtn = document.getElementById('shopFilterBtn');
  const filterBadge = document.getElementById('shopFilterBadge');
  const searchInput = document.getElementById('shopSearchInput');
  const searchClear = document.getElementById('shopSearchClear');
  const chipBar = document.getElementById('shopChipBar');
  const emptyState = document.getElementById('shopEmptyState');
  const resetBtn = document.getElementById('shopResetBtn');

  const drawer = document.getElementById('shopFilterDrawer');
  const backdrop = document.getElementById('shopFilterBackdrop');
  const closeDrawerBtn = document.getElementById('filterCloseBtn');
  const palettesList = document.getElementById('filterPalettesList');
  const modeList = document.getElementById('filterModeList');
  const categoryList = document.getElementById('filterCategoryList');
  const minInput = document.getElementById('filterPriceMin');
  const maxInput = document.getElementById('filterPriceMax');
  const clearFiltersBtn = document.getElementById('filterClearBtn');
  const applyFiltersBtn = document.getElementById('filterApplyBtn');

  const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const params = new URLSearchParams(window.location.search);
  const state = {
    q: (params.get('q') || '').trim(),
    palette: (params.get('palette') || '').trim().toLowerCase(),
    category: (params.get('category') || '').trim().toLowerCase(),
    mode: (params.get('selling_mode') || '').trim().toLowerCase(),
    sort: (params.get('sort') || 'newest').trim().toLowerCase(),
    min: null,
    max: null
  };
  if (state.category === 'all') state.category = '';

  let allProducts = [];
  let allPalettes = [];
  let categories = [];

  if (searchInput) searchInput.value = state.q;
  if (sortEl && ['newest', 'price_asc', 'price_desc'].includes(state.sort)) sortEl.value = state.sort;
  if (searchClear) searchClear.classList.toggle('hidden', !state.q);

  grid.innerHTML = window.zeSkeletons ? window.zeSkeletons(6) : '';

  function openDrawer() {
    if (backdrop) backdrop.classList.remove('hidden');
    if (drawer) drawer.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closeDrawer() {
    if (backdrop) backdrop.classList.add('hidden');
    if (drawer) drawer.classList.add('hidden');
    document.body.style.overflow = '';
  }

  function getActiveFilterCount() {
    let n = 0;
    if (state.palette) n++;
    if (state.mode) n++;
    if (state.category) n++;
    if (state.min !== null && state.min !== '') n++;
    if (state.max !== null && state.max !== '') n++;
    return n;
  }

  function syncChipActive() {
    if (chipBar) {
      chipBar.querySelectorAll('.ze-chip').forEach(btn => {
        const type = btn.dataset.chipType || '';
        const val = (btn.dataset.chipVal || '').toLowerCase();
        const isAll = type === 'all' && !state.palette && !state.mode && !state.category;
        const active = isAll
          || (type === 'palette' && state.palette === val)
          || (type === 'mode' && state.mode === val)
          || (type === 'category' && state.category === val);
        btn.classList.toggle('is-active', active);
      });
    }
    if (palettesList) {
      palettesList.querySelectorAll('button').forEach(b => {
        b.classList.toggle('is-active', (b.dataset.val || '').toLowerCase() === state.palette);
      });
    }
    if (modeList) {
      modeList.querySelectorAll('button').forEach(b => {
        b.classList.toggle('is-active', (b.dataset.val || '').toLowerCase() === state.mode);
      });
    }
    if (categoryList) {
      categoryList.querySelectorAll('button').forEach(b => {
        b.classList.toggle('is-active', (b.dataset.val || '').toLowerCase() === state.category);
      });
    }
  }

  function renderChipsAndDrawer() {
    const hasPreorder = allProducts.some(p => window.zeIsPreorderMode(p.selling_mode));

    if (chipBar) {
      const chips = [`<button type="button" class="ze-chip" data-chip-type="all" data-chip-val="">All</button>`];
      for (const pal of allPalettes) {
        const slug = String(pal.slug || '').toLowerCase();
        if (!slug) continue;
        chips.push(`<button type="button" class="ze-chip" data-chip-type="palette" data-chip-val="${esc(slug)}" title="${esc(pal.name)} Palette">${esc(pal.name)}</button>`);
      }
      if (hasPreorder) {
        chips.push(`<button type="button" class="ze-chip" data-chip-type="mode" data-chip-val="pre_order">Pre-Order</button>`);
      }
      for (const cat of categories) {
        chips.push(`<button type="button" class="ze-chip" data-chip-type="category" data-chip-val="${esc(cat.slug)}">${esc(cat.name)}</button>`);
      }
      chipBar.innerHTML = chips.join('');
      chipBar.querySelectorAll('.ze-chip').forEach(btn => {
        btn.addEventListener('click', () => {
          const type = btn.dataset.chipType;
          const val = (btn.dataset.chipVal || '').toLowerCase();
          state.palette = '';
          state.mode = '';
          state.category = '';
          if (type === 'palette') state.palette = val;
          else if (type === 'mode') state.mode = val;
          else if (type === 'category') state.category = val;
          render();
        });
      });
    }

    if (palettesList) {
      const palBtns = [`<button type="button" class="ze-chip" data-val="">All Palettes</button>`]
        .concat(allPalettes.map(pal => `<button type="button" class="ze-chip" data-val="${esc(String(pal.slug || '').toLowerCase())}">${esc(pal.name)}</button>`));
      palettesList.innerHTML = palBtns.join('');
      palettesList.querySelectorAll('button').forEach(b => {
        b.addEventListener('click', () => {
          state.palette = (b.dataset.val || '').toLowerCase();
          syncChipActive();
        });
      });
    }

    if (modeList) {
      const modes = [
        { val: '', label: 'All' },
        { val: 'pre_order', label: 'Pre-Order' },
        { val: 'ready_to_buy', label: 'Ready to Buy' },
        { val: 'custom_wear', label: 'Custom Wear' }
      ];
      modeList.innerHTML = modes.map(m => `<button type="button" class="ze-chip" data-val="${m.val}">${m.label}</button>`).join('');
      modeList.querySelectorAll('button').forEach(b => {
        b.addEventListener('click', () => {
          state.mode = (b.dataset.val || '').toLowerCase();
          syncChipActive();
        });
      });
    }

    if (categoryList) {
      const catBtns = [`<button type="button" class="ze-chip" data-val="">All</button>`]
        .concat(categories.map(c => `<button type="button" class="ze-chip" data-val="${esc(c.slug)}">${esc(c.name)}</button>`));
      categoryList.innerHTML = catBtns.join('');
      categoryList.querySelectorAll('button').forEach(b => {
        b.addEventListener('click', () => {
          state.category = (b.dataset.val || '').toLowerCase();
          syncChipActive();
        });
      });
    }
  }

  function resolveHeading() {
    if (state.q) return 'SEARCH';
    if (state.palette) {
      const match = allPalettes.find(p => String(p.slug || '').toLowerCase() === state.palette);
      const name = match ? match.name : state.palette.replace(/-/g, ' ');
      return /palette/i.test(name) ? name.toUpperCase() : `${name.toUpperCase()} PALETTE`;
    }
    if (state.mode === 'pre_order') return 'PRE-ORDER';
    if (state.mode === 'ready_to_buy') return 'READY TO BUY';
    if (state.mode === 'custom_wear') return 'CUSTOM WEAR';
    if (state.category) {
      const match = categories.find(c => c.slug === state.category);
      return (match ? match.name : state.category.replace(/-/g, ' ')).toUpperCase();
    }
    return (config.defaultTitle || 'SHOP ALL').toUpperCase();
  }

  function getFiltered() {
    const q = state.q.toLowerCase();
    let list = allProducts.filter(p => {
      if (state.palette) {
        const ps = String(p.palette_slug || '').toLowerCase();
        const pid = String(p.palette_id || '').toLowerCase();
        if (ps !== state.palette && pid !== state.palette) return false;
      }
      if (state.mode) {
        const pm = String(p.selling_mode || 'pre_order').toLowerCase();
        if (state.mode === 'pre_order') {
          if (!window.zeIsPreorderMode(pm)) return false;
        } else if (pm !== state.mode) {
          return false;
        }
      }
      if (state.category) {
        const cs = String(p.category_slug || '').toLowerCase();
        const cn = String(p.category_name || p.category || '').toLowerCase();
        if (state.category === 'new-arrivals') {
          if (!p.new_arrival) return false;
        } else if (cs !== state.category && cn !== state.category) {
          return false;
        }
      }
      const price = Number(p.price || 0);
      if (state.min !== null && price < state.min) return false;
      if (state.max !== null && price > state.max) return false;
      if (q) {
        const hay = `${p.title || ''} ${p.name || ''} ${p.description || ''} ${p.palette_name || ''} ${p.category_name || ''} ${p.category || ''} ${p.sku || ''} ${p.tags || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (state.sort === 'price_asc') {
      list = list.slice().sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
    } else if (state.sort === 'price_desc') {
      list = list.slice().sort((a, b) => Number(b.price || 0) - Number(a.price || 0));
    }
    return list;
  }

  function render() {
    syncChipActive();
    const list = getFiltered();
    if (titleEl) titleEl.textContent = resolveHeading();
    if (countEl) {
      countEl.textContent = `${list.length} ${list.length === 1 ? 'Art Piece' : 'Art Pieces'}`;
    }
    const fCount = getActiveFilterCount();
    if (filterBadge) {
      filterBadge.textContent = String(fCount);
      filterBadge.classList.toggle('hidden', fCount === 0);
    }
    if (searchClear) searchClear.classList.toggle('hidden', !state.q);

    if (!list.length) {
      grid.innerHTML = '';
      if (emptyState) emptyState.classList.remove('hidden');
    } else {
      if (emptyState) emptyState.classList.add('hidden');
      grid.innerHTML = list.map(p => window.zeProductCard(p)).join('');
    }
  }

  function resetAll() {
    state.q = '';
    state.palette = '';
    state.category = '';
    state.mode = '';
    state.min = null;
    state.max = null;
    if (searchInput) searchInput.value = '';
    if (minInput) minInput.value = '';
    if (maxInput) maxInput.value = '';
    render();
  }

  let searchTimer = null;
  if (searchInput) {
    searchInput.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        state.q = searchInput.value.trim();
        render();
      }, 120);
    });
  }

  if (searchClear) {
    searchClear.addEventListener('click', () => {
      state.q = '';
      if (searchInput) {
        searchInput.value = '';
        searchInput.focus();
      }
      render();
    });
  }

  if (sortEl) {
    sortEl.addEventListener('change', () => {
      state.sort = sortEl.value;
      render();
    });
  }

  if (filterBtn) filterBtn.addEventListener('click', openDrawer);
  if (backdrop) backdrop.addEventListener('click', closeDrawer);
  if (closeDrawerBtn) closeDrawerBtn.addEventListener('click', closeDrawer);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drawer && !drawer.classList.contains('hidden')) closeDrawer();
  });

  if (applyFiltersBtn) {
    applyFiltersBtn.addEventListener('click', () => {
      const minVal = minInput ? minInput.value.trim() : '';
      const maxVal = maxInput ? maxInput.value.trim() : '';
      state.min = minVal !== '' ? Number(minVal) : null;
      state.max = maxVal !== '' ? Number(maxVal) : null;
      closeDrawer();
      render();
    });
  }

  if (clearFiltersBtn) {
    clearFiltersBtn.addEventListener('click', () => {
      resetAll();
      closeDrawer();
    });
  }

  if (resetBtn) resetBtn.addEventListener('click', resetAll);

  Promise.all([
    fetch(`${API_ROOT}/api/products?limit=100`).then(r => r.ok ? r.json() : { items: [] }).catch(() => ({ items: [] })),
    fetch(`${API_ROOT}/api/palettes`).then(r => r.ok ? r.json() : { items: [] }).catch(() => ({ items: [] }))
  ]).then(([prodRes, palRes]) => {
    allProducts = Array.isArray(prodRes) ? prodRes : (prodRes.items || prodRes.products || []);
    allPalettes = Array.isArray(palRes) ? palRes : (palRes.items || []);

    const catMap = new Map();
    for (const p of allProducts) {
      const name = String(p.category_name || p.category || '').trim();
      const slug = String(p.category_slug || name).trim().toLowerCase().replace(/\s+/g, '-');
      if (slug && name && !catMap.has(slug)) {
        catMap.set(slug, { slug, name });
      }
    }
    categories = Array.from(catMap.values());

    renderChipsAndDrawer();
    render();
  });
};

// ---------------------------------------------------------------------
// Sticky Mobile Bottom Navigation Bar (5 tabs, no wishlist/saved heart)
// ---------------------------------------------------------------------
function initMobileBottomNav() {
  const path = window.location.pathname.toLowerCase();
  if (/(admin|waitlist|checkout)\.html$/i.test(path)) return;
  if (document.body.classList.contains('page-admin')) return;
  if (document.getElementById('zeMobileBnav')) return;

  const isSignedIn = Boolean(sessionStorage.getItem('ze_token'));
  const file = path.split('/').pop() || 'index.html';
  const isHome = file === '' || file === 'index.html';
  const isShop = ['collections.html', 'search.html', 'preorder.html', 'women.html', 'men.html', 'kids.html', 'product.html'].includes(file);
  const isPalettes = ['palettes.html', 'curations.html'].includes(file);
  const isAccount = ['account.html', 'signin.html', 'signup.html'].includes(file);
  const isBag = file === 'cart.html';

  const nav = document.createElement('nav');
  nav.id = 'zeMobileBnav';
  nav.className = 'ze-mobile-bnav';
  nav.setAttribute('aria-label', 'Mobile quick navigation');
  nav.innerHTML = `
    <a href="index.html" class="ze-bnav-item ${isHome ? 'is-active' : ''}">
      <span class="ze-bnav-icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5"></path><path d="M5 9.5V20a1 1 0 001 1h12a1 1 0 001-1V9.5"></path></svg>
      </span>
      <span>Home</span>
    </a>
    <a href="collections.html" class="ze-bnav-item ${isShop ? 'is-active' : ''}">
      <span class="ze-bnav-icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="3.5" width="7" height="7" rx="1"></rect><rect x="13.5" y="3.5" width="7" height="7" rx="1"></rect><rect x="3.5" y="13.5" width="7" height="7" rx="1"></rect><rect x="13.5" y="13.5" width="7" height="7" rx="1"></rect></svg>
      </span>
      <span>Shop</span>
    </a>
    <a href="palettes.html" class="ze-bnav-item ${isPalettes ? 'is-active' : ''}">
      <span class="ze-bnav-icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l9 4.5-9 4.5-9-4.5L12 3z"></path><path d="M3 12l9 4.5 9-4.5"></path><path d="M3 16.5L12 21l9-4.5"></path></svg>
      </span>
      <span>Palettes</span>
    </a>
    <a href="${isSignedIn ? 'account.html' : 'signin.html'}" class="ze-bnav-item ${isAccount ? 'is-active' : ''}">
      <span class="ze-bnav-icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8.25" r="3.75"></circle><path d="M5.5 19.75c0-3.3 2.9-5.75 6.5-5.75s6.5 2.45 6.5 5.75"></path></svg>
      </span>
      <span>Account</span>
    </a>
    <a href="cart.html" class="ze-bnav-item ${isBag ? 'is-active' : ''}">
      <span class="ze-bnav-icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 8.5h11a1.5 1.5 0 011.5 1.5v8.25a2.25 2.25 0 01-2.25 2.25h-9.5A2.25 2.25 0 015 18.25V10a1.5 1.5 0 011.5-1.5z"></path><path d="M9.25 8.5V7a2.75 2.75 0 015.5 0v1.5"></path></svg>
        <span class="ze-bnav-badge cart-count">0</span>
      </span>
      <span>Bag</span>
    </a>
  `;
  document.body.classList.add('has-mobile-bnav');
  document.body.appendChild(nav);
  updateCartCount();
}

document.addEventListener('DOMContentLoaded', async () => {
  initMobileBottomNav();
  updateCartCount();
  hydrateSiteMedia();
  hydrateZeCms();
  syncCart();
});

// ---------------------------------------------------------------------
// PLP Logic (Department Pages: Men / Women / Kids)
// ---------------------------------------------------------------------
if (window.location.pathname.match(/(men|women|kids)\.html/)) {
  let currentPage = 1;
  let loading = false;
  let hasMore = true;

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
    const palette = params.get('palette');
    if (!cat && !palette && path.includes('collections.html')) return;

    if (loading || (!hasMore && !reset)) return;
    loading = true;

    if (reset) {
      currentPage = 1;
      hasMore = true;
      productGrid.innerHTML = window.zeSkeletons(6);
    }

    const queryParams = new URLSearchParams();
    if (cat === 'new-arrivals') {
      queryParams.set('new_arrival', 'true');
    } else if (cat) {
      queryParams.set('category', cat);
    }
    if (palette) {
      queryParams.set('palette', palette);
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
            <div class="col-span-full text-center py-20 border border-[#F7EDE2]/15">
              <span class="eyebrow">Coming Soon</span>
              <h3 class="font-serif text-3xl mt-4 mb-3">Art Pieces in preparation</h3>
              <p class="lede max-w-md mx-auto mb-8">New ready-to-buy Art Pieces for this selection are being prepared. Explore active Pre-Order releases or Palettes in the meantime.</p>
              <div class="flex flex-wrap justify-center gap-3">
                <a href="preorder.html" class="btn-primary">View Pre-Order Art Pieces &rarr;</a>
                <a href="palettes.html" class="btn-outline">Explore Palettes</a>
              </div>
            </div>
          `;
        }
      } else {
        productGrid.insertAdjacentHTML('beforeend', items.map(p => window.zeProductCard(p, { category: cat })).join(''));
        currentPage++;
        if (items.length < 12) hasMore = false;
      }
    } catch (e) {
      console.error(e);
      if (reset) {
        productGrid.innerHTML = '<p class="col-span-full text-center text-gray-400 py-12">Unable to load Art Pieces right now. Please try again shortly.</p>';
      }
      showToast('Unable to load Art Pieces');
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
    const pageTitle = document.querySelector('.page-hero h1') || document.querySelector('h1');
    const pageSubtitle = document.querySelector('.page-hero p') || document.querySelector('.text-xl.text-gray-400');

    let category = params.get('category');
    const palette = params.get('palette');
    const path = window.location.pathname;
    if (path.includes('women.html')) category = 'women';
    else if (path.includes('men.html')) category = 'men';
    else if (path.includes('kids.html')) category = 'kids';

    const copyMap = {
      men: { title: 'Men', sub: 'Structured silhouettes, tactile fabrics, and quiet confidence.' },
      women: { title: 'Women', sub: 'Expressive proportions and considered Art Pieces shaped for ease.' },
      kids: { title: 'Kids', sub: 'Playful comfort and enduring craft for younger creatives.' },
      wardrobe: { title: 'The Wardrobe', sub: 'Foundational Art Pieces designed for daily wear and expressive styling.' },
      curations: { title: 'Styled Looks', sub: 'Thoughtfully composed pairings that wear together effortlessly.' },
      accents: { title: 'Accents', sub: 'Finishing details, leather goods, and tactile accessories.' },
      'new-arrivals': { title: 'New Art Pieces', sub: 'Recent releases from Zë across our latest Palettes.' },
      all: { title: 'All Art Pieces', sub: 'Browse every Art Piece across our Palettes.' }
    };

    if (category || palette) {
      if (categoryCards) categoryCards.classList.add('hidden');
      const key = category || palette;
      const info = copyMap[key] || {
        title: String(key).charAt(0).toUpperCase() + String(key).slice(1).replace(/-/g, ' '),
        sub: palette ? `Art Pieces belonging to the ${String(palette).replace(/-/g, ' ')} Palette.` : `Explore Art Pieces in ${String(key).replace(/-/g, ' ')}.`
      };
      if (pageTitle) pageTitle.textContent = info.title;
      if (pageSubtitle) pageSubtitle.textContent = info.sub;
      loadProducts(true);
    } else {
      if (categoryCards) categoryCards.classList.remove('hidden');
      if (pageTitle) pageTitle.textContent = 'Shop All Art Pieces';
      if (pageSubtitle) pageSubtitle.textContent = 'Considered garments across our Palettes, shaped by observation, feeling, and craft.';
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
        if (window.zeIsStaffRole && window.zeIsStaffRole(data.user?.role)) {
          try { localStorage.setItem('ze_launch_preview', JSON.stringify({ mode: 'staff', ts: Date.now() })); } catch (_) {}
        }
        showToast('Signed in successfully');
        await syncCart();

        const redirectTarget = new URLSearchParams(window.location.search).get('redirect');
        if (redirectTarget) {
          setTimeout(() => window.location.href = redirectTarget, 800);
        } else if (window.zeIsStaffRole(data.user?.role)) {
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

  const signInContainerEl = document.getElementById('signInContainer');
  const signUpContainerEl = document.getElementById('signUpContainer');
  const showSignUpBtn = document.getElementById('showSignUp');
  const showSignInBtn = document.getElementById('showSignIn');
  if (showSignUpBtn && !showSignUpBtn.dataset.bound) {
    showSignUpBtn.dataset.bound = '1';
    showSignUpBtn.addEventListener('click', () => {
      signInContainerEl?.classList.add('hidden');
      signUpContainerEl?.classList.remove('hidden');
    });
  }
  if (showSignInBtn && !showSignInBtn.dataset.bound) {
    showSignInBtn.dataset.bound = '1';
    showSignInBtn.addEventListener('click', () => {
      signUpContainerEl?.classList.add('hidden');
      signInContainerEl?.classList.remove('hidden');
    });
  }

  const signUpForm = document.getElementById('signUpForm');
  if (signUpForm) {
    signUpForm.addEventListener('submit', async function (e) {
      e.preventDefault();
      const name = document.getElementById('signup-name').value.trim();
      const email = document.getElementById('signup-email').value.trim().toLowerCase();
      const password = document.getElementById('signup-password').value;

      if (!name || !email || !password) {
        showToast('Please fill in your name, email, and password.', true);
        return;
      }
      if (password.length < 6) {
        showToast('Password must be at least 6 characters.', true);
        return;
      }

      const submitBtn = signUpForm.querySelector('button[type="submit"]');
      const originalLabel = submitBtn ? submitBtn.textContent : 'Join ZË';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Creating Account...';
      }

      try {
        const res = await fetch(API_ROOT + '/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, email, password })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          showToast(data.error || 'Could not create account.', true);
          return;
        }

        if (data.token && data.user) {
          sessionStorage.setItem('ze_token', data.token);
          sessionStorage.setItem('ze_user', JSON.stringify(data.user));
          showToast('Account created! Welcome to Zë');
          await syncCart();
          const redirectTarget = new URLSearchParams(window.location.search).get('redirect');
          setTimeout(() => {
            window.location.href = redirectTarget || 'account.html';
          }, 700);
          return;
        }

        showToast(data.message || 'Account created. You can now sign in.');
        if (signInContainerEl && signUpContainerEl) {
          signUpContainerEl.classList.add('hidden');
          signInContainerEl.classList.remove('hidden');
        }
      } catch (err) {
        console.error(err);
        showToast('Network error while creating account.', true);
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = originalLabel;
        }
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
        try {
          localStorage.removeItem('ze_launch_preview');
          sessionStorage.removeItem('ze_launch_gate_open');
        } catch (_) {}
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

      if (window.zeIsStaffRole(user.role)) {
        const navContainer = document.querySelector('.nav-icons') || document.querySelector('nav .flex.items-center.space-x-4');
        if (navContainer && !document.querySelector('a[href="admin.html"]')) {
          const adminLink = document.createElement('a');
          adminLink.href = 'admin.html';
          adminLink.className = 'text-[#F7EDE2] hover:text-[#D99B9F] transition-colors text-xs uppercase tracking-widest border border-[#F7EDE2]/25 px-3 py-1 hover:border-[#360000]';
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

  // -----------------------------------------------------------------
  // Phase 4: First-Party Analytics Beacon & Homepage Campaign Banner
  // -----------------------------------------------------------------
  function getAnalyticsSessionId() {
    let sid = sessionStorage.getItem('ze_sid');
    if (!sid) {
      sid = 's_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      sessionStorage.setItem('ze_sid', sid);
    }
    return sid;
  }

  window.zeTrackEvent = function (eventType, extra = {}) {
    try {
      const pathName = window.location.pathname || '/';
      if (pathName.includes('admin')) return;

      const params = new URLSearchParams(window.location.search || '');
      const urlUtm = params.get('utm_source');
      if (urlUtm) {
        sessionStorage.setItem('ze_utm_source', urlUtm.slice(0, 120));
      }
      const utmSource = extra.utm_source || sessionStorage.getItem('ze_utm_source') || '';

      let safeReferrer = '';
      if (document.referrer) {
        try {
          const refUrl = new URL(document.referrer);
          if (refUrl.origin !== window.location.origin) {
            safeReferrer = refUrl.hostname.slice(0, 255);
          }
        } catch (_) {}
      }

      fetch(`${API_ROOT}/api/analytics/event`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          session_id: getAnalyticsSessionId(),
          event_type: eventType,
          page_path: pathName.slice(0, 255),
          product_id: extra.product_id || null,
          referrer: safeReferrer || null,
          utm_source: utmSource || null,
          value: extra.value !== undefined ? extra.value : null
        })
      }).catch(() => {});
    } catch (_) {}
  };

  function initPhase4Storefront() {
    const pathLower = (window.location.pathname || '').toLowerCase();
    if (!pathLower.includes('admin')) {
      window.zeTrackEvent('page_view');
      if (pathLower.endsWith('product.html')) {
        const pid = new URLSearchParams(window.location.search || '').get('id');
        if (pid && /^\d+$/.test(pid)) {
          window.zeTrackEvent('product_view', { product_id: Number(pid) });
        }
      } else if (pathLower.endsWith('checkout.html')) {
        window.zeTrackEvent('checkout_start');
      }
    }

    const bannerSection = document.getElementById('homeCampaignBanner');
    if (bannerSection) {
      fetch(`${API_ROOT}/api/campaigns/active`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          const c = data?.items?.[0];
          if (!c) return;
          const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
          const img = zeSafeImg(c.banner_image);
          const dateNote = [c.start_date, c.end_date].filter(Boolean).join(' – ');
          bannerSection.innerHTML = `
            <div class="container-wide py-12 md:py-16 grid lg:grid-cols-12 gap-8 items-center">
              <div class="lg:col-span-5">
                <a href="campaign.html?slug=${encodeURIComponent(c.slug)}" class="block tile aspect-4/5">
                  <img src="${esc(img)}" alt="${esc(c.name)}" loading="lazy" onerror="this.onerror=null;this.src='images/ze-empty.svg'">
                </a>
              </div>
              <div class="lg:col-span-7 space-y-5">
                <span class="eyebrow eyebrow--line">Active Campaign${dateNote ? ' · ' + esc(dateNote) : ''}</span>
                <h2 class="section-title">${esc(c.name)}</h2>
                <p class="lede max-w-xl">${esc(c.description || 'Explore our featured Palettes and considered Art Pieces.')}</p>
                <div class="flex flex-wrap items-center gap-4 pt-2">
                  <a href="campaign.html?slug=${encodeURIComponent(c.slug)}" class="btn-primary">Explore Campaign</a>
                  ${c.discount_code ? `<span class="px-4 py-2.5 border border-[#360000] text-xs uppercase tracking-[0.2em] text-[#F7EDE2]">Code: <strong>${esc(c.discount_code)}</strong></span>` : ''}
                </div>
              </div>
            </div>
          `;
          bannerSection.classList.remove('hidden');
        })
        .catch(() => {});
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPhase4Storefront);
  } else {
    initPhase4Storefront();
  }
})();
