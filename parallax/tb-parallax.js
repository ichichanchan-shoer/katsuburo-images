function tbpParallaxInit() {  'use strict';

  var wrap = document.getElementById('tb-parallax');
  if (!wrap) return;
  if (wrap.dataset.tbpStarted) return;
  wrap.dataset.tbpStarted = '1';

  /* Scroll-driven multi-plane parallax, scoped to the #tb-parallax section.
     Progress p is the scroll position inside the tall wrapper (0..1).
     All transforms / visibility are a pure reversible function of p. */

  var REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var FINE_POINTER = window.matchMedia('(pointer: fine)').matches;

  /* Transition windows (one-way tilt-down reveals) */
  var T = [
    [0.14, 0.20],
    [0.36, 0.42],
    [0.58, 0.64],
    [0.80, 0.86]
  ];

  function clamp01(v) { return Math.min(1, Math.max(0, v)); }
  function lerp(a, b, t) { return a + (b - a) * t; }

  var scenes = Array.prototype.map.call(wrap.querySelectorAll('.tbp-scene'), function (el, i) {
    return {
      el: el,
      scene: el.querySelector('.tbp-z-scene'),
      mid: el.querySelector('.tbp-z-mid'),
      near: el.querySelector('.tbp-z-near'),
      copy: el.querySelector('.tbp-copy'),
      coverTitle: el.querySelector('.tbp-cover-title'),
      enterStart: i === 0 ? 0 : T[i - 1][0],
      enterEnd: i === 0 ? 0 : T[i - 1][1],
      exitStart: i < 4 ? T[i][0] : 1,
      exitEnd: i < 4 ? T[i][1] : 1
    };
  });

  var pointerX = 0, pointerY = 0;   // target (-1..1)
  var pointerCX = 0, pointerCY = 0; // current (lerped)
  if (FINE_POINTER && !REDUCED) {
    window.addEventListener('pointermove', function (e) {
      pointerX = (e.clientX / window.innerWidth) * 2 - 1;
      pointerY = (e.clientY / window.innerHeight) * 2 - 1;
    }, { passive: true });
  }

  function setLayer(img, depth, baseScale, travel, q, push, px, py, H) {
    if (!img) return;
    var ty = lerp(travel, -travel, q) * H - push * depth * 0.10 * H;
    var tx = -px * depth * 14;
    var tyy = ty - py * depth * 8;
    img.style.transform =
      'translate3d(' + tx + 'px, ' + tyy + 'px, 0) scale(' + (baseScale + push * depth * 0.03) + ')';
  }

  function render(p) {
    var H = window.innerHeight;
    pointerCX = lerp(pointerCX, pointerX, 0.06);
    pointerCY = lerp(pointerCY, pointerY, 0.06);
    var px = pointerCX, py = pointerCY;

    scenes.forEach(function (s, i) {
      var visible = p >= s.enterStart && p < s.exitEnd;
      s.el.style.visibility = visible ? 'visible' : 'hidden';
      if (!visible) {
        s.el.style.willChange = '';
        return;
      }
      s.el.style.willChange = 'clip-path, transform';

      /* reveal: incoming scene clips open from the bottom edge upward */
      if (i === 0) {
        s.el.style.clipPath = 'none';
      } else {
        var t = clamp01((p - s.enterStart) / (s.enterEnd - s.enterStart));
        s.el.style.clipPath = t >= 1 ? 'none' : 'inset(' + ((1 - t) * 100) + '% 0 0 0)';
      }

      /* local life progress for within-scene parallax */
      var q = clamp01((p - s.enterStart) / Math.max(0.0001, s.exitEnd - s.enterStart));

      /* outgoing push during the next transition */
      var push = i < 4 ? clamp01((p - s.exitStart) / (s.exitEnd - s.exitStart)) : 0;

      setLayer(s.scene, 0.35, 1.10, 0.018, q, push, px, py, H);
      setLayer(s.mid, 0.7, 1.15, 0.045, q, push, px, py, H);
      setLayer(s.near, 1.0, 1.19, 0.07, q, push, px, py, H);

      /* copy: fade in after the reveal completes, drift slowly with q */
      if (s.copy) {
        var fadeIn = clamp01((p - s.enterEnd - 0.005) / 0.03);
        var fadeOut = i < 4 ? 1 - clamp01((p - s.exitStart) / 0.03) : 1;
        var op = Math.min(fadeIn, fadeOut);
        s.copy.style.opacity = String(op);
        var drift = lerp(0.012, -0.012, q) * H;
        var base = s.copy.classList.contains('tbp-copy-center') ? 'translateX(-50%) ' : '';
        s.copy.style.transform = base + 'translateY(' + drift + 'px)';
      }

      /* cover title drifts up at its own mid-depth speed and fades as scrolling begins */
      if (s.coverTitle) {
        var ct = clamp01((p - 0.02) / 0.16);
        s.coverTitle.style.transform = 'translateY(' + (-0.16 * ct * H) + 'px)';
        s.coverTitle.style.opacity = String(1 - clamp01((p - 0.10) / 0.07));
      }
    });
  }

  function sectionProgress() {
    var rect = wrap.getBoundingClientRect();
    var total = wrap.offsetHeight - window.innerHeight;
    if (total <= 0) return 0;
    return clamp01(-rect.top / total);
  }

  function inView() {
    var rect = wrap.getBoundingClientRect();
    return rect.bottom > 0 && rect.top < window.innerHeight;
  }

  function loop() {
    if (inView()) render(sectionProgress());
    requestAnimationFrame(loop);
  }

  render(0);
  requestAnimationFrame(loop);

  /* warm-decode offscreen 4K layers after the cover boots */
  Array.prototype.forEach.call(wrap.querySelectorAll('.tbp-scene:not(:first-child) img'), function (img) {
    if (img.decode) img.decode().catch(function () {});
  });

  /* ---------- about dialog ---------- */
  var dialog = wrap.querySelector('dialog.tbp-about');
  Array.prototype.forEach.call(wrap.querySelectorAll('.tbp-open-about'), function (btn) {
    btn.addEventListener('click', function () {
      if (dialog && !dialog.open && dialog.showModal) dialog.showModal();
    });
  });
}

/* Loader support: the markup may be injected after this script is parsed.
   Start immediately when #tb-parallax is present, otherwise wait for it. */
function tbpBootParallax() {
  if (document.getElementById('tb-parallax')) { tbpParallaxInit(); return; }
  var n = 0;
  var timer = setInterval(function () {
    if (document.getElementById('tb-parallax') || ++n > 200) {
      clearInterval(timer);
      if (document.getElementById('tb-parallax')) tbpParallaxInit();
    }
  }, 50);
}
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', tbpBootParallax);
} else {
  tbpBootParallax();
}
