// Theme toggle (remembers choice)
(function () {
  const root = document.documentElement;
  const btn = document.getElementById('themeToggle');
  const label = btn.querySelector('.theme-label');
  const saved = localStorage.getItem('sp-theme');
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const set = (mode) => {
    root.setAttribute('data-theme', mode);
    label.textContent = mode === 'dark' ? 'Light mode' : 'Dark mode';
    localStorage.setItem('sp-theme', mode);
  };
  set(saved || (prefersDark ? 'dark' : 'light'));
  btn.addEventListener('click', () => set(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'));
})();

// Reveal sections on scroll
const io = new IntersectionObserver((entries) => {
  entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
}, { threshold: 0.12 });
document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

// Highlight current section in sidebar nav
const links = [...document.querySelectorAll('.nav a')];
const spy = new IntersectionObserver((entries) => {
  entries.forEach((e) => {
    if (e.isIntersecting) {
      links.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === '#' + e.target.id));
    }
  });
}, { rootMargin: '-40% 0px -55% 0px' });
document.querySelectorAll('main section[id]').forEach((s) => spy.observe(s));

document.getElementById('year').textContent = new Date().getFullYear();

// Open certificates and photos in a larger view (falls back to a normal link)
(function () {
  const view = document.getElementById('certView');
  if (!view || !view.showModal) return;
  const img = view.querySelector('img');
  document.querySelectorAll('.cert, [data-view]').forEach((card) => card.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    img.src = card.href;
    img.alt = card.querySelector('img').alt;
    view.querySelector('p').textContent = card.dataset.caption || card.querySelector('strong').textContent;
    view.classList.toggle('small', card.dataset.view === 'small');
    view.showModal();
  }));
  view.addEventListener('click', (e) => { if (e.target === view || e.target.closest('.cert-close')) view.close(); });
})();

// Convocation video: plays only my part of the clip
(function () {
  const box = document.querySelector('.convo-video');
  if (!box) return;
  const video = box.querySelector('video');
  const btn = box.querySelector('.convo-play');
  const start = +box.dataset.start, end = +box.dataset.end;
  video.controls = false;
  btn.hidden = false;
  const show = (playing) => {
    box.classList.toggle('playing', playing);
    btn.setAttribute('aria-label', playing ? 'Pause the convocation video' : 'Play the convocation video');
  };
  btn.addEventListener('click', () => {
    if (!video.paused) { video.pause(); return; }
    if (video.readyState && (video.currentTime < start - 0.1 || video.currentTime >= end - 0.1)) video.currentTime = start;
    video.play().catch(() => { video.controls = true; btn.hidden = true; });
  });
  video.addEventListener('playing', () => { box.classList.add('started'); show(true); });
  video.addEventListener('pause', () => show(false));
  video.addEventListener('timeupdate', () => {
    if (video.currentTime < end) return;
    video.pause();
    show(false);
    box.classList.remove('started');
    video.load();   // back to the cover image
  });
})();
