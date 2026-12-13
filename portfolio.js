(() => {
  const links = Array.from(document.querySelectorAll('.site-nav a'));
  const sections = links.map(link => document.querySelector(link.hash));
  const header = document.querySelector('.site-header');
  let activeHash;
  let navFrame = 0;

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

  window.addEventListener('hashchange', scheduleLocation);
  window.addEventListener('scroll', scheduleLocation, { passive: true });
  window.addEventListener('resize', scheduleLocation);
  markLocation(window.location.hash || '#home');
  scheduleLocation();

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

  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const about = document.querySelector('.about-inner');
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

  const code = document.querySelector('[data-typewriter]');
  const phrase = code.querySelector('.typewriter-source').textContent;
  const ink = document.createElement('span');
  ink.className = 'typewriter-ink';
  ink.setAttribute('aria-hidden', 'true');
  code.append(ink);

  let index = 0;
  let timer;

  function beginTyping(delay = 0) {
    index = 0;
    ink.textContent = '';
    ink.hidden = false;
    code.classList.remove('is-typed');
    code.classList.add('is-typing');
    timer = window.setTimeout(typeCharacter, delay);
  }

  function showText(withCaret) {
    ink.hidden = true;
    code.classList.remove('is-typing');
    code.classList.toggle('is-typed', withCaret);
  }

  function typeCharacter() {
    const character = phrase[index++];
    ink.textContent = phrase.slice(0, index);
    if (index === phrase.length) {
      showText(true);
      timer = window.setTimeout(beginTyping, 3000);
      return;
    }
    const delay = character === ',' ? 285 : 67 + (index % 3) * 13;
    timer = window.setTimeout(typeCharacter, delay);
  }

  function syncTyping() {
    window.clearTimeout(timer);
    if (motion.matches) {
      showText(false);
    } else {
      beginTyping(260);
    }
  }

  motion.addEventListener('change', syncTyping);
  syncTyping();
})();
