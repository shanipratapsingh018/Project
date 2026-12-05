/* Refuse to show the owner workspace inside another website's frame (clickjacking guard).
   GitHub Pages can't send X-Frame-Options, so this check runs before anything else loads. */
(function () {
  if (window.top === window.self) return;
  document.documentElement.style.display = "none";
  try { window.top.location.replace(window.self.location.href); } catch (e) { /* cross-origin parent: page stays hidden */ }
})();
