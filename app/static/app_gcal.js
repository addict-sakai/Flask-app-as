"use strict";
const $ = id => document.getElementById(id);
const FIELDS = ["title", "start_date", "start_time", "end_date", "end_time", "location", "description"];
let cur = new Date(); cur.setDate(1);
let editId = null, seq = 0;

async function call(url, method = "GET", body) {
  const res = await fetch(url, body ? { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { method });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

function toggleTime() {
  for (const id of ["start_time", "end_time"]) {
    $(id).hidden = $("all_day").checked;
    $(id).required = !$("all_day").checked;
  }
}

function openForm(ev, day) {
  editId = ev ? ev.id : null;
  const v = ev || { title: "", start_date: day, start_time: "09:00", end_date: day, end_time: "10:00", location: "", description: "" };
  FIELDS.forEach(k => { $(k).value = v[k]; });
  $("all_day").checked = !!(ev && ev.all_day);
  if (ev && ev.all_day) { $("start_time").value = "09:00"; $("end_time").value = "10:00"; }
  toggleTime();
  $("del").hidden = !ev;
  $("form").hidden = false;
  $("form").scrollIntoView({ behavior: "smooth" });
}

async function load() {
  const my = ++seq, y = cur.getFullYear(), m = cur.getMonth();
  $("label").textContent = `${y}年 ${m + 1}月`;
  let items = [];
  try {
    items = (await call(`/api/gcal/events?year=${y}&month=${m + 1}`)).items;
    $("msg").textContent = "";
  } catch (e) { $("msg").textContent = e.message; }
  if (my !== seq) return;

  const cells = [..."日月火水木金土"].map((t, i) => {
    const d = document.createElement("div");
    d.className = "dow" + (i === 0 ? " sun" : i === 6 ? " sat" : "");
    d.textContent = t;
    return d;
  });
  for (let i = 0; i < cur.getDay(); i++) cells.push(document.createElement("div"));
  for (let n = 1; n <= new Date(y, m + 1, 0).getDate(); n++) {
    const date = new Date(y, m, n), key = iso(date), cell = document.createElement("div");
    cell.className = "cell" + (key === iso(new Date()) ? " today" : "");
    const num = document.createElement("div");
    num.textContent = n;
    num.className = date.getDay() === 0 ? "sun" : date.getDay() === 6 ? "sat" : "";
    cell.append(num);
    cell.onclick = () => openForm(null, key);
    items.filter(e => e.start_date <= key && key <= e.end_date &&
      !(key === e.end_date && key !== e.start_date && e.end_time === "00:00")).forEach(e => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "ev";
      b.textContent = (e.all_day || key !== e.start_date ? "" : e.start_time + " ") + e.title;
      b.title = b.textContent;
      b.onclick = ev => { ev.stopPropagation(); openForm(e); };
      cell.append(b);
    });
    cells.push(cell);
  }
  $("grid").replaceChildren(...cells);
}

async function run(fn) {
  $("save").disabled = $("del").disabled = true;
  try { await fn(); $("form").hidden = true; await load(); }
  catch (e) { $("msg").textContent = e.message; }
  finally { $("save").disabled = $("del").disabled = false; }
}

$("prev").onclick = () => { cur.setMonth(cur.getMonth() - 1); load(); };
$("next").onclick = () => { cur.setMonth(cur.getMonth() + 1); load(); };
$("add").onclick = () => openForm(null, iso(new Date()));
$("cancel").onclick = () => { $("form").hidden = true; };
$("all_day").onchange = toggleTime;
$("form").onsubmit = ev => {
  ev.preventDefault();
  const body = { all_day: $("all_day").checked };
  FIELDS.forEach(k => { body[k] = $(k).value; });
  run(() => editId
    ? call(`/api/gcal/events/${encodeURIComponent(editId)}`, "PUT", body)
    : call("/api/gcal/events", "POST", body));
};
$("del").onclick = () => {
  if (confirm(`「${$("title").value}」を削除しますか？`)) {
    run(() => call(`/api/gcal/events/${encodeURIComponent(editId)}`, "DELETE", {}));
  }
};
load();
