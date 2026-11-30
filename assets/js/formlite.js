/* ============================================================
   Formlite form handler for BroomfieldRepublicans.org
   ------------------------------------------------------------
   Self-hosted form backend running on the homelab at
   https://forms.bcrserver.org  (Formlite -> n8n -> Discord/email).

   HOW TO TURN A FORM ON:
   Each form on the site carries a data-formlite="KEY" attribute.
   When the homelab creates that form, paste its ID below next to
   the matching KEY. That one line flips the page from FormSubmit
   over to Formlite. Leave a KEY blank ("") and that form keeps
   posting to its existing action (FormSubmit) untouched.

   Nothing else needs to change on the page.
   ============================================================ */
(function () {
  "use strict";

  var BASE = "https://forms.bcrserver.org";

  // Cloudflare Turnstile (bot check). Public site key, safe to ship.
  // The matching secret lives only in n8n, which rejects posts without a valid token.
  var TURNSTILE_SITEKEY = "0x4AAAAAAFgwk4pbzhF6RBnE";
  var turnstileQueue = [];
  var turnstileLoading = false;

  function whenTurnstile(cb) {
    if (window.turnstile && window.turnstile.render) { cb(); return; }
    turnstileQueue.push(cb);
    if (turnstileLoading) return;
    turnstileLoading = true;
    window.bcrTurnstileReady = function () {
      var q = turnstileQueue; turnstileQueue = [];
      for (var i = 0; i < q.length; i++) q[i]();
    };
    var s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=bcrTurnstileReady";
    s.async = true;
    s.defer = true;
    document.head.appendChild(s);
  }

  function addTurnstile(form) {
    var box = document.createElement("div");
    box.className = "formlite-turnstile";
    box.style.cssText = "margin:12px 0;";
    var btn = form.querySelector('[type="submit"], button:not([type])');
    if (btn && btn.parentNode) {
      btn.parentNode.insertBefore(box, btn);
    } else {
      form.appendChild(box);
    }
    whenTurnstile(function () {
      form._tsWidget = window.turnstile.render(box, {
        sitekey: TURNSTILE_SITEKEY,
        action: form.getAttribute("data-formlite") || "form"
      });
    });
  }

  function resetTurnstile(form) {
    if (window.turnstile && form._tsWidget != null) {
      try { window.turnstile.reset(form._tsWidget); } catch (e) {}
    }
  }

  // page KEY  ->  Formlite form ID (paste each ID as its form is created)
  var FORMS = {
    "contact": "d4abd999-946b-42be-bbba-dbc75b09185e",
    "get-involved": "6959931a-f95f-45ac-92e3-2b48b043bc48",
    "precinct-captains": "67f6f83b-7402-45ac-8e11-864ea9711875",
    "run-for-office": "f2581102-6c8f-445a-b6dc-246614930700",
    "school-board": "fdef96f7-e35a-49cb-b3f2-1586a3e50f26",
    "young-republicans": "",
    "range-night": "66c47b22-4725-4b0a-9d42-3ddef687643b",
    "event-idea": "26fab2e9-eb7d-40a2-ad00-d33c130d976e",
    "ballot-questions": "7baf6c91-e3fe-4da2-bf9b-a9f055a1df8b",
    "christmas-party": "ff67b5fd-ea78-4b45-802e-63570fbee434"
  };

  function endpointFor(id) {
    return BASE + "/s/" + id;
  }

  function addHoneypot(form) {
    if (form.querySelector('input[name="_gotcha"]')) return;
    var hp = document.createElement("input");
    hp.type = "text";
    hp.name = "_gotcha";
    hp.tabIndex = -1;
    hp.autocomplete = "off";
    hp.setAttribute("aria-hidden", "true");
    hp.style.cssText =
      "position:absolute;left:-9999px;top:-9999px;width:1px;height:1px;opacity:0;";
    form.appendChild(hp);
  }

  function showSuccess(form) {
    var msg = document.createElement("div");
    msg.setAttribute("role", "status");
    msg.style.cssText =
      "padding:18px 20px;border-radius:8px;background:#eef6ee;" +
      "border:1px solid #bcdcbc;color:#1e4620;font-weight:700;" +
      "font-size:1rem;line-height:1.4;";
    msg.textContent =
      "Thank you. Your message has been received and we will be in touch soon.";
    form.parentNode.replaceChild(msg, form);
    if (msg.scrollIntoView) {
      msg.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  function showError(form, btn, originalLabel, text) {
    resetTurnstile(form);
    if (btn) {
      btn.disabled = false;
      if (originalLabel != null) btn.innerHTML = originalLabel;
    }
    var old = form.querySelector(".formlite-error");
    if (old) old.parentNode.removeChild(old);
    var err = document.createElement("p");
    err.className = "formlite-error";
    err.setAttribute("role", "alert");
    err.style.cssText =
      "margin:12px 0 0;color:#a11020;font-weight:600;font-size:.9rem;";
    err.textContent = text ||
      "Sorry, something went wrong sending your message. Please try again, " +
      "or email chairman@broomfieldrepublicans.org.";
    form.appendChild(err);
  }

  function enhance(form) {
    var key = form.getAttribute("data-formlite");
    var id = FORMS.hasOwnProperty(key) ? FORMS[key] : "";
    if (!id) return; // not live yet: leave the existing action in place

    var url = endpointFor(id);
    // Rewrite the native action too, so a JS-off browser still reaches Formlite.
    form.setAttribute("action", url);
    form.setAttribute("method", "POST");
    addHoneypot(form);
    addTurnstile(form);

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var tok = form.querySelector('input[name="cf-turnstile-response"]');
      if (!tok || !tok.value) {
        showError(form, null, null,
          "Please finish the quick security check above the button, then press send again.");
        return;
      }
      var btn = form.querySelector('[type="submit"], button:not([type])');
      var originalLabel = btn ? btn.innerHTML : null;
      if (btn) {
        btn.disabled = true;
        btn.innerHTML = "Sending…";
      }

      fetch(url, {
        method: "POST",
        headers: { Accept: "application/json" },
        body: new FormData(form)
      })
        .then(function (r) {
          return r
            .json()
            .catch(function () {
              return { ok: r.ok };
            });
        })
        .then(function (res) {
          if (res && res.ok) {
            showSuccess(form);
          } else {
            showError(form, btn, originalLabel);
          }
        })
        .catch(function () {
          showError(form, btn, originalLabel);
        });
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    var forms = document.querySelectorAll("form[data-formlite]");
    for (var i = 0; i < forms.length; i++) enhance(forms[i]);
  });
})();
