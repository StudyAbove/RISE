// Small helpers for the download page: the copy button, and a heads-up for
// students who opened the page on a phone or in a browser without extensions.

const isEdge = /Edg\//.test(navigator.userAgent);
const extensionsUrl = isEdge ? 'edge://extensions' : 'chrome://extensions';

document.getElementById('extensions-url').textContent = extensionsUrl;
document.getElementById('mock-url').textContent = extensionsUrl;

const copyButton = document.getElementById('copy-url');
copyButton.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(extensionsUrl);
    copyButton.textContent = 'Copied!';
  } catch {
    copyButton.textContent = 'Select & copy';
  }
  setTimeout(() => { copyButton.textContent = 'Copy'; }, 2000);
});

const userAgent = navigator.userAgent;
const isPhone = /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent);
const isChromium = Boolean(window.chrome) || /Chrome\/|Edg\//.test(userAgent);
const warning = document.getElementById('device-warning');

if (isPhone) {
  warning.textContent = 'You\'re on a phone. Open this page in Chrome on a computer to add the extension.';
  warning.hidden = false;
} else if (!isChromium) {
  warning.textContent = 'This extension works in Chrome, Edge, Brave and Arc. Open this page in one of those browsers.';
  warning.hidden = false;
}
