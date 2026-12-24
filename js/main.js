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

// Open certificates in a larger view (falls back to a normal link)
(function () {
  const view = document.getElementById('certView');
  if (!view || !view.showModal) return;
  const img = view.querySelector('img');
  document.querySelectorAll('.cert').forEach((card) => card.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    img.src = card.href;
    img.alt = card.querySelector('img').alt;
    view.querySelector('p').textContent = card.querySelector('strong').textContent;
    view.showModal();
  }));
  view.addEventListener('click', (e) => { if (e.target === view || e.target.closest('.cert-close')) view.close(); });
})();
