(() => {
  'use strict';
  const nav = document.querySelector('.main-links');
  const navToggle = document.getElementById('mobileNavToggle');
  const topButton = document.getElementById('backToTop');
  const toast = document.getElementById('uxToast');
  let toastTimer;

  const showToast = (message, tone = 'info') => {
    if (!toast) return;
    toast.textContent = message;
    toast.dataset.tone = tone;
    toast.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('visible'), 2800);
  };
  window.RashdyUX = { showToast };

  if (nav && navToggle) {
    const setNav = (open) => {
      nav.classList.toggle('nav-open', open);
      navToggle.setAttribute('aria-expanded', String(open));
      navToggle.textContent = open ? '✕ إغلاق القائمة' : '☰ القائمة';
    };
    navToggle.addEventListener('click', () => setNav(!nav.classList.contains('nav-open')));
    nav.querySelectorAll('a').forEach(link => link.addEventListener('click', () => setNav(false)));
    window.addEventListener('resize', () => { if (window.innerWidth > 650) setNav(false); }, { passive: true });
  }

  if (topButton) {
    const updateTopButton = () => topButton.classList.toggle('visible', window.scrollY > 520);
    window.addEventListener('scroll', updateTopButton, { passive: true });
    updateTopButton();
    topButton.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  }

  const search = document.getElementById('gameSearch');
  document.addEventListener('keydown', event => {
    if (event.key === '/' && search && !/input|textarea|select/i.test(event.target.tagName)) {
      event.preventDefault();
      search.focus();
    }
    if (event.key === 'Escape' && nav?.classList.contains('nav-open')) navToggle?.click();
  });

  document.querySelectorAll('.game .play, .featured-cta, .hero-primary').forEach(button => {
    button.addEventListener('click', () => showToast('جاري تجهيز الجولة…', 'success'), { passive: true });
  });
  document.getElementById('installBtn')?.addEventListener('click', () => showToast('يمكنك تثبيت Rashdy Games من قائمة المتصفح.', 'info'), { passive: true });

  const avatarFallback = event => { event.currentTarget.src = '/icons/icon.svg'; event.currentTarget.removeEventListener('error', avatarFallback); };
  document.querySelectorAll('img').forEach(image => image.addEventListener('error', avatarFallback));
})();
