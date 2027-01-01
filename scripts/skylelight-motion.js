/* SkyleLight motion and polish. Add to any page: <script src="/scripts/skylelight-motion.js" defer></script>
   Skip an area with the data-no-motion attribute. */
(() => {
  const CARD = '.panel,.card,.row-list .row,[data-animate]';
  const PRESS = 'button,.btn,[role="button"]';
  const style = document.createElement('style');
  style.textContent = `
  @media (prefers-reduced-motion:no-preference){
    html{scroll-behavior:smooth}
    :where(a,button,.btn,input,select,textarea){transition:background-color .2s,border-color .2s,color .2s,box-shadow .25s,translate .2s,scale .15s}
    .row-list .row,.card{transition:translate .25s cubic-bezier(.2,.8,.2,1),box-shadow .25s,border-color .25s,scale .15s}
    .row__icon{transition:scale .3s cubic-bezier(.3,1.6,.5,1),rotate .3s}
    :where(${PRESS}):active,.row-list .row:active{scale:.97}
    .sidebar__link{transition:background-color .2s,padding-left .2s}
    .sl-ripple{position:fixed;border-radius:50%;pointer-events:none;z-index:9999;background:#3b82f655}
  }
  @media (hover:hover) and (prefers-reduced-motion:no-preference){
    .row-list .row:hover,.card:hover{translate:0 -4px;box-shadow:0 14px 28px #0b1f3a22;border-color:#3b82f666}
    .row:hover .row__icon{scale:1.12;rotate:-6deg}
    :where(${PRESS}):hover{translate:0 -1px;box-shadow:0 6px 16px #0b1f3a26}
    .sidebar__link:hover{padding-left:1.25rem}
    tbody tr:hover{background:#3b82f612}
  }
  :focus-visible{outline:3px solid #3b82f6;outline-offset:2px}`;
  document.head.append(style);

  if (matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) return;

  const seen = new WeakSet();
  const io = new IntersectionObserver(entries => {
    entries.filter(e => e.isIntersecting).forEach((e, i) => {
      io.unobserve(e.target);
      e.target.animate(
        [{ opacity: 0, translate: '0 18px' }, { opacity: 1, translate: '0 0' }],
        { duration: 500, delay: Math.min(i, 8) * 60, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' });
    });
  }, { threshold: 0.08 });
  const scan = () => document.querySelectorAll(CARD).forEach(el => {
    if (seen.has(el) || el.closest('[data-no-motion]')) return;
    seen.add(el);
    io.observe(el);
  });
  scan();
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });

  addEventListener('pointerdown', e => {
    const t = e.target.closest(PRESS);
    if (!t || t.disabled || t.closest('[data-no-motion]')) return;
    const dot = document.createElement('span');
    dot.className = 'sl-ripple';
    Object.assign(dot.style, { left: e.clientX - 20 + 'px', top: e.clientY - 20 + 'px', width: '40px', height: '40px' });
    document.body.append(dot);
    dot.animate([{ scale: 0, opacity: 1 }, { scale: 3, opacity: 0 }], 500).onfinish = () => dot.remove();
  });
})();
