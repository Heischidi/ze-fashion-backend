// =====================================================================
// ZĒ — GSAP + ScrollTrigger Cinematic Choreography Engine
// =====================================================================
(function () {
  function initCinematicMotion() {
    const gsap = window.gsap;
    const ScrollTrigger = window.ScrollTrigger;
    if (!gsap || !ScrollTrigger) return;

    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    gsap.registerPlugin(ScrollTrigger);
    document.documentElement.classList.add('ze-gsap-ready');

    // Global scroll progress bar
    const progressBar = document.querySelector('.ze-scroll-progress__bar');
    if (progressBar) {
      gsap.to(progressBar, {
        scaleX: 1,
        ease: 'none',
        scrollTrigger: {
          trigger: document.documentElement,
          start: 'top top',
          end: 'bottom bottom',
          scrub: 0.25
        }
      });
    }

    // Scene 1: Lightweight ambient atmospheric motes on 2D canvas
    const openCanvas = document.getElementById('openingParticlesCanvas');
    if (openCanvas) {
      const ctx = openCanvas.getContext('2d');
      const openSection = document.getElementById('scene-opening');
      if (ctx && openSection) {
        const dustCount = window.innerWidth < 768 ? 22 : 42;
        const motes = Array.from({ length: dustCount }).map(() => ({
          x: Math.random(),
          y: Math.random(),
          r: 0.7 + Math.random() * 1.4,
          vy: -(0.00018 + Math.random() * 0.00032),
          vx: (Math.random() - 0.5) * 0.00018,
          a: 0.16 + Math.random() * 0.42
        }));
        let openVisible = true;
        let openRaf = null;

        function sizeOpenCanvas() {
          openCanvas.width = openSection.clientWidth;
          openCanvas.height = openSection.clientHeight;
        }
        sizeOpenCanvas();
        window.addEventListener('resize', sizeOpenCanvas);

        function tickDust() {
          if (!openVisible) {
            openRaf = null;
            return;
          }
          const w = openCanvas.width;
          const h = openCanvas.height;
          ctx.clearRect(0, 0, w, h);
          for (const m of motes) {
            m.x += m.vx;
            m.y += m.vy;
            if (m.y < -0.02) m.y = 1.02;
            if (m.x < -0.02) m.x = 1.02;
            if (m.x > 1.02) m.x = -0.02;
            ctx.beginPath();
            ctx.arc(m.x * w, m.y * h, m.r, 0, Math.PI * 2);
            ctx.fillStyle = m.a > 0.36
              ? `rgba(110, 31, 43, ${m.a * 0.42})`
              : `rgba(36, 26, 25, ${m.a * 0.32})`;
            ctx.fill();
          }
          openRaf = requestAnimationFrame(tickDust);
        }

        if ('IntersectionObserver' in window) {
          const obs = new IntersectionObserver((entries) => {
            openVisible = entries[0]?.isIntersecting ?? true;
            if (openVisible && openRaf === null) openRaf = requestAnimationFrame(tickDust);
          }, { threshold: 0.01 });
          obs.observe(openSection);
        } else {
          openRaf = requestAnimationFrame(tickDust);
        }
      }
    }

    const mm = gsap.matchMedia();

    // Shared motion across desktop & mobile
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      // Scene 1 Entrance Choreography (Asymmetric Editorial Exhibition Spread)
      const openingSpread = document.querySelector('#scene-opening .ze-opening__spread');
      if (openingSpread) {
        const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
        tl.from('.ze-open-eyebrow', { y: 18, opacity: 0, duration: 0.8 })
          .from('.ze-opening__headline', { y: 26, opacity: 0, duration: 0.95 }, '-=0.5')
          .from('.ze-opening__sub', { y: 18, opacity: 0, duration: 0.8 }, '-=0.6')
          .from('.ze-open-index__link', { y: 14, opacity: 0, stagger: 0.06, duration: 0.65 }, '-=0.5')
          .fromTo('.ze-hero-plate--main',
            { clipPath: 'inset(12% 0% 0% 0%)', opacity: 0 },
            { clipPath: 'inset(0% 0% 0% 0%)', opacity: 1, duration: 1.15 },
            0.15
          )
          .from('.ze-hero-plate--main img', { scale: 1.1, duration: 1.35 }, 0.15)
          .from('.ze-hero-plate--detail', { y: 24, opacity: 0, duration: 0.9 }, 0.45)
          .from('.ze-opening__foot', { opacity: 0, duration: 0.7 }, 0.6);

        const copyBlock = document.querySelector('#scene-opening .ze-opening__copy');
        const mainPlate = document.querySelector('#scene-opening .ze-hero-plate--main');
        const detailPlate = document.querySelector('#scene-opening .ze-hero-plate--detail');

        if (copyBlock) {
          gsap.to(copyBlock, {
            yPercent: -8,
            ease: 'none',
            scrollTrigger: { trigger: '#scene-opening', start: 'top top', end: 'bottom top', scrub: 0.8 }
          });
        }
        if (mainPlate) {
          gsap.to(mainPlate, {
            yPercent: -6,
            ease: 'none',
            scrollTrigger: { trigger: '#scene-opening', start: 'top top', end: 'bottom top', scrub: 0.8 }
          });
        }
        if (detailPlate) {
          gsap.to(detailPlate, {
            yPercent: -18,
            ease: 'none',
            scrollTrigger: { trigger: '#scene-opening', start: 'top top', end: 'bottom top', scrub: 0.8 }
          });
        }
      }

      // Scene 5 Manifesto: Word-by-word illumination on scroll
      const quoteEl = document.querySelector('.ze-manifesto__quote');
      if (quoteEl && !quoteEl.dataset.zeSplitDone) {
        quoteEl.dataset.zeSplitDone = '1';
        const wrapTextNode = (node, frag) => {
          const parts = node.textContent.split(/(\s+)/);
          for (const part of parts) {
            if (!part) continue;
            if (/^\s+$/.test(part)) {
              frag.appendChild(document.createTextNode(part));
            } else {
              const span = document.createElement('span');
              span.className = 'ze-manifesto__word';
              span.textContent = part;
              frag.appendChild(span);
            }
          }
        };
        const newFrag = document.createDocumentFragment();
        Array.from(quoteEl.childNodes).forEach((child) => {
          if (child.nodeType === Node.TEXT_NODE) {
            wrapTextNode(child, newFrag);
          } else if (child.nodeType === Node.ELEMENT_NODE) {
            const clone = child.cloneNode(false);
            const innerFrag = document.createDocumentFragment();
            wrapTextNode(child, innerFrag);
            clone.appendChild(innerFrag);
            newFrag.appendChild(clone);
          }
        });
        quoteEl.innerHTML = '';
        quoteEl.appendChild(newFrag);

        const words = quoteEl.querySelectorAll('.ze-manifesto__word');
        if (words.length) {
          gsap.fromTo(words,
            { opacity: 0.16, y: 8 },
            {
              opacity: 1,
              y: 0,
              stagger: 0.045,
              ease: 'power2.out',
              scrollTrigger: {
                trigger: '#scene-manifesto',
                start: 'top 76%',
                end: 'center 42%',
                scrub: 0.7
              }
            }
          );
        }
      }

      // Manifesto portrait gentle parallax
      const manifestoImg = document.querySelector('.ze-manifesto__portrait img');
      if (manifestoImg) {
        gsap.fromTo(manifestoImg, { yPercent: -6, scale: 1.09 }, {
          yPercent: 6,
          scale: 1,
          ease: 'none',
          scrollTrigger: {
            trigger: '#scene-manifesto',
            start: 'top bottom',
            end: 'bottom top',
            scrub: 0.8
          }
        });
      }

      // Curtain reveals on Collection Act I / Act II
      gsap.utils.toArray('.ze-curtain').forEach((curtain) => {
        gsap.fromTo(curtain,
          { clipPath: 'inset(14% 0% 0% 0%)' },
          {
            clipPath: 'inset(0% 0% 0% 0%)',
            duration: 1.25,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: curtain,
              start: 'top 84%',
              once: true
            }
          }
        );
        const img = curtain.querySelector('img');
        if (img) {
          gsap.fromTo(img, { yPercent: -6, scale: 1.09 }, {
            yPercent: 6,
            scale: 1.01,
            ease: 'none',
            scrollTrigger: {
              trigger: curtain,
              start: 'top bottom',
              end: 'bottom top',
              scrub: 0.8
            }
          });
        }
      });

      // Stagger editorial content reveals
      gsap.utils.toArray('.ze-stagger-group').forEach((group) => {
        const items = group.querySelectorAll('.ze-stagger-item');
        if (!items.length) return;
        gsap.from(items, {
          y: 28,
          opacity: 0,
          duration: 0.9,
          stagger: 0.11,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: group,
            start: 'top 84%',
            once: true
          }
        });
      });

      // Scene 8 Footer Wordmark subtle architectural rise
      const footerWordmark = document.querySelector('.footer-wordmark');
      if (footerWordmark) {
        gsap.fromTo(footerWordmark, { yPercent: 22 }, {
          yPercent: 0,
          ease: 'none',
          scrollTrigger: {
            trigger: '.site-footer',
            start: 'top 95%',
            end: 'bottom bottom',
            scrub: 0.8
          }
        });
      }

      // Interior Page Hero entrance + [data-parallax-img]
      const pageHero = document.querySelector('.page-hero, .ze-open-story, .ze-open-collections, .ze-open-dept, .ze-open-lookbook, .ze-open-utility');
      if (pageHero) {
        const heroEls = pageHero.querySelectorAll('.crumbs, .breadcrumb, .eyebrow, h1, p');
        if (heroEls.length) {
          gsap.from(heroEls, {
            y: 22,
            opacity: 0,
            duration: 0.85,
            stagger: 0.08,
            ease: 'power3.out',
            clearProps: 'transform,opacity'
          });
        }
      }

      gsap.utils.toArray('[data-parallax-img]').forEach((img) => {
        gsap.fromTo(img, { yPercent: -5, scale: 1.08 }, {
          yPercent: 5,
          scale: 1.01,
          ease: 'none',
          scrollTrigger: {
            trigger: img.parentElement || img,
            start: 'top bottom',
            end: 'bottom top',
            scrub: 0.7
          }
        });
      });
    });

    // Desktop-only pinned transformations (>= 1024px)
    mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
      // Scene 2: Pinned Hero Aperture Expansion + Background Tone Shift
      const heroPin = document.getElementById('scene-hero-transform');
      const heroAperture = heroPin ? heroPin.querySelector('.ze-hero-aperture') : null;
      const heroSlider = document.getElementById('hero-slider');
      if (heroPin && heroAperture) {
        const tlHero = gsap.timeline({
          scrollTrigger: {
            trigger: heroPin,
            start: 'top top',
            end: '+=135%',
            pin: true,
            scrub: 1,
            anticipatePin: 1
          }
        });

        tlHero.fromTo(heroAperture,
          { clipPath: 'inset(10% 11% 10% 11%)', backgroundColor: '#241A19' },
          { clipPath: 'inset(0% 0% 0% 0%)', backgroundColor: '#1A1211', ease: 'none' },
          0
        );

        if (heroSlider) {
          tlHero.fromTo(heroSlider, { scale: 1.1 }, { scale: 1, ease: 'none' }, 0);
        }

        const chapterTag = heroPin.querySelector('.ze-hero-chapter-tag');
        if (chapterTag) {
          tlHero.fromTo(chapterTag, { y: 18, opacity: 0.4 }, { y: 0, opacity: 1, ease: 'none' }, 0);
        }
      }

      // Scene 3: Horizontal typography drift on Collection Act I
      const overlapHeading = document.querySelector('#scene-collections .ze-overlap-heading');
      if (overlapHeading) {
        gsap.fromTo(overlapHeading, { x: 40 }, {
          x: -24,
          ease: 'none',
          scrollTrigger: {
            trigger: '#scene-collections',
            start: 'top 80%',
            end: 'center top',
            scrub: 0.9
          }
        });
      }

      // Scene 3 Act III: Opposing vertical parallax tiles
      const accentCols = gsap.utils.toArray('.ze-accent-parallax');
      accentCols.forEach((col, i) => {
        const offset = i % 2 === 0 ? -36 : 42;
        gsap.fromTo(col, { y: -offset }, {
          y: offset,
          ease: 'none',
          scrollTrigger: {
            trigger: '.ze-accents-stage',
            start: 'top bottom',
            end: 'bottom top',
            scrub: 0.9
          }
        });
      });

      // Scene 4: Pinned Three.js Particle Sculpture Controller
      const particleSection = document.getElementById('scene-particles');
      if (particleSection) {
        ScrollTrigger.create({
          trigger: particleSection,
          start: 'top top',
          end: '+=175%',
          pin: true,
          scrub: 1,
          anticipatePin: 1,
          onUpdate: (self) => updateParticleNarrative(self.progress)
        });
      }
    });

    // Tablet/Mobile unpinned fluid transformations (< 1024px)
    mm.add('(max-width: 1023px) and (prefers-reduced-motion: no-preference)', () => {
      const heroPin = document.getElementById('scene-hero-transform');
      const heroAperture = heroPin ? heroPin.querySelector('.ze-hero-aperture') : null;
      if (heroPin && heroAperture) {
        gsap.fromTo(heroAperture,
          { clipPath: 'inset(4% 3% 4% 3%)' },
          {
            clipPath: 'inset(0% 0% 0% 0%)',
            ease: 'none',
            scrollTrigger: {
              trigger: heroPin,
              start: 'top 85%',
              end: 'top 15%',
              scrub: 0.6
            }
          }
        );
      }

      const particleSection = document.getElementById('scene-particles');
      if (particleSection) {
        ScrollTrigger.create({
          trigger: particleSection,
          start: 'top bottom',
          end: 'bottom top',
          scrub: 0.6,
          onUpdate: (self) => updateParticleNarrative(self.progress)
        });
      }
    });

    // Dynamic Product & Lookbook animation hooks
    function animateProductCards(scopeEl) {
      const container = scopeEl || document;
      const cards = container.querySelectorAll('.zp-card:not([data-ze-animated])');
      if (!cards.length) return;
      cards.forEach((c) => { c.dataset.zeAnimated = '1'; });
      gsap.from(cards, {
        y: 30,
        opacity: 0,
        duration: 0.8,
        stagger: 0.08,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: cards[0].parentElement || cards[0],
          start: 'top 86%',
          once: true
        }
      });
    }

    function animateLookbookGrid() {
      const tiles = document.querySelectorAll('#homeLookbookGrid .tile:not([data-ze-animated])');
      if (!tiles.length) return;
      tiles.forEach((t) => { t.dataset.zeAnimated = '1'; });
      gsap.from(tiles, {
        y: 36,
        opacity: 0,
        duration: 0.95,
        stagger: 0.1,
        ease: 'power3.out',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: '#homeLookbookGrid',
          start: 'top 84%',
          once: true
        }
      });
    }

    window.addEventListener('ze:products-rendered', (e) => {
      animateProductCards(e.detail?.container || document);
      ScrollTrigger.refresh();
    });

    window.addEventListener('ze:media-hydrated', () => {
      animateLookbookGrid();
      ScrollTrigger.refresh();
    });

    // Initial pass for fallback static markup
    animateLookbookGrid();
    animateProductCards(document);

    window.zeRefreshMotion = function () {
      ScrollTrigger.refresh();
    };

    window.addEventListener('pagehide', () => {
      mm.revert();
    });
  }

  let currentPhase = -1;
  const PHASES = [
    {
      index: '01',
      label: 'Observation',
      title: 'Look <em>Closer</em>',
      sub: 'Paying attention to what is already there — texture, proportion, and how cloth moves on the body.'
    },
    {
      index: '02',
      label: 'Perspective',
      title: 'Think Deeper. <em>Feel More.</em>',
      sub: 'Questioning first assumptions and allowing emotional awareness to guide form, colour and silhouette.'
    },
    {
      index: '03',
      label: 'Expression',
      title: '<em>Create.</em>',
      sub: 'Turning thought, feeling and observation into tangible clothing — every Art Piece made with intent.'
    }
  ];

  function updateParticleNarrative(progress) {
    if (!window.zeParticlesState) window.zeParticlesState = { progress: 0, phase: 0 };
    window.zeParticlesState.progress = progress;

    const nextPhase = progress < 0.34 ? 0 : (progress < 0.68 ? 1 : 2);
    if (nextPhase === currentPhase) return;
    currentPhase = nextPhase;
    window.zeParticlesState.phase = nextPhase;

    const data = PHASES[nextPhase];
    const titleEl = document.getElementById('particlePhaseTitle');
    const subEl = document.getElementById('particlePhaseSub');
    if (titleEl && subEl && data) {
      titleEl.innerHTML = data.title;
      subEl.textContent = data.sub;
    }

    document.querySelectorAll('.ze-phase-pill').forEach((pill) => {
      const idx = Number(pill.getAttribute('data-phase'));
      pill.classList.toggle('is-active', idx === nextPhase);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initCinematicMotion);
  } else {
    initCinematicMotion();
  }
})();
