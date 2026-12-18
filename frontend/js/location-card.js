// Tan-aw: location card. Shows a center location with Call and Directions buttons.
(function () {
  var chatEl = document.getElementById("chat");
  if (!chatEl) return;
  function esc(s) { var d = document.createElement("div"); d.textContent = s == null ? "" : String(s); return d.innerHTML; }
  function cardFor(text) {
    var lines = String(text || "").split("\n").map(function (l) { return l.trim(); }).filter(Boolean);
    var dir = lines.find(function (l) { return /^(Directions|Directions:)/i.test(l) || /google\.com\/maps/.test(l); });
    var tel = lines.find(function (l) { return /^(Call|Tawag):/i.test(l); });
    if (!dir || !tel) return null;
    var url = (dir.match(/https?:\/\/\S+/) || [""])[0];
    var phone = tel.replace(/^(Call|Tawag):\s*/i, "");
    var digits = phone.split("/")[0].replace(/[^\d+]/g, "");
    var others = lines.filter(function (l) { return l !== dir && l !== tel; });
    var name = others[0] || "Health center";
    var addr = others.slice(1).join(", ");
    return '<div class="loc-card"><div class="loc-name">' + esc(name) + '</div>' +
      (addr ? '<div class="loc-addr">' + esc(addr) + "</div>" : "") +
      '<div class="loc-actions">' +
      (url ? '<a class="loc-btn solid" target="_blank" rel="noopener" href="' + esc(url) + '">Directions</a>' : "") +
      (digits ? '<a class="loc-btn" href="tel:' + esc(digits) + '">Call</a>' : "") +
      "</div></div>";
  }
  new MutationObserver(function (muts) {
    muts.forEach(function (m) {
      m.addedNodes.forEach(function (n) {
        if (!(n instanceof HTMLElement) || !n.classList.contains("bot")) return;
        var bubble = n.querySelector(".bubble");
        if (!bubble || bubble.querySelector(".loc-card") || bubble.querySelector(".typing")) return;
        var html = cardFor(bubble.innerText);
        if (html) bubble.innerHTML = html;
      });
    });
  }).observe(chatEl, { childList: true });
})();