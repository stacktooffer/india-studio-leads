// UPI checkout: Order ID -> upi://pay link + QR -> UTR confirmation form.
(function () {
  var TIERS = {
    bengaluru: { label: "the Bengaluru pack", short: "Bengaluru pack", price: 499, qr: "assets/qr-bengaluru-499.png" },
    four_city: { label: "the 4-city pack", short: "4-city pack", price: 999, qr: "assets/qr-four-city-999.png" }
  };
  var cfg = { upi_id: "", display_name: "", live: false, support_email: "", form_endpoint: "" };
  var tier = "four_city";
  var ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

  function newOrderId() {
    var s = "", buf = new Uint8Array(6), limit = 256 - (256 % ALPHABET.length);
    while (s.length < 6) {
      crypto.getRandomValues(buf);
      for (var i = 0; i < buf.length && s.length < 6; i++) if (buf[i] < limit) s += ALPHABET[buf[i] % ALPHABET.length];
    }
    return "DS-" + s;
  }
  var orderId = sessionStorage.getItem("ds_order_id") || newOrderId();
  sessionStorage.setItem("ds_order_id", orderId);

  function copyWithFeedback(btn, text) {
    if (!navigator.clipboard) return;
    navigator.clipboard.writeText(text).then(function () {
      var original = btn.textContent;
      btn.textContent = "Copied"; btn.classList.add("confirmed");
      setTimeout(function () { btn.textContent = original; btn.classList.remove("confirmed"); }, 2000);
    }).catch(function () {});
  }
  function upiLink() {
    var t = TIERS[tier];
    // Keep the @ in the UPI ID unencoded (the form UPI apps expect); encode the rest.
    return "upi://pay?pa=" + cfg.upi_id + "&pn=" + encodeURIComponent(cfg.display_name) +
      "&am=" + t.price.toFixed(2) + "&cu=INR&tn=" + encodeURIComponent(orderId);
  }
  function renderQR() {
    var box = document.getElementById("qr-box"), img = document.getElementById("qr-fallback");
    try {
      var qr = qrcode(0, "M"); qr.addData(upiLink()); qr.make();
      box.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 8, scalable: true });
      img.classList.add("hidden");
    } catch (e) {
      box.innerHTML = ""; img.src = TIERS[tier].qr; img.classList.remove("hidden");
    }
    if (!cfg.live) {
      var note = document.createElement("p"); note.className = "qr-preview-note";
      note.textContent = "Preview QR — payments open soon, please do not pay yet."; box.appendChild(note);
    }
  }
  function render() {
    var t = TIERS[tier];
    document.getElementById("order-id").textContent = orderId;
    document.getElementById("amount-label").textContent = "₹" + t.price;
    document.getElementById("tier-label").textContent = t.label;
    document.getElementById("upi-id").textContent = cfg.live ? cfg.upi_id : "shown here once payments open";
    document.getElementById("f-order").value = orderId;
    document.getElementById("f-tier").value = tier;
    document.getElementById("support-email").textContent = cfg.support_email || "—";
    var pay = document.getElementById("pay-btn");
    pay.href = upiLink();
    if (!cfg.live) { pay.classList.add("disabled"); pay.textContent = "Payments open soon"; pay.removeAttribute("href"); }
    else { pay.classList.remove("disabled"); pay.textContent = "Pay ₹" + t.price + " with a UPI app"; }
    renderQR();
  }
  document.querySelectorAll(".tier-pick").forEach(function (b) {
    b.addEventListener("click", function () {
      tier = b.getAttribute("data-tier"); render();
      document.getElementById("checkout").scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    });
  });
  document.getElementById("f-tier").addEventListener("change", function (e) { tier = e.target.value; render(); });
  document.getElementById("new-order").addEventListener("click", function () {
    orderId = newOrderId(); sessionStorage.setItem("ds_order_id", orderId); render();
  });
  document.getElementById("copy-upi").addEventListener("click", function () {
    if (cfg.live) copyWithFeedback(this, cfg.upi_id);
  });
  document.querySelectorAll(".filter-btn").forEach(function (b) {
    b.addEventListener("click", function () {
      document.querySelectorAll(".filter-btn").forEach(function (x) { x.classList.remove("active"); });
      b.classList.add("active");
      var f = b.getAttribute("data-filter");
      document.querySelectorAll(".preview-table tbody tr").forEach(function (tr) {
        tr.style.display = (f === "all" || tr.getAttribute("data-city") === f) ? "" : "none";
      });
    });
  });

  document.getElementById("verify-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var email = document.getElementById("f-email").value.trim();
    var utr = document.getElementById("f-utr").value.trim();
    var err = document.getElementById("form-error");
    function fail(msg) { err.textContent = msg; err.classList.remove("hidden"); err.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" }); }
    err.classList.add("hidden");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Please enter a valid delivery email.");
    if (!/^\d{12}$/.test(utr)) return fail("The UTR is the 12-digit reference in your UPI payment receipt. Please check it and try again.");
    if (!cfg.live) return fail("Payments are not open yet, so there is no UTR to confirm. Download the free sample above, and check back once payments open.");
    var payload = { order_id: orderId, tier: tier, amount_inr: TIERS[tier].price, email: email, utr: utr, submitted_at: new Date().toISOString() };
    if (cfg.google_form && cfg.google_form.url) {
      var gf = cfg.google_form;
      var params = new URLSearchParams();
      params.set(gf.entries.order_id, orderId);
      params.set(gf.entries.pack, gf.pack_values[tier]);
      params.set(gf.entries.email, email);
      params.set(gf.entries.utr, utr);
      window.open(gf.url + "?usp=pp_url&" + params.toString(), "_blank");
      document.getElementById("form-done").classList.remove("hidden");
      document.getElementById("form-done-text").textContent = "Our confirmation form opened in a new tab with your Order ID, pack, email and UTR filled in. Press Submit there to finish — that is what starts your delivery. We will match your UTR against the bank credit and email your dataset ZIP, usually within 15–30 minutes.";
      var body2 = "Order ID: " + orderId + "\nPack: " + TIERS[tier].short + " (₹" + TIERS[tier].price + ")\nDelivery email: " + email + "\nUPI UTR: " + utr;
      document.getElementById("mailto-btn").href = "mailto:" + cfg.support_email + "?subject=" + encodeURIComponent("Payment confirmation " + orderId) + "&body=" + encodeURIComponent(body2);
      document.getElementById("copy-details").onclick = function () { copyWithFeedback(this, body2); };
      return;
    }
    var done = function (text) {
      document.getElementById("form-done").classList.remove("hidden");
      document.getElementById("form-done-text").textContent = text;
      var body = "Order ID: " + orderId + "\nPack: " + TIERS[tier].short + " (₹" + TIERS[tier].price + ")\nDelivery email: " + email + "\nUPI UTR: " + utr;
      document.getElementById("mailto-btn").href = "mailto:" + cfg.support_email + "?subject=" + encodeURIComponent("Payment confirmation " + orderId) + "&body=" + encodeURIComponent(body);
      document.getElementById("copy-details").onclick = function () { copyWithFeedback(this, body); };
    };
    if (cfg.form_endpoint) {
      fetch(cfg.form_endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
        .then(function (r) { if (!r.ok) throw new Error("bad"); done("Received. We will match your UTR against the bank credit and email your download link, usually within 15–30 minutes."); })
        .catch(function () { done("The form could not reach our server. Please tap “Email it to us” below — it sends the same details and we will match your UTR from there."); });
    } else {
      done("Tap “Email it to us” to send these details. We will match your UTR against the bank credit and email your download link, usually within 15–30 minutes.");
    }
  });

  fetch("config.json").then(function (r) { return r.json(); }).then(function (c) { cfg = c; render(); }).catch(render);
})();
