(() => {
  const dialog = document.querySelector('#project-detail');
  if (typeof dialog.showModal !== 'function') return;

  const title = dialog.querySelector('#project-detail-title');
  const body = dialog.querySelector('.project-detail-body');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let opener;
  let expansion;

  function openProject(button) {
    if (dialog.open) return;

    const card = button.closest('.exhibit');
    const start = card.getBoundingClientRect();
    const content = card.querySelector('template').content.cloneNode(true);
    const cover = card.querySelector('.exhibit-art').cloneNode();
    cover.className = 'project-detail-art';
    cover.removeAttribute('loading');
    content.querySelector('.project-detail-overview').prepend(cover);

    title.textContent = card.querySelector('h3').textContent;
    body.replaceChildren(content);
    opener = button;
    document.documentElement.classList.add('has-project-detail');
    dialog.showModal();
    dialog.scrollTop = 0;

    if (motion.matches) return;

    const end = dialog.getBoundingClientRect();
    const x = start.left + start.width / 2 - (end.left + end.width / 2);
    const visibleTop = Math.max(start.top, 0);
    const visibleBottom = Math.min(start.bottom, window.innerHeight);
    const y = (visibleTop + visibleBottom) / 2 - (end.top + end.height / 2);
    const scale = Math.max(.52, Math.min(.92, start.width / end.width, start.height / end.height));
    expansion = dialog.animate([
      { opacity: .28, transform: `translate(${x}px, ${y}px) scale(${scale})` },
      { opacity: 1, transform: 'none' },
    ], { duration: 290, easing: 'cubic-bezier(.2, .68, .25, 1)' });
  }

  for (const button of document.querySelectorAll('.project-gallery .exhibit-open')) {
    button.hidden = false;
    button.addEventListener('click', () => openProject(button));
  }

  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
      dialog.close();
    }
  });

  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    expansion?.cancel();
    for (const video of body.querySelectorAll('video')) video.pause();
    body.replaceChildren();
    document.documentElement.classList.remove('has-project-detail');
    opener?.focus({ preventScroll: true });
  });
})();
