const $ = (s) => document.querySelector(s);
const tg = window.Telegram?.WebApp;
const inside = !!(tg?.initData || (tg?.platform && tg.platform !== "unknown") || window.TelegramWebviewProxy);
function safe(fn) {
  try {
    return fn();
  } catch {
    return undefined;
  }
}
function tap() {
  if (inside && tg?.isVersionAtLeast?.("6.1") !== false)
    safe(() => tg.HapticFeedback.impactOccurred("light"));
}
function telegram(url) {
  if (!inside || !tg?.openTelegramLink || tg.isVersionAtLeast?.("6.1") === false) return false;
  return (
    safe(() => {
      tg.openTelegramLink(url);
      return true;
    }) || false
  );
}
document.addEventListener("click", (e) => {
  const item = e.target.closest("button,a");
  if (!item) return;
  tap();
  if (item.hostname === "t.me" && telegram(item.href)) e.preventDefault();
});
safe(() => tg?.ready());
safe(() => tg?.expand());
if (inside && tg?.isVersionAtLeast?.("6.9")) safe(() => tg.setHeaderColor("#0a0b0e"));

let lastUpdate = 0;
function offer(item, epic) {
  if (!item || typeof item.url !== "string") return;
  const url = safe(() => new URL(item.url));
  const host = epic ? "store.epicgames.com" : "store.steampowered.com";
  if (url?.origin !== "https://" + host || url.username || url.password) return;
  const title = epic ? item.title : item.name;
  if (typeof title !== "string" || !title.trim()) return;
  if (!epic && ![item.discount, item.final_rub, item.orig_rub].every((n) => Number.isFinite(n) && n >= 0))
    return;
  const a = document.createElement("a");
  a.href = url.href;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.className = "row";
  const badge = document.createElement("span");
  badge.className = "badge";
  badge.textContent = epic ? "0 ₽" : "−" + item.discount + "%";
  const text = document.createElement("span"),
    name = document.createElement("strong"),
    sub = document.createElement("small");
  name.textContent = title;
  sub.textContent = epic
    ? "Epic Games · Бесплатно" + (item.until ? " до " + item.until : "")
    : "Steam · " + item.final_rub + " ₽ вместо " + item.orig_rub + " ₽";
  text.append(name, sub);
  a.append(badge, text, $(".row > svg").cloneNode(true));
  return a;
}
async function loadDeals() {
  const refresh = $("#refresh"),
    status = $("#status"),
    feed = $("#feed");
  if (refresh.disabled) return;
  refresh.disabled = true;
  status.textContent = "Загружаем предложения…";
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch("./deals.json?t=" + Math.floor(Date.now() / 600000), {
      cache: "no-cache",
      signal: controller.signal,
    });
    if (!res.ok) throw Error();
    const data = await res.json();
    if (!Array.isArray(data.epic) && !Array.isArray(data.steam)) throw Error();
    const rows = ["epic", "steam"]
      .flatMap((k) => (Array.isArray(data[k]) ? data[k].map((g) => offer(g, k === "epic")) : []))
      .filter(Boolean);
    feed.replaceChildren(...rows);
    status.textContent = rows.length
      ? data.updated_msk
        ? "Обновлено " + data.updated_msk
        : "Раздачи и скидки"
      : "Пока нет предложений. Загляните позже.";
    lastUpdate = Date.now();
  } catch {
    status.textContent = "Не удалось обновить ленту. Нажмите ↻ для повтора.";
  } finally {
    clearTimeout(timeout);
    refresh.disabled = false;
  }
}
$("#refresh").onclick = loadDeals;
function navigate() {
  const pages = [...document.querySelectorAll("main section")];
  const page = pages.find((p) => "#" + p.id === location.hash) || pages[0];
  for (const p of pages) p.hidden = p !== page;
  for (const a of document.querySelectorAll("nav a")) {
    if (a.hash === "#" + page.id) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
  window.scrollTo({ top: 0, behavior: "instant" });
  if (page.id === "deals" && Date.now() - lastUpdate >= 600000) loadDeals();
}
window.addEventListener("hashchange", navigate);
navigate();

const dialog = $("dialog"),
  field = $("textarea"),
  select = $("select"),
  hint = $("#hint"),
  manual = $("#manual");
const templates = [
  [],
  [
    "Без шаблона",
    "Объясни простыми словами и приведи пример",
    "Напиши короткий пост для Telegram",
    "Напиши код с комментариями",
    "Переведи на английский, сохранив тон оригинала",
  ],
  ["Реализм", "3D-аватар", "Кино", "Аниме"],
];
let mode;
for (const btn of document.querySelectorAll("[data-tool]"))
  btn.onclick = () => {
    mode = Number(btn.dataset.tool);
    $("#title").textContent = btn.textContent;
    field.value = "";
    field.placeholder = ["Ссылка на видео", "Ваш вопрос", "Опишите изображение"][mode];
    select.hidden = !mode;
    select.replaceChildren(...templates[mode].map((t) => new Option(t, t)));
    manual.hidden = true;
    manual.href = document.querySelectorAll("#bots .row")[mode + 1].href;
    $("#paste").hidden = !!mode;
    hint.textContent = "Вставьте скопированный текст в чате с ботом.";
    dialog.showModal();
  };
$("#close").onclick = () => dialog.close();
$("#paste").onclick = async () => {
  let value;
  try {
    value = await navigator.clipboard.readText();
  } catch {}
  if (!value && inside && tg?.isVersionAtLeast?.("6.4") && tg.readTextFromClipboard) {
    value = await Promise.race([
      new Promise((resolve) => safe(() => tg.readTextFromClipboard(resolve))),
      new Promise((resolve) => setTimeout(resolve, 1500)),
    ]);
  }
  if (value) field.value = value.trim();
  else hint.textContent = "Удерживайте поле и выберите «Вставить».";
  field.focus();
};
$("form").onsubmit = async (e) => {
  e.preventDefault();
  let value = field.value.trim();
  if (!value) {
    field.focus();
    return;
  }
  if (!mode) {
    const url = safe(() => new URL(value));
    if (
      !url ||
      !["https:", "http:"].includes(url.protocol) ||
      !/(^|\.)(tiktok\.com|instagram\.com|instagr\.am|youtube\.com|youtu\.be|vk\.com|vk\.ru|vkvideo\.ru|vk\.cc|pinterest\.com|pin\.it)$/.test(
        url.hostname,
      )
    ) {
      hint.textContent = "Проверьте ссылку на видео.";
      return;
    }
    if (
      inside &&
      tg &&
      !tg.initData &&
      !tg.initDataUnsafe?.user &&
      !tg.initDataUnsafe?.query_id &&
      new Blob([value]).size <= 4096 &&
      safe(() => {
        tg.sendData(value);
        return true;
      })
    )
      return;
  } else if (mode === 2 || select.selectedIndex > 0)
    value = (mode === 2 ? "Стиль: " : "") + select.value + "\n" + value;
  manual.hidden = false;
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    field.value = value;
    field.select();
    if (!safe(() => document.execCommand("copy"))) {
      hint.textContent = "Скопируйте выделенный текст и откройте бот.";
      return;
    }
  }
  hint.textContent = "Скопировано. Вставьте текст в чате.";
  if (!telegram(manual.href)) manual.click();
};
