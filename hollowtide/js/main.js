import { boot } from './ui.js';

boot().catch(err => {
  console.error(err);
  const s = document.querySelector('#splash') || document.body;
  s.classList.remove('gone');
  s.innerHTML = `<h1 style="font-size:28px">Failed to start</h1>
    <p class="tag-line">${String(err && err.message || err)}</p>
    <p class="tag-line">Serve this folder over HTTP (e.g. <code>python3 -m http.server</code>) — ES modules don't load from file://.</p>`;
});
