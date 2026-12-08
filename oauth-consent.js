(function () {
  "use strict";

  var SUPABASE_URL = "https://vzqofmpigybhabnvtyhp.supabase.co";
  var SUPABASE_PUBLISHABLE_KEY = "sb_publishable_8ffugAlL1pSnkQujrz9LJQ_OZVzCEyX";
  var supabaseClient = null;
  var authorizationId = new URLSearchParams(window.location.search).get("authorization_id");
  var currentDetails = null;
  var busy = false;

  function byId(id) { return document.getElementById(id); }
  function show(id) { byId(id).classList.remove("hidden"); }
  function hide(id) { byId(id).classList.add("hidden"); }
  function setText(id, value) { byId(id).textContent = value == null ? "" : String(value); }

  function showError(message, canRetry) {
    hide("loading");
    hide("success-panel");
    hide("consent-panel");
    setText("error-message", message || "Ralat tidak diketahui.");
    if (canRetry === false) hide("retry-button");
    else show("retry-button");
    show("error-panel");
  }

  function setBusy(value, label) {
    busy = value;
    ["login-button", "approve-button", "deny-button", "retry-button"].forEach(function (id) {
      var button = byId(id);
      if (button) button.disabled = value;
    });
    if (label) setText("intro", label);
  }

  function renderScopes(scope) {
    var list = byId("scope-list");
    list.replaceChildren();
    var scopes = typeof scope === "string" ? scope.trim().split(/\s+/).filter(Boolean) : [];
    if (!scopes.length) {
      show("scope-empty");
      return;
    }
    hide("scope-empty");
    scopes.forEach(function (scopeName) {
      var item = document.createElement("li");
      item.textContent = scopeName;
      if (scopeName.length > 30) item.classList.add("scope-long");
      list.appendChild(item);
    });
  }

  async function loadAuthorizationDetails() {
    hide("loading");
    hide("error-panel");
    hide("success-panel");
    setBusy(true, "Menyemak permintaan akses…");

    try {
      var userResult = await supabaseClient.auth.getUser();
      if (userResult.error || !userResult.data || !userResult.data.user) {
        hide("consent-panel");
        show("login-panel");
        setText("intro", "Log masuk diperlukan untuk menyemak dan meluluskan permintaan ini.");
        setBusy(false);
        return;
      }

      hide("login-panel");
      var result = await supabaseClient.auth.oauth.getAuthorizationDetails(authorizationId);
      if (result.error) throw result.error;

      var details = result.data;
      if (details && details.redirect_url && !details.authorization_id) {
        window.location.replace(details.redirect_url);
        return;
      }
      if (!details || !details.authorization_id) {
        throw new Error("Supabase tidak memulangkan butiran permintaan OAuth yang sah.");
      }

      currentDetails = details;
      setText("client-name", details.client && details.client.name ? details.client.name : "Aplikasi tidak dinamakan");
      setText("redirect-uri", details.redirect_uri || "Tidak dinyatakan");
      renderScopes(details.scope);
      setText("signed-in-as", "Log masuk sebagai " + (userResult.data.user.email || "pengguna Story Projek"));
      hide("login-panel");
      hide("error-panel");
      show("consent-panel");
      setText("intro", "Semak maklumat aplikasi dan skop yang diminta sebelum memilih tindakan.");
      setBusy(false);
    } catch (error) {
      setBusy(false);
      showError(error && error.message ? error.message : "Gagal mendapatkan butiran permintaan OAuth.");
    }
  }

  async function decide(action) {
    if (busy || !authorizationId || !currentDetails) return;
    setBusy(true, action === "approve" ? "Memproses kebenaran…" : "Memproses penolakan…");
    hide("error-panel");
    try {
      var result = action === "approve"
        ? await supabaseClient.auth.oauth.approveAuthorization(authorizationId, { skipBrowserRedirect: true })
        : await supabaseClient.auth.oauth.denyAuthorization(authorizationId, { skipBrowserRedirect: true });
      if (result.error) throw result.error;
      var redirectUrl = result.data && result.data.redirect_url;
      if (!redirectUrl) throw new Error("Supabase tidak memulangkan URL pengalihan yang sah.");
      window.location.replace(redirectUrl);
    } catch (error) {
      setBusy(false);
      showError(error && error.message ? error.message : "Keputusan OAuth tidak dapat diproses.");
    }
  }

  async function handleLogin(event) {
    event.preventDefault();
    if (busy) return;
    var email = byId("email").value.trim();
    var password = byId("password").value;
    if (!email || !password) return;

    setBusy(true, "Sedang log masuk…");
    hide("error-panel");
    try {
      var result = await supabaseClient.auth.signInWithPassword({ email: email, password: password });
      if (result.error) throw result.error;
      byId("password").value = "";
      await loadAuthorizationDetails();
    } catch (error) {
      setBusy(false);
      showError(error && error.message ? error.message : "Log masuk gagal.");
    }
  }

  async function boot() {
    byId("retry-button").addEventListener("click", function () {
      if (busy) return;
      if (!authorizationId || !supabaseClient) {
        window.location.reload();
        return;
      }
      loadAuthorizationDetails();
    });

    if (!authorizationId) {
      showError("Parameter authorization_id tiada. Buka halaman ini melalui proses sambungan OAuth yang sah.", false);
      return;
    }
    if (!window.supabase || !window.supabase.createClient) {
      showError("Pustaka Supabase gagal dimuatkan. Semak sambungan internet dan cuba lagi.");
      return;
    }

    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
    byId("login-form").addEventListener("submit", handleLogin);
    byId("approve-button").addEventListener("click", function () { decide("approve"); });
    byId("deny-button").addEventListener("click", function () { decide("deny"); });
    await loadAuthorizationDetails();
  }

  document.addEventListener("DOMContentLoaded", boot);
})();