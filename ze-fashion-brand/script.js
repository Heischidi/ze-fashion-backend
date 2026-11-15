// =====================================================================
// ZË — Maison Storefront Scripts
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
window.zeProductCard = function (p, opts = {}) {
  const images = Array.isArray(p.images) && p.images.length > 0
    ? p.images
    : [p.image || p.image_url || ZE_FALLBACK_IMG];
  const img1 = zeSafeImg(images[0]);
  const img2 = images[1] ? zeSafeImg(images[1]) : null;
  const displayTitle = p.title || p.name || 'Atelier Piece';
  const title = displayTitle.replace(/"/g, '&quot;');
  const safeTitleJS = displayTitle.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
  const idLiteral = typeof p.id === 'number'
    ? p.id
    : `'${String(p.id || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
  const price = Number(p.price) || 0;
  const compareAt = Number(p.compare_at_price) || 0;
  const category = (p.category || opts.category || 'Maison Edit');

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
        legacyNav.style.background = 'rgba(14, 7, 8, 0.96)';
        legacyNav.style.borderBottom = '1px solid rgba(114, 47, 55, 0.45)';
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

  // Hero Slider Logic
  const slides = document.querySelectorAll('.hero-slide');
  const dots = document.querySelectorAll('.slider-dot');
  const prevBtn = document.getElementById('prev-slide');
  const nextBtn = document.getElementById('next-slide');
  const heroCurrent = document.getElementById('heroCurrent');
  let currentSlide = 0;
  let slideInterval;

  function showSlide(index) {
    if (!slides.length) return;
    slides.forEach(slide => slide.classList.remove('active'));
    dots.forEach(dot => {
      dot.classList.remove('active');
      void dot.offsetWidth; // reset CSS dot progress animation
    });

    slides[index].classList.add('active');
    if (dots[index]) dots[index].classList.add('active');
    if (heroCurrent) heroCurrent.textContent = String(index + 1).padStart(2, '0');
    currentSlide = index;
  }

  function nextSlide() {
    showSlide((currentSlide + 1) % slides.length);
  }

  function prevSlide() {
    showSlide((currentSlide - 1 + slides.length) % slides.length);
  }

  function startSlideShow() {
    slideInterval = setInterval(nextSlide, 6000);
  }

  function resetSlideShow() {
    clearInterval(slideInterval);
    startSlideShow();
  }

  if (slides.length > 0) {
    nextBtn?.addEventListener('click', () => {
      nextSlide();
      resetSlideShow();
    });

    prevBtn?.addEventListener('click', () => {
      prevSlide();
      resetSlideShow();
    });

    dots.forEach((dot, index) => {
      dot.addEventListener('click', () => {
        showSlide(index);
        resetSlideShow();
      });
    });

    startSlideShow();
  }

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

window.addToCart = async function (id, title, image, price) {
  let cart = JSON.parse(localStorage.getItem('ze_cart_v2') || '[]');
  const safeImage = zeSafeImg(image);
  const safeTitle = title || 'Atelier Piece';
  const existing = cart.find(item => String(item.id) === String(id));
  if (existing) {
    existing.quantity = (existing.quantity || 1) + 1;
  } else {
    cart.push({
      id: id,
      title: safeTitle,
      name: safeTitle,
      image: safeImage,
      price: price,
      quantity: 1
    });
  }
  localStorage.setItem('ze_cart_v2', JSON.stringify(cart));
  showToast(`Added "${safeTitle}" to your bag`);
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

document.addEventListener('DOMContentLoaded', async () => {
  updateCartCount();
  syncCart();
});

// ---------------------------------------------------------------------
// PLP Logic (Collections / Men / Women / Kids Pages)
// ---------------------------------------------------------------------
if (window.location.pathname.match(/(collections|men|women|kids)\.html/)) {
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
    if (!cat && path.includes('collections.html')) return;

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
              <h3 class="font-serif text-3xl mt-4 mb-3">Pieces in preparation</h3>
              <p class="lede max-w-md mx-auto mb-8">Our Abuja atelier is preparing new silhouettes for this edit. Explore all collections or join The Zë List for private previews.</p>
              <a href="collections.html" class="btn-outline">Explore Collections</a>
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
        productGrid.innerHTML = '<p class="col-span-full text-center text-gray-400 py-12">Unable to reach the atelier catalog right now. Please try again shortly.</p>';
      }
      showToast('Unable to load collection pieces');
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
    const path = window.location.pathname;
    if (path.includes('women.html')) category = 'women';
    else if (path.includes('men.html')) category = 'men';
    else if (path.includes('kids.html')) category = 'kids';

    const copyMap = {
      men: { title: 'Men', sub: 'Sharp tailoring, rich textures, and quiet confidence for the modern man.' },
      women: { title: 'Women', sub: 'Fluid silhouettes and sculpted pieces crafted for effortless grace.' },
      kids: { title: 'Kids', sub: 'Considered comfort and enduring craftsmanship for the next generation.' },
      wardrobe: { title: 'The Wardrobe', sub: 'Architectural staples and everyday couture designed to endure.' },
      curations: { title: 'Curations', sub: 'Limited capsule edits shaped around silhouette, mood, and form.' },
      accents: { title: 'Accents', sub: 'Leather goods, gilded jewellery, fragrance, and silk finishing touches.' },
      'new-arrivals': { title: 'New Arrivals', sub: 'Fresh from our Abuja atelier — the season’s latest releases.' }
    };

    if (category) {
      if (categoryCards) categoryCards.classList.add('hidden');
      const info = copyMap[category] || {
        title: category.charAt(0).toUpperCase() + category.slice(1).replace(/-/g, ' '),
        sub: `Explore our exclusive ${category.replace(/-/g, ' ')} edit.`
      };
      if (pageTitle) pageTitle.textContent = info.title;
      if (pageSubtitle) pageSubtitle.textContent = info.sub;
      loadProducts(true);
    } else {
      if (categoryCards) categoryCards.classList.remove('hidden');
      if (pageTitle) pageTitle.textContent = 'Our Collections';
      if (pageSubtitle) pageSubtitle.textContent = 'Curated edits crafted in Abuja for the modern connoisseur.';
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
          linkContainer.className = 'mt-4 p-5 bg-[#150C0E] border border-[#722F37] text-center';
          linkContainer.innerHTML = `
            <p class="text-[#F7EDE2] font-serif text-lg mb-2">Verification Link (Demo Mode)</p>
            <a href="${data.devLink}" target="_blank" class="block w-full break-all text-[#D99B9F] hover:text-[#F7EDE2] underline p-3 bg-[#0E0708]/70 text-sm">
              Click to Verify Account
            </a>
            <p class="text-xs text-gray-400 mt-3">Open this link to activate your account.</p>
          `;

          signUpForm.innerHTML = '';
          signUpForm.appendChild(linkContainer);

          const backBtn = document.createElement('button');
          backBtn.type = 'button';
          backBtn.className = 'mt-4 w-full text-center text-gray-400 hover:text-white text-xs uppercase tracking-[0.2em] underline';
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
          adminLink.className = 'text-[#F7EDE2] hover:text-[#D99B9F] transition-colors text-xs uppercase tracking-widest border border-[#F7EDE2]/25 px-3 py-1 hover:border-[#722F37]';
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
