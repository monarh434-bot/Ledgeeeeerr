const myUserId = requireAuth();
const searchInput = document.getElementById("searchInput");
const searchResults = document.getElementById("searchResults");
const chatList = document.getElementById("chatList");
const toast = document.getElementById("toast");
const helloText = document.getElementById("helloText");
const myProfile = getLocalUserProfile();

if (myProfile?.username) {
  helloText.textContent = "Привет, " + myProfile.username;
}

function showToast(text) {
  toast.textContent = text;
  toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("show"), 1800);
}

function formatTime(value) {
  if (!value) return "";
  const date = new Date(value);
  return date.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });
}

function createAvatarMarkup(name, avatarUrl) {
  if (avatarUrl) {
    return `<div class="avatar"><img src="${avatarUrl}" alt="${name}"></div>`;
  }
  return `<div class="avatar gold">${(name || "?").slice(0, 1).toUpperCase()}</div>`;
}

function chatCard({ name, subtitle, time, avatarUrl, onClick }) {
  const btn = document.createElement("button");
  btn.className = "chat-item";
  btn.innerHTML = `
    ${createAvatarMarkup(name, avatarUrl)}
    <div class="chat-info">
      <div class="chat-top">
        <h3>${name}</h3>
        <span>${time || ""}</span>
      </div>
      <p>${subtitle || ""}</p>
    </div>
  `;
  btn.addEventListener("click", onClick);
  return btn;
}

async function ensureDirectChat(otherUserId) {
  const pairKey = [myUserId, otherUserId].sort().join("_");

  const { data: existing, error: existingError } = await supabase
    .from("direct_chats")
    .select("*")
    .eq("pair_key", pairKey)
    .maybeSingle();

  if (existingError) throw existingError;
  if (existing) return existing;

  const { data: created, error: createError } = await supabase
    .from("direct_chats")
    .insert({ pair_key: pairKey, created_by: myUserId })
    .select("*")
    .single();

  if (createError) throw createError;

  const members = [
    { chat_id: created.id, user_id: myUserId },
    { chat_id: created.id, user_id: otherUserId }
  ];

  const { error: membersError } = await supabase.from("chat_members").insert(members);
  if (membersError) throw membersError;

  return created;
}

async function searchUsers() {
  const value = searchInput.value.trim();
  if (!value) {
    searchResults.classList.add("hidden");
    searchResults.innerHTML = "";
    return;
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("id, username, avatar_url")
    .ilike("username", `%${value}%`)
    .neq("id", myUserId)
    .limit(20);

  if (error) {
    showToast("Ошибка поиска");
    return;
  }

  searchResults.innerHTML = "";
  searchResults.classList.remove("hidden");

  if (!data || !data.length) {
    searchResults.innerHTML = `<div class="empty-state">Пользователь не найден</div>`;
    return;
  }

  data.forEach((user) => {
    const item = chatCard({
      name: user.username,
      subtitle: "Нажми, чтобы начать диалог",
      time: "",
      avatarUrl: user.avatar_url,
      onClick: async () => {
        try {
          const chat = await ensureDirectChat(user.id);
          openDialog(chat.id, user.id, user.username, user.avatar_url || "");
        } catch (err) {
          showToast(err.message || "Не удалось открыть чат");
        }
      }
    });
    searchResults.appendChild(item);
  });
}

async function loadChats() {
  chatList.innerHTML = `<div class="empty-state">Загрузка чатов...</div>`;

  const { data: memberships, error } = await supabase
    .from("chat_members")
    .select("chat_id")
    .eq("user_id", myUserId);

  if (error) {
    chatList.innerHTML = `<div class="empty-state">Ошибка загрузки чатов</div>`;
    return;
  }

  if (!memberships.length) {
    chatList.innerHTML = `<div class="empty-state">Чатов пока нет. Найди пользователя через поиск сверху.</div>`;
    return;
  }

  const chatIds = memberships.map((item) => item.chat_id);

  const { data: chats, error: chatsError } = await supabase
    .from("direct_chats")
    .select("id, updated_at, last_message, pair_key")
    .in("id", chatIds)
    .order("updated_at", { ascending: false });

  if (chatsError) {
    chatList.innerHTML = `<div class="empty-state">Ошибка загрузки списка</div>`;
    return;
  }

  chatList.innerHTML = "";

  for (const chat of chats) {
    const { data: members } = await supabase
      .from("chat_members")
      .select("user_id")
      .eq("chat_id", chat.id);

    const partnerId = members.find((m) => m.user_id !== myUserId)?.user_id;
    if (!partnerId) continue;

    const { data: profile } = await supabase
      .from("profiles")
      .select("id, username, avatar_url")
      .eq("id", partnerId)
      .maybeSingle();

    const card = chatCard({
      name: profile?.username || "Пользователь",
      subtitle: chat.last_message || "Начать общение",
      time: formatTime(chat.updated_at),
      avatarUrl: profile?.avatar_url,
      onClick: () => openDialog(chat.id, partnerId, profile?.username || "Пользователь", profile?.avatar_url || "")
    });
    chatList.appendChild(card);
  }

  if (!chatList.children.length) {
    chatList.innerHTML = `<div class="empty-state">Чатов пока нет. Найди пользователя через поиск сверху.</div>`;
  }
}

searchInput.addEventListener("input", () => {
  clearTimeout(searchUsers.timer);
  searchUsers.timer = setTimeout(searchUsers, 250);
});

document.getElementById("createChatBtn").addEventListener("click", () => {
  searchInput.focus();
  showToast("Введи имя пользователя в поиск.");
});

document.getElementById("profileTab").addEventListener("click", () => {
  showToast("Профиль сделаем следующим экраном.");
});

document.getElementById("messagesTab").addEventListener("click", () => {
  showToast("Раздел сообщений открыт.");
});

document.getElementById("newsTab").addEventListener("click", () => {
  showToast("Ленту новостей сделаем следующим экраном.");
});

loadChats();

supabase
  .channel("chats-updates")
  .on("postgres_changes", { event: "*", schema: "public", table: "direct_chats" }, loadChats)
  .subscribe();
