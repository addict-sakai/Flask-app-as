/**
 * app_moving_class.js  移動教室申込
 * 会員ログイン（会員更新と同じ：氏名→携帯下4桁／QRコード）→ Googleカレンダー閲覧
 */
"use strict";
const $ = id => document.getElementById(id);
const show = (id, on) => $(id).classList.toggle("hidden", !on);

async function call(url, body) {
  const res = await fetch(url, body ? {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  } : undefined);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `HTTP ${res.status}`), { status: res.status });
  return data;
}
// fetch 自体の失敗（TypeError）は英語メッセージになるため置き換える
const errText = e => e instanceof TypeError ? "通信エラーが発生しました" : e.message;

/* ── ログイン ───────────────────────────── */
let target = null;   // PASSコード確認中の会員

function searchError(msg) {
  $("searchError").textContent = msg || "";
  show("searchError", !!msg);
}

async function searchName() {
  const name = $("searchName").value.trim();
  searchError("");
  show("candidateListWrap", false);
  if (!name) { searchError("氏名を入力してください"); return; }
  $("btnSearch").disabled = true;
  try {
    const { members } = await call("/api/members/lookup_by_name", { name });
    if (members.length === 1) openPass(members[0]);
    else renderCandidates(members);
  } catch (e) { searchError(errText(e)); }
  finally { $("btnSearch").disabled = false; }
}

function renderCandidates(members) {
  $("candidateList").replaceChildren(...members.map(m => {
    const li = document.createElement("li");
    li.className = "candidate-item";
    const [y, mo, d] = (m.birthday || "").split("-");
    for (const [cls, text] of [
      ["name", m.full_name],
      ["birthday", m.birthday ? `${y}年${mo}月${d}日` : "生年月日未登録"],
      ["arrow", "›"],
    ]) {
      const s = document.createElement("span");
      s.className = `candidate-item-${cls}`;
      s.textContent = text;
      li.append(s);
    }
    li.onclick = () => { show("candidateListWrap", false); openPass(m); };
    return li;
  }));
  show("candidateListWrap", true);
}

function passError(msg) {
  $("passError").textContent = msg ? "⚠ " + msg : "";
  show("passError", !!msg);
}

function openPass(m) {
  target = m;
  $("passTargetName").textContent = m.full_name || "—";
  $("passInput").value = "";
  passError("");
  show("passOverlay", true);
  requestAnimationFrame(() => $("passOverlay").classList.add("is-visible"));
  setTimeout(() => $("passInput").focus(), 150);
}

function closePass() {
  target = null;
  $("passOverlay").classList.remove("is-visible");
  show("passOverlay", false);
}

async function confirmPass() {
  if (!target || $("btnPassConfirm").disabled) return;
  const pass = $("passInput").value.trim();
  if (!/^\d{4}$/.test(pass)) { passError("半角数字4桁で入力してください"); return; }
  $("btnPassConfirm").disabled = true;
  try {
    const data = await call("/api/mclass/login", { member_number: target.member_number, pass_code: pass });
    closePass();
    openCalendar(data.full_name);
  } catch (e) { passError(errText(e)); }
  finally { $("btnPassConfirm").disabled = false; }
}

$("btnSearch").onclick = searchName;
$("searchName").onkeydown = e => { if (e.key === "Enter" && !e.isComposing) searchName(); };
$("btnCloseCandidates").onclick = () => show("candidateListWrap", false);
$("btnPassConfirm").onclick = confirmPass;
$("passInput").onkeydown = e => { if (e.key === "Enter") confirmPass(); };
$("btnPassClose").onclick = $("btnPassCancel").onclick = closePass;
$("btnQr").onclick = () => QRScanner.open(async m => {
  searchError("");
  try { openCalendar((await call("/api/mclass/login_qr", { uuid: m.uuid })).full_name); }
  catch (e) { searchError(errText(e)); }
});
// ブラウザの「戻る」で前の人のカレンダーが復元されないようにする
window.addEventListener("pageshow", e => { if (e.persisted) location.reload(); });

/* ── カレンダー（スタッフ管理のカレンダーと同じ表示・閲覧のみ） ── */
const cur = new Date(); cur.setDate(1);
let seq = 0;
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const jp = s => s.replace(/^(\d+)-0?(\d+)-0?(\d+)$/, "$1年$2月$3日");

function openCalendar(name) {
  $("memberName").textContent = name;
  show("searchSection", false);
  show("calSection", true);
  window.scrollTo(0, 0);
  load();
}

function openDetail(e) {
  const end = e.start_date === e.end_date ? e.end_time : `${jp(e.end_date)} ${e.end_time}`.trim();
  $("dTitle").textContent = e.title;
  $("dWhen").textContent  = `${jp(e.start_date)} ${e.start_time}`.trim() + (end ? ` ～ ${end}` : "") + (e.all_day ? "（終日）" : "");
  $("dPlace").textContent = e.location || "—";
  $("dDesc").textContent  = e.description || "—";
  show("detail", true);
  $("detail").scrollIntoView({ behavior: "smooth", block: "center" });
}

async function load() {
  const my = ++seq, y = cur.getFullYear(), m = cur.getMonth();
  $("label").textContent = `${y}年 ${m + 1}月`;
  show("detail", false);
  let items = [], msg = "";
  try { items = (await call(`/api/mclass/events?year=${y}&month=${m + 1}`)).items; }
  catch (e) {
    if (e.status === 401) { location.reload(); return; }
    msg = errText(e);
  }
  if (my !== seq) return;
  $("msg").textContent = msg;

  const cells = [..."日月火水木金土"].map((t, i) => {
    const d = document.createElement("div");
    d.className = "dow" + (i === 0 ? " sun" : i === 6 ? " sat" : "");
    d.textContent = t;
    return d;
  });
  for (let i = 0; i < new Date(y, m, 1).getDay(); i++) cells.push(document.createElement("div"));
  for (let n = 1; n <= new Date(y, m + 1, 0).getDate(); n++) {
    const date = new Date(y, m, n), key = iso(date), cell = document.createElement("div");
    cell.className = "cell" + (key === iso(new Date()) ? " today" : "");
    const num = document.createElement("div");
    num.textContent = n;
    num.className = date.getDay() === 0 ? "sun" : date.getDay() === 6 ? "sat" : "";
    cell.append(num);
    items.filter(e => e.start_date <= key && key <= e.end_date &&
      !(key === e.end_date && key !== e.start_date && e.end_time === "00:00")).forEach(e => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "ev";
      b.textContent = (e.all_day || key !== e.start_date ? "" : e.start_time + " ") + e.title;
      b.title = b.textContent;
      b.onclick = () => openDetail(e);
      cell.append(b);
    });
    cells.push(cell);
  }
  $("grid").replaceChildren(...cells);
}

$("prev").onclick = () => { cur.setMonth(cur.getMonth() - 1); load(); };
$("next").onclick = () => { cur.setMonth(cur.getMonth() + 1); load(); };
$("dClose").onclick = () => show("detail", false);
