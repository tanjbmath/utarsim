// Installation only: no service worker, caches, save writes or gameplay changes.
const appName = document.querySelector('meta[name="application-name"]')?.content || document.title;
let pendingPrompt = null;
const standalone = window.matchMedia('(display-mode: standalone)');
function markInstalled() {
  document.documentElement.dataset.appInstalled = String(standalone.matches || navigator.standalone === true);
}
markInstalled();
standalone.addEventListener?.('change', markInstalled);
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  pendingPrompt = event;
});
window.addEventListener('appinstalled', () => {
  pendingPrompt = null;
  document.documentElement.dataset.appInstalled = 'true';
});
function showHelp() {
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/.test(navigator.userAgent);
  const text = ios
    ? 'Open this game in Safari, tap Share, then Add to Home Screen.'
    : android
      ? 'Open this game in Chrome, tap the browser’s three-dot menu, then Install app or Add to Home screen.'
      : 'Open the game in Chrome or Edge and use the install icon in the address bar, or the browser menu’s Install app option. On Safari for Mac, use File → Add to Dock.';
  const existing = document.querySelector('#dialog');
  // UTARsim uses a single existing modal to pause the simulation.
  const reuse = existing instanceof HTMLDialogElement && existing.dataset.installHost === 'true';
  const modal = reuse ? existing : document.createElement('dialog');
  if (modal.open) return;
  modal.classList.add('install-help');
  modal.setAttribute('aria-labelledby','install-help-title');
  modal.innerHTML = '<h2 id="install-help-title"></h2><p class="install-steps"></p><p>Installation adds a shortcut and opens the game without the usual browser bars. Internet access is still required. On some devices installed apps may have separate local saves.</p><form method="dialog"><button class="primary" type="submit" value="cancel">Got it</button></form>';
  modal.querySelector('h2').textContent = 'Install ' + appName;
  modal.querySelector('.install-steps').textContent = text;
  modal.returnValue = 'cancel';
  if (!reuse) document.body.append(modal);
  modal.addEventListener('close', () => {
    if (reuse) {
      modal.classList.remove('install-help');
      modal.removeAttribute('aria-labelledby');
    } else modal.remove();
  }, {once:true});
  modal.showModal();
}
let presenting = false;
document.addEventListener('click', async event => {
  if (!(event.target instanceof Element)) return;
  const button = event.target.closest('[data-install-app]');
  if (!button || presenting) return;
  event.preventDefault();
  if (!pendingPrompt) { showHelp(); return; }
  const prompt = pendingPrompt;
  pendingPrompt = null;
  presenting = true;
  try {
    await prompt.prompt();
    const choice = await prompt.userChoice;
    if (choice?.outcome === 'accepted') document.documentElement.dataset.appInstalled = 'true';
  } catch { showHelp(); }
  finally { presenting = false; }
});
