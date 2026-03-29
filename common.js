const supabase = window.supabase.createClient(
  window.SUPABASE_CONFIG.url,
  window.SUPABASE_CONFIG.publishableKey
);

function blockZoomGestures() {
  let lastTouchEnd = 0;
  document.addEventListener("touchend", function (event) {
    const now = Date.now();
    if (now - lastTouchEnd <= 300) event.preventDefault();
    lastTouchEnd = now;
  }, { passive: false });

  document.addEventListener("gesturestart", function (e) { e.preventDefault(); });
  document.addEventListener("gesturechange", function (e) { e.preventDefault(); });
  document.addEventListener("gestureend", function (e) { e.preventDefault(); });
}

function setLocalUserProfile(profile) {
  localStorage.setItem("diamond_ledger_profile", JSON.stringify(profile));
}

function getLocalUserProfile() {
  const raw = localStorage.getItem("diamond_ledger_profile");
  return raw ? JSON.parse(raw) : null;
}

function getMyUserId() {
  return localStorage.getItem("diamond_ledger_user_id");
}

function setMyUserId(id) {
  localStorage.setItem("diamond_ledger_user_id", id);
}

function openDialog(chatId, partnerId, partnerName, partnerAvatar = "") {
  const url = new URL("./dialog.html", window.location.href);
  url.searchParams.set("chat", chatId);
  url.searchParams.set("user", partnerId);
  url.searchParams.set("name", partnerName);
  if (partnerAvatar) url.searchParams.set("avatar", partnerAvatar);
  window.location.href = url.toString();
}

function requireAuth() {
  const id = getMyUserId();
  if (!id) window.location.href = "./index.html";
  return id;
}

blockZoomGestures();
