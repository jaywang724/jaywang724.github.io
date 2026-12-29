(() => {
  const links = Array.from(document.querySelectorAll('.site-nav a, .side-nav a'));
  const sections = links.map(link => document.querySelector(link.hash));
  const header = document.querySelector('.site-header');
  const research = document.querySelector('#research');
  const about = document.querySelector('.about-inner');
  const publications = Array.from(document.querySelectorAll('.publication'));
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let activeHash;
  let navFrame = 0;
  let effectFrame = 0;

  function markLocation(hash) {
    if (activeHash === hash) return;
    activeHash = hash;
    for (const link of links) {
      if (link.hash === hash) {
        link.setAttribute('aria-current', 'location');
      } else {
        link.removeAttribute('aria-current');
      }
    }
  }

  function syncLocation() {
    navFrame = 0;
    const headerBottom = header.getBoundingClientRect().bottom;
    const readingLine = headerBottom + Math.min(126, window.innerHeight * .18);
    const anchor = window.location.hash;
    const atEnd = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
    let activeSection = sections[0];
    let closest = -Infinity;
    for (const section of sections) {
      const { top, bottom } = section.getBoundingClientRect();
      if (atEnd && '#' + section.id === anchor && bottom > headerBottom && top < window.innerHeight) {
        activeSection = section;
        break;
      }
      if (top <= readingLine && (top > closest || (top === closest && '#' + section.id === anchor))) {
        activeSection = section;
        closest = top;
      }
    }
    markLocation('#' + activeSection.id);
  }

  function scheduleLocation() {
    if (!navFrame) navFrame = requestAnimationFrame(syncLocation);
  }

  function syncScrollEffects() {
    effectFrame = 0;
    const viewportHeight = window.innerHeight || 1;
    const aboutBox = about.getBoundingClientRect();
    const progress = Math.max(0, Math.min(1,
      (viewportHeight * .88 - aboutBox.top) / Math.max(aboutBox.height * .38, viewportHeight * .55)));
    about.style.setProperty('--about-progress', motion.matches ? '1' : progress.toFixed(3));

    const viewportCenter = viewportHeight * .5;
    let centeredPublication;
    let centeredDistance = Infinity;
    for (const publication of publications) {
      const box = publication.getBoundingClientRect();
      const distance = Math.abs((box.top + box.bottom) * .5 - viewportCenter);
      const focus = motion.matches ? 0 : Math.max(0, 1 - distance / (viewportHeight * .68));
      publication.style.setProperty('--research-focus', focus.toFixed(3));
      if (distance < centeredDistance) {
        centeredDistance = distance;
        centeredPublication = publication;
      }
    }
    for (const publication of publications) {
      publication.dataset.centered = publication === centeredPublication && !motion.matches ? 'true' : 'false';
    }

    const researchTop = research.getBoundingClientRect().top;
    const isGoingDown = window.scrollY >= (syncScrollEffects.lastScrollY ?? window.scrollY);
    syncScrollEffects.lastScrollY = window.scrollY;
    const activateAt = viewportHeight * .72;
    const deactivateAt = viewportHeight * .9;
    const currentlyActive = document.body.classList.contains('has-side-nav');
    if ((!currentlyActive && researchTop <= activateAt) ||
        (currentlyActive && researchTop <= deactivateAt)) {
      document.body.classList.add('has-side-nav');
      if (!currentlyActive) window.dispatchEvent(new Event('portfolio-side-navshow'));
    } else if (currentlyActive && !isGoingDown && researchTop > deactivateAt) {
      document.body.classList.remove('has-side-nav');
    }
  }

  function scheduleScrollEffects() {
    if (!effectFrame) effectFrame = requestAnimationFrame(syncScrollEffects);
  }

  window.addEventListener('hashchange', scheduleLocation);
  window.addEventListener('scroll', scheduleLocation, { passive: true });
  window.addEventListener('scroll', scheduleScrollEffects, { passive: true });
  window.addEventListener('resize', () => {
    scheduleLocation();
    scheduleScrollEffects();
  });
  markLocation(window.location.hash || '#home');
  scheduleLocation();
  scheduleScrollEffects();

  const themeSwitch = document.querySelector('.theme-switch');
  const themeButtons = themeSwitch.querySelectorAll('[data-theme-choice]');

  function markTheme() {
    for (const button of themeButtons) {
      button.setAttribute('aria-pressed', button.dataset.themeChoice === PortfolioTheme.current);
    }
  }

  for (const button of themeButtons) {
    button.addEventListener('click', () => PortfolioTheme.select(button.dataset.themeChoice));
  }
  window.addEventListener('portfolio-themechange', markTheme);
  markTheme();
  themeSwitch.hidden = false;

  if (!motion.matches && 'IntersectionObserver' in window) {
    about.setAttribute('data-entering', '');
    const entrance = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      about.removeAttribute('data-entering');
      entrance.disconnect();
    }, { rootMargin: '0px 0px -10% 0px' });
    entrance.observe(about);
  }

  const previews = document.querySelectorAll('[data-publication-preview]');
  const visiblePreviews = new Set();
  const youtubePlayers = new Map();
  let youtubeApi;

  function loadYoutubeApi() {
    if (window.YT?.Player) return Promise.resolve(window.YT);
    youtubeApi ??= new Promise((resolve, reject) => {
      window.onYouTubeIframeAPIReady = () => resolve(window.YT);
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.addEventListener('error', () => {
        youtubeApi = undefined;
        script.remove();
        reject(new Error('YouTube player API could not load'));
      }, { once: true });
      document.head.append(script);
    });
    return youtubeApi;
  }

  function syncYoutube(preview, shouldPlay) {
    const player = youtubePlayers.get(preview);
    if (player) {
      if (shouldPlay) player.playVideo();
      else player.pauseVideo();
      return;
    }
    if (!shouldPlay || youtubePlayers.has(preview)) return;
    youtubePlayers.set(preview, null);

    const id = preview.dataset.youtubeId;
    const iframe = preview.querySelector('iframe');
    const params = new URLSearchParams({
      enablejsapi: '1',
      origin: window.location.origin,
      playsinline: '1',
      mute: '1',
      loop: '1',
      playlist: id,
      controls: '0',
      rel: '0',
    });
    iframe.src = `https://www.youtube-nocookie.com/embed/${id}?${params}`;

    loadYoutubeApi().then(YT => {
      new YT.Player(iframe, {
        events: {
          onReady(event) {
            youtubePlayers.set(preview, event.target);
            event.target.mute();
            syncPreview(preview);
          },
          onStateChange(event) {
            preview.classList.toggle('is-playing', event.data === YT.PlayerState.PLAYING);
          },
          onAutoplayBlocked() {
            preview.classList.remove('is-playing');
          },
          onError() {
            preview.classList.remove('is-playing');
          },
        },
      });
    }).catch(() => youtubePlayers.delete(preview));
  }

  function syncPreview(preview) {
    const shouldPlay = visiblePreviews.has(preview) && !document.hidden && !motion.matches;
    if (preview.dataset.youtubeId) {
      syncYoutube(preview, shouldPlay);
      return;
    }

    const video = preview.querySelector('video');
    if (!shouldPlay) {
      video.pause();
      return;
    }
    if (!video.hasAttribute('src')) video.src = video.dataset.previewSrc;
    if (video.paused) video.play().catch(() => preview.classList.remove('is-playing'));
  }

  const previewObserver = new IntersectionObserver(entries => {
    for (const { target, isIntersecting, intersectionRatio } of entries) {
      if (isIntersecting && intersectionRatio >= .5) visiblePreviews.add(target);
      else visiblePreviews.delete(target);
      syncPreview(target);
    }
  }, { threshold: .5 });

  for (const preview of previews) {
    const video = preview.querySelector('video');
    if (video) {
      video.addEventListener('playing', () => preview.classList.add('is-playing'));
      video.addEventListener('pause', () => preview.classList.remove('is-playing'));
      video.addEventListener('error', () => preview.classList.remove('is-playing'));
    }
    previewObserver.observe(preview);
  }

  function syncPreviews() {
    for (const preview of visiblePreviews) syncPreview(preview);
  }

  motion.addEventListener('change', syncPreviews);
  document.addEventListener('visibilitychange', syncPreviews);

  const typewriters = Array.from(document.querySelectorAll('[data-typewriter]')).map(code => {
    const phrase = code.querySelector('.typewriter-source').textContent;
    const ink = document.createElement('span');
    ink.className = 'typewriter-ink';
    ink.setAttribute('aria-hidden', 'true');
    code.append(ink);
    return { code, phrase, ink, index: 0, timer: 0 };
  });

  function showText(typewriter, withCaret) {
    typewriter.ink.hidden = true;
    typewriter.code.classList.remove('is-typing');
    typewriter.code.classList.toggle('is-typed', withCaret);
  }

  function beginTyping(typewriter, delay = 0) {
    typewriter.index = 0;
    typewriter.ink.textContent = '';
    typewriter.ink.hidden = false;
    typewriter.code.classList.remove('is-typed');
    typewriter.code.classList.add('is-typing');
    typewriter.timer = window.setTimeout(() => typeCharacter(typewriter), delay);
  }

  function typeCharacter(typewriter) {
    const character = typewriter.phrase[typewriter.index++];
    typewriter.ink.textContent = typewriter.phrase.slice(0, typewriter.index);
    if (typewriter.index === typewriter.phrase.length) {
      showText(typewriter, true);
      typewriter.timer = window.setTimeout(() => beginTyping(typewriter), 3000);
      return;
    }
    const delay = character === ',' ? 285 : 67 + (typewriter.index % 3) * 13;
    typewriter.timer = window.setTimeout(() => typeCharacter(typewriter), delay);
  }

  function syncTyping() {
    for (const typewriter of typewriters) {
      window.clearTimeout(typewriter.timer);
      const isSideTypewriter = Boolean(typewriter.code.closest('.side-rail'));
      if (motion.matches || (isSideTypewriter && !document.body.classList.contains('has-side-nav'))) {
        showText(typewriter, false);
      } else {
        beginTyping(typewriter, 260);
      }
    }
  }

  window.addEventListener('portfolio-side-navshow', () => {
    const sideTypewriter = typewriters[1];
    if (!sideTypewriter || motion.matches) return;
    window.clearTimeout(sideTypewriter.timer);
    beginTyping(sideTypewriter);
  });

  motion.addEventListener('change', syncTyping);
  syncTyping();
})();
