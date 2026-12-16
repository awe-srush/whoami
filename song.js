/* Home page song. Browsers won't play sound until the visitor interacts with the page,
   so the first click, tap or key press anywhere on it starts "like i do" in the
   "currently on repeat" player, from 0:00 (the embed's end=30 stops it at 0:30). */
(() => {
  'use strict';

  const frame = document.querySelector('.on-repeat iframe');
  if (!frame) return;

  let player = null, ready = false, wanted = false, started = false;

  function start() {
    if (started) return;
    started = true;
    player.seekTo(0, true);
    player.unMute();
    player.playVideo();
  }

  window.onYouTubeIframeAPIReady = () => {
    player = new YT.Player(frame, {
      events: { onReady: () => { ready = true; if (wanted) start(); } },
    });
  };
  const api = document.createElement('script');
  api.src = 'https://www.youtube.com/iframe_api';
  document.head.appendChild(api);

  const EVENTS = ['pointerdown', 'keydown'];
  function first() {
    EVENTS.forEach((t) => removeEventListener(t, first, true));
    wanted = true;
    if (ready) start();
  }
  EVENTS.forEach((t) => addEventListener(t, first, true));
})();
