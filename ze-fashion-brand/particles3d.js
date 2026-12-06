import * as THREE from './vendor/three.module.js';

/**
 * Scene 4 — Abstract 3D Sculptural Particle Experience
 * Morphs cleanly between three formations controlled by ScrollTrigger progress:
 *   0.0 -> Architectural Woven Monolith
 *   0.5 -> Sculptural Silk Torus / Twisted Ribbon
 *   1.0 -> Orbital Horizon Constellation
 */
(function initZeParticles() {
  const section = document.getElementById('scene-particles');
  const canvas = document.getElementById('zeParticleCanvas');
  if (!section || !canvas) return;

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }

  if (!window.zeParticlesState) {
    window.zeParticlesState = { progress: 0, phase: 0 };
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: false,
      powerPreference: 'high-performance'
    });
  } catch (err) {
    console.warn('WebGL unavailable for particle scene:', err.message);
    return;
  }

  const isCompact = window.innerWidth < 768;
  const COUNT = isCompact ? 950 : 2400;

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(section.clientWidth, section.clientHeight, false);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, section.clientWidth / Math.max(section.clientHeight, 1), 0.1, 100);
  camera.position.set(0, 0, isCompact ? 9.6 : 7.8);

  // Target formation arrays
  const posA = new Float32Array(COUNT * 3); // Formation 0: Architectural Woven Monolith
  const posB = new Float32Array(COUNT * 3); // Formation 1: Sculptural Twisted Silk Torus
  const posC = new Float32Array(COUNT * 3); // Formation 2: Orbital Horizon Constellation
  const positions = new Float32Array(COUNT * 3);
  const colors = new Float32Array(COUNT * 3);
  const sizes = new Float32Array(COUNT);
  const seeds = new Float32Array(COUNT);

  const cream = new THREE.Color('#F4EBDD');
  const softTan = new THREE.Color('#DFC192');
  const terracotta = new THREE.Color('#C96F50');

  for (let i = 0; i < COUNT; i++) {
    const i3 = i * 3;
    const t = i / COUNT;
    seeds[i] = Math.random() * Math.PI * 2;
    sizes[i] = 1.6 + Math.random() * 2.8;

    // Color mix: Warm Cream base with Soft Tan & subtle Terracotta accents
    const mixRand = Math.random();
    const col = mixRand > 0.72 ? softTan : (mixRand > 0.14 ? cream : terracotta);
    colors[i3] = col.r;
    colors[i3 + 1] = col.g;
    colors[i3 + 2] = col.b;

    // Formation 0: Woven Architectural Monolith (vertical/horizontal lattice planes & diamond symmetry)
    const plane = i % 3;
    const u = ((i % 48) / 48 - 0.5) * 3.6;
    const v = ((Math.floor(i / 48) / (COUNT / 48)) - 0.5) * 4.4;
    if (plane === 0) {
      posA[i3] = u;
      posA[i3 + 1] = v;
      posA[i3 + 2] = Math.sin(u * 2.4) * 0.45;
    } else if (plane === 1) {
      posA[i3] = Math.cos(v * 1.4) * 1.45 * Math.sign(u || 1);
      posA[i3 + 1] = v;
      posA[i3 + 2] = u * 0.85;
    } else {
      const diaAngle = t * Math.PI * 10;
      const diaR = 1.9 * (1 - Math.abs(v) / 2.4);
      posA[i3] = Math.cos(diaAngle) * Math.max(0.25, diaR);
      posA[i3 + 1] = v;
      posA[i3 + 2] = Math.sin(diaAngle) * Math.max(0.25, diaR);
    }

    // Formation 1: Sculptural Silk Torus / Twisted Couture Ribbon
    const theta = t * Math.PI * 2 * 14;
    const phi = t * Math.PI * 2;
    const majorR = 2.05 + 0.35 * Math.sin(phi * 3.0);
    const minorR = 0.68 + 0.18 * Math.cos(theta * 0.5);
    posB[i3] = (majorR + minorR * Math.cos(theta)) * Math.cos(phi);
    posB[i3 + 1] = minorR * Math.sin(theta) + 0.55 * Math.sin(phi * 2.0);
    posB[i3 + 2] = (majorR + minorR * Math.cos(theta)) * Math.sin(phi);

    // Formation 2: Orbital Horizon Constellation (celestial sphere + tilted equatorial band)
    if (i < COUNT * 0.62) {
      const k = i / (COUNT * 0.62);
      const y = 1 - k * 2;
      const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
      const goldenAngle = i * 2.399963229728653;
      const rSphere = 2.15;
      posC[i3] = Math.cos(goldenAngle) * radiusAtY * rSphere;
      posC[i3 + 1] = y * rSphere;
      posC[i3 + 2] = Math.sin(goldenAngle) * radiusAtY * rSphere;
    } else {
      const ringT = ((i - COUNT * 0.62) / (COUNT * 0.38)) * Math.PI * 2;
      const ringR = 2.85 + (Math.random() - 0.5) * 0.55;
      const tilt = 0.36;
      const rx = Math.cos(ringT) * ringR;
      const rz = Math.sin(ringT) * ringR;
      posC[i3] = rx;
      posC[i3 + 1] = rz * Math.sin(tilt) + (Math.random() - 0.5) * 0.12;
      posC[i3 + 2] = rz * Math.cos(tilt);
    }

    // Initialize in Formation 0
    positions[i3] = posA[i3];
    positions[i3 + 1] = posA[i3 + 1];
    positions[i3 + 2] = posA[i3 + 2];
  }

  const geometry = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', posAttr);
  geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 1.75) }
    },
    vertexShader: `
      attribute vec3 aColor;
      attribute float aSize;
      attribute float aSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vColor = aColor;
        vec3 transformed = position;
        transformed.y += sin(uTime * 0.7 + aSeed) * 0.045;
        vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = aSize * uPixelRatio * (18.0 / max(1.0, -mvPosition.z));
        vAlpha = 0.55 + 0.35 * sin(uTime * 0.9 + aSeed);
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;

      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float d = length(uv);
        if (d > 0.5) discard;
        float strength = pow(1.0 - (d * 2.0), 2.1);
        gl_FragColor = vec4(vColor, strength * vAlpha);
      }
    `
  });

  const points = new THREE.Points(geometry, material);
  scene.add(points);

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  if (!isCompact) {
    section.addEventListener('pointermove', (e) => {
      const rect = section.getBoundingClientRect();
      pointer.tx = ((e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5) * 0.45;
      pointer.ty = ((e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5) * 0.3;
    }, { passive: true });
  }

  let smoothProgress = 0;
  let rafId = null;
  let isVisible = false;
  let startTime = performance.now();

  function renderFrame(now) {
    if (!isVisible) {
      rafId = null;
      return;
    }

    const elapsed = (now - startTime) * 0.001;
    material.uniforms.uTime.value = elapsed;

    const targetProgress = Math.max(0, Math.min(1, Number(window.zeParticlesState?.progress || 0)));
    smoothProgress += (targetProgress - smoothProgress) * 0.08;

    pointer.x += (pointer.tx - pointer.x) * 0.05;
    pointer.y += (pointer.ty - pointer.y) * 0.05;

    const arr = posAttr.array;
    if (smoothProgress <= 0.5) {
      const k = smoothProgress * 2.0;
      const easeK = k * k * (3 - 2 * k);
      for (let i = 0; i < arr.length; i++) {
        arr[i] = posA[i] + (posB[i] - posA[i]) * easeK;
      }
    } else {
      const k = (smoothProgress - 0.5) * 2.0;
      const easeK = k * k * (3 - 2 * k);
      for (let i = 0; i < arr.length; i++) {
        arr[i] = posB[i] + (posC[i] - posB[i]) * easeK;
      }
    }
    posAttr.needsUpdate = true;

    points.rotation.y = elapsed * 0.14 + smoothProgress * Math.PI * 0.9 + pointer.x;
    points.rotation.x = Math.sin(elapsed * 0.18) * 0.1 + pointer.y;
    camera.position.z = (isCompact ? 9.6 : 7.8) - Math.sin(smoothProgress * Math.PI) * 0.85;

    renderer.render(scene, camera);
    rafId = requestAnimationFrame(renderFrame);
  }

  function startLoop() {
    if (rafId === null && isVisible) {
      rafId = requestAnimationFrame(renderFrame);
    }
  }

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        isVisible = entry.isIntersecting;
        if (isVisible) startLoop();
      });
    }, { threshold: 0.05 });
    observer.observe(section);
  } else {
    isVisible = true;
    startLoop();
  }

  window.addEventListener('resize', () => {
    const w = section.clientWidth;
    const h = Math.max(section.clientHeight, 1);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const pr = Math.min(window.devicePixelRatio || 1, 1.75);
    material.uniforms.uPixelRatio.value = pr;
    renderer.setPixelRatio(pr);
    renderer.setSize(w, h, false);
  });

  window.addEventListener('pagehide', () => {
    isVisible = false;
    if (rafId !== null) cancelAnimationFrame(rafId);
    geometry.dispose();
    material.dispose();
    renderer.dispose();
  });
})();
