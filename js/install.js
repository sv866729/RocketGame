// Tells people how to install the app on the device they are using.
import { load, save } from './store.js';

const box = document.getElementById('install'), words = document.getElementById('install-text');
const go = document.getElementById('install-go'), close = document.getElementById('install-close');

const agent = navigator.userAgent;
const installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const apple = /iPhone|iPad|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1); // iPads say they are Macs
const insideApp = /FBAN|FBAV|Instagram|Line\/|TikTok|Snapchat/i.test(agent);
const macSafari = /Macintosh/.test(agent) && /Version\/(1[7-9]|[2-9]\d).*Safari/.test(agent);

let prompt = null; // Chrome and Edge hand this over when the app can be installed
addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  prompt = event;
  showInstallHelp();
});
addEventListener('appinstalled', () => { box.hidden = true; });

function advice() {
  if (insideApp) return `Open this page in ${apple ? 'Safari' : 'your browser'} to install it.`;
  if (prompt) return 'Install this app to open it full screen and offline.';
  if (apple) return 'To install: tap Share (it may be in the ⋯ menu), then Add to Home Screen.';
  if (/Android/.test(agent)) return 'To install: open the browser menu, then Add to Home screen.';
  if (macSafari) return 'To install: choose File, then Add to Dock.';
  return '';
}

export function showInstallHelp() {
  words.textContent = advice();
  go.hidden = !prompt;
  box.hidden = installed || !words.textContent || load('install-closed', false);
}

go.addEventListener('click', async () => {
  prompt.prompt();
  await prompt.userChoice;
  prompt = null; // it only works once
  box.hidden = true;
});
close.addEventListener('click', () => {
  box.hidden = true;
  save('install-closed', true);
});
