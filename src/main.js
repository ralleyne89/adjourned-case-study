// Motion for the case study. Content is fully visible without this file:
// every hidden start state is set here, and only when the visitor allows motion.
(function () {
  'use strict';
  var gsap = window.gsap;
  var ScrollTrigger = window.ScrollTrigger;
  if (!gsap || !ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);

  var mm = gsap.matchMedia();
  mm.add('(prefers-reduced-motion: no-preference)', function () {
    var ease = 'power3.out';

    // Hero: a short, calm entrance.
    gsap.from('.hero-in', {
      y: 24,
      autoAlpha: 0,
      duration: 0.9,
      ease: ease,
      stagger: 0.08,
      clearProps: 'transform,opacity,visibility',
    });

    // Hero media settles as the page starts to scroll.
    gsap.fromTo(
      '.hero-frame',
      { scale: 1 },
      {
        scale: 0.97,
        ease: 'none',
        scrollTrigger: { trigger: '.hero-frame', start: 'top 20%', end: 'bottom top', scrub: true },
      }
    );

    // Section content reveals once, in small batches.
    gsap.set('.reveal', { y: 28, autoAlpha: 0 });
    ScrollTrigger.batch('.reveal', {
      start: 'top 88%',
      once: true,
      onEnter: function (els) {
        gsap.to(els, { y: 0, autoAlpha: 1, duration: 0.8, ease: ease, stagger: 0.08, overwrite: true });
      },
    });

    // Eval rows land one after another when the table arrives.
    gsap.from('.eval-table tbody tr', {
      autoAlpha: 0,
      x: -12,
      duration: 0.5,
      ease: ease,
      stagger: 0.04,
      scrollTrigger: { trigger: '.eval-table', start: 'top 80%', once: true },
    });
  });
})();
