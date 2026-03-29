const registerForm = document.getElementById("registerForm");
const statusText = document.getElementById("statusText");
const registerBtn = document.getElementById("registerBtn");

function showStatus(message, isError = false) {
  statusText.textContent = message;
  statusText.style.color = isError ? "#ff7b7b" : "#a8b0c0";
}

registerForm.addEventListener("submit", async (e) => {
  e.preventDefault();

  const username = document.getElementById("username").value.trim();
  const email = document.getElementById("email").value.trim().toLowerCase();
  const password = document.getElementById("password").value.trim();
  const repeatPassword = document.getElementById("repeatPassword").value.trim();

  if (!username || !email || !password || !repeatPassword) {
    showStatus("Заполни все поля", true);
    return;
  }

  if (password.length < 6) {
    showStatus("Пароль должен быть не меньше 6 символов", true);
    return;
  }

  if (password !== repeatPassword) {
    showStatus("Пароли не совпадают", true);
    return;
  }

  registerBtn.disabled = true;
  showStatus("Создаём аккаунт...");

  try {
    const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
      email,
      password
    });

    if (signUpError) throw signUpError;
    const user = signUpData.user;

    if (!user) {
      throw new Error("Не удалось создать пользователя.");
    }

    const profile = {
      id: user.id,
      username,
      email,
      avatar_url: "logo.png"
    };

    const { error: profileError } = await supabase
      .from("profiles")
      .upsert(profile, { onConflict: "id" });

    if (profileError) throw profileError;

    setMyUserId(user.id);
    setLocalUserProfile(profile);
    showStatus("Готово. Переходим в чаты...");
    setTimeout(() => {
      window.location.href = "./chats.html";
    }, 600);
  } catch (error) {
    showStatus(error.message || "Ошибка регистрации", true);
  } finally {
    registerBtn.disabled = false;
  }
});
