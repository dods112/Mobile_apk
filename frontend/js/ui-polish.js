// Tan-aw: UI polish. Adds behavior only; reply and send logic are unchanged.
(function () {
  var form = document.getElementById("chat-form");
  var input = document.getElementById("message");
  var sendBtn = form && form.querySelector(".send");
  if (!form || !input) return;

  // Enter sends; Shift+Enter inserts a new line
  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event("submit", { cancelable: true }));
    }
  });

  // Disable send while a request is pending
  var lastQuestion = "";
  form.addEventListener("submit", function () {
    lastQuestion = input.value.trim() || lastQuestion;
    if (sendBtn) sendBtn.disabled = true;
  }, true);
  var watch = setInterval(function () {
    if (sendBtn && !window.busy && sendBtn.disabled) sendBtn.disabled = false;
  }, 300);

  // Copy and retry on bot replies
  document.getElementById("chat").addEventListener("click", function (e) {
    var copy = e.target.closest(".copy-btn");
    if (copy) {
      var bubble = copy.closest(".bubble") || copy.parentElement;
      navigator.clipboard && navigator.clipboard.writeText(bubble.innerText.replace(/Copy|Retry/g, "").trim());
      copy.textContent = "Copied";
      setTimeout(function () { copy.textContent = "Copy"; }, 1200);
      return;
    }
    var retry = e.target.closest(".retry-btn");
    if (retry && lastQuestion) {
      input.value = lastQuestion;
      form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event("submit", { cancelable: true }));
    }
  });

  // Add copy and retry buttons to each new bot reply
  new MutationObserver(function (muts) {
    muts.forEach(function (m) {
      if (m.target && m.target.querySelector && m.target.querySelector(".typing")) return;
      m.addedNodes.forEach(function (n) {
        if (!(n instanceof HTMLElement) || !n.classList.contains("bot")) return;
        var bubble = n.querySelector(".bubble");
        if (!bubble || bubble.querySelector(".copy-btn") || bubble.querySelector(".typing")) return;
        var bar = document.createElement("div");
        bar.style.cssText = "display:flex;gap:6px;margin-top:6px";
        bar.innerHTML = '<button type="button" class="copy-btn">Copy</button>';
        if (bubble.classList.contains("error") || /went wrong|serverError|Cannot reach/i.test(bubble.textContent)) {
          bar.innerHTML += '<button type="button" class="retry-btn">Retry</button>';
        }
        bubble.appendChild(bar);
      });
    });
  }).observe(document.getElementById("chat"), { childList: true });
})();