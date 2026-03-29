const myUserId = requireAuth();
const params = new URLSearchParams(window.location.search);
const chatId = params.get("chat");
const partnerId = params.get("user");
const partnerName = params.get("name") || "Пользователь";
const partnerAvatar = params.get("avatar") || "";

const messagesArea = document.getElementById("messagesArea");
const dialogUserName = document.getElementById("dialogUserName");
const topAvatar = document.getElementById("topAvatar");
const messageInput = document.getElementById("messageInput");
const composerForm = document.getElementById("composerForm");
const photoInput = document.getElementById("photoInput");
const voiceBtn = document.getElementById("voiceBtn");
const sendBtn = document.getElementById("sendBtn");
const toast = document.getElementById("toast");

dialogUserName.textContent = partnerName;
topAvatar.innerHTML = partnerAvatar
  ? `<img src="${partnerAvatar}" alt="${partnerName}">`
  : partnerName.slice(0, 1).toUpperCase();

function showToast(text) {
  toast.textContent = text;
  toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("show"), 1800);
}

function formatTime(value) {
  const date = new Date(value);
  return date.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
}

function renderMessage(message) {
  const row = document.createElement("div");
  const mine = message.sender_id === myUserId;
  row.className = "message-row " + (mine ? "mine" : "other");

  const bubble = document.createElement("div");
  bubble.className = "message-bubble";

  let html = "";
  if (message.content) {
    html += `<div>${message.content}</div>`;
  }
  if (message.photo_url) {
    html += `<img class="message-photo" src="${message.photo_url}" alt="photo">`;
  }
  if (message.audio_note) {
    html += `<div>🎙️ Голосовое сообщение</div>`;
  }
  html += `<div class="message-time">${formatTime(message.created_at)}</div>`;

  bubble.innerHTML = html;
  row.appendChild(bubble);
  messagesArea.appendChild(row);
}

async function loadMessages() {
  messagesArea.innerHTML = "";

  const { data, error } = await supabase
    .from("messages")
    .select("*")
    .eq("chat_id", chatId)
    .order("created_at", { ascending: true });

  if (error) {
    messagesArea.innerHTML = `<div class="message-row other"><div class="message-bubble">Ошибка загрузки сообщений</div></div>`;
    return;
  }

  if (!data.length) {
    messagesArea.innerHTML = `<div class="message-row other"><div class="message-bubble">Начни общение первым</div></div>`;
    return;
  }

  data.forEach(renderMessage);
  messagesArea.scrollTop = messagesArea.scrollHeight;
}

async function uploadSelectedPhoto(file) {
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
  const filePath = `${chatId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from("chat-media")
    .upload(filePath, file, { upsert: false });

  if (uploadError) throw uploadError;

  const { data } = supabase.storage.from("chat-media").getPublicUrl(filePath);
  return data.publicUrl;
}

async function touchChat(lastMessage) {
  await supabase
    .from("direct_chats")
    .update({ last_message: lastMessage, updated_at: new Date().toISOString() })
    .eq("id", chatId);
}

composerForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = messageInput.value.trim();
  const file = photoInput.files?.[0];

  if (!text && !file) return;

  try {
    let photoUrl = "";

    if (file) {
      photoUrl = await uploadSelectedPhoto(file);
    }

    const payload = {
      chat_id: chatId,
      sender_id: myUserId,
      receiver_id: partnerId,
      content: text || null,
      photo_url: photoUrl || null,
      audio_note: false
    };

    const { error } = await supabase.from("messages").insert(payload);
    if (error) throw error;

    await touchChat(text || (photoUrl ? "📎 Фото" : "Сообщение"));

    messageInput.value = "";
    photoInput.value = "";
    await loadMessages();
  } catch (err) {
    showToast(err.message || "Не удалось отправить сообщение");
  }
});

photoInput.addEventListener("change", () => {
  const file = photoInput.files?.[0];
  if (file) {
    showToast("Фото выбрано: " + file.name);
  }
});

voiceBtn.addEventListener("click", async () => {
  try {
    const { error } = await supabase.from("messages").insert({
      chat_id: chatId,
      sender_id: myUserId,
      receiver_id: partnerId,
      content: null,
      photo_url: null,
      audio_note: true
    });
    if (error) throw error;
    await touchChat("🎙️ Голосовое сообщение");
    await loadMessages();
    showToast("Голосовое добавлено как заглушка.");
  } catch (err) {
    showToast(err.message || "Ошибка голосового");
  }
});

messageInput.addEventListener("input", () => {
  const hasText = messageInput.value.trim().length > 0 || photoInput.files?.length > 0;
  sendBtn.style.display = hasText ? "flex" : "none";
  voiceBtn.style.display = hasText ? "none" : "flex";
});

document.getElementById("backBtn").addEventListener("click", () => {
  window.location.href = "./chats.html";
});

loadMessages();

supabase
  .channel("messages-" + chatId)
  .on("postgres_changes", { event: "*", schema: "public", table: "messages", filter: `chat_id=eq.${chatId}` }, loadMessages)
  .subscribe();
