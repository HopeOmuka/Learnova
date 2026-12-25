/* Applies the saved appearance before the app renders, so there is no flash.
   Kept as a file (not inline) because the Content-Security-Policy only allows
   scripts from this origin. */
(function () {
  try {
    var stored = JSON.parse(localStorage.getItem('learnova.settings.v1') || '{}');
    var choice = stored.theme || 'system';
    var dark = choice === 'dark' ||
      (choice === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    document.documentElement.dataset.motion = stored.motion || 'full';
    document.documentElement.dataset.background = stored.background === false ? 'off' : 'on';
    document.documentElement.dataset.technical = stored.technical ? 'on' : 'off';
  } catch (error) {
    document.documentElement.dataset.theme = 'light';
  }
})();
