// Tan-aw: UI polish. Enter to send, send disabled while pending, Retry on errors. No copy button.
(function () {
  var form = document.getElementById("chat-form");
  var input = document.getElementById("message");
  var chat = document.getElementById("chat");
  var sendBtn = form && form.querySelector(".send");
  if (!form || !input || !chat) return;

  function submit() {
    form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event("submit", { cancelable: true }));
  }

  input.addEventListener("keydown", function (e) {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      submit();
    }
  });

  var lastQuestion = "";
  form.addEventListener("submit", function () {
    lastQuestion = input.value.trim() || lastQuestion;
    if (sendBtn) sendBtn.disabled = true;
  }, true);
  setInterval(function () {
    if (sendBtn && !window.busy && sendBtn.disabled) sendBtn.disabled = false;
  }, 300);

  // Retry only on error replies. Adds no buttons to normal answers.
  function addRetry(bubble) {
    if (bubble.querySelector(".retry-btn")) return;
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "retry-btn";
    btn.textContent = "Retry";
    bubble.appendChild(btn);
  }
  chat.addEventListener("click", function (e) {
    var retry = e.target.closest(".retry-btn");
    if (retry && lastQuestion) {
      input.value = lastQuestion;
      submit();
    }
  });
  new MutationObserver(function (muts) {
    muts.forEach(function (m) {
      m.addedNodes.forEach(function (n) {
        if (!(n instanceof HTMLElement) || !n.classList.contains("bot")) return;
        if (n.classList.contains("welcome-row")) return;
        var bubble = n.querySelector(".bubble");
        if (!bubble || bubble.querySelector(".typing")) return;
        if (/serverError|Cannot reach|went wrong|took too long/i.test(bubble.textContent)) addRetry(bubble);
      });
    });
  }).observe(chat, { childList: true });
})();