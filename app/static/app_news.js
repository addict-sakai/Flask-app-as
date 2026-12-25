"use strict";
const $ = id => document.getElementById(id);
let editing = null;

async function call(url, method = "GET", body) {
  const res = await fetch(url, body ? { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { method });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

const toISO = s => {
  const m = String(s).match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
  return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : "";
};

function reset() {
  editing = null;
  $("form").reset();
  $("save").textContent = "追加";
  $("cancel").hidden = true;
}

function button(text, cls, fn) {
  const b = document.createElement("button");
  b.type = "button"; b.textContent = text; b.className = cls; b.onclick = fn;
  return b;
}

async function load() {
  try {
    const { items } = await call("/api/news");
    $("rows").replaceChildren(...items.map(it => {
      const tr = document.createElement("tr");
      const d = tr.insertCell(), c = tr.insertCell(), a = tr.insertCell();
      d.textContent = it.date; c.textContent = it.content; c.className = "body";
      a.append(
        button("編集", "", () => {
          editing = it;
          $("date").value = toISO(it.date); $("content").value = it.content;
          $("save").textContent = "更新"; $("cancel").hidden = false;
          scrollTo({ top: 0, behavior: "smooth" });
        }),
        " ",
        button("削除", "danger", async () => {
          if (!confirm(`削除しますか？\n${it.date} ${it.content}`)) return;
          try {
            await call(`/api/news/${it.row}`, "DELETE", { orig_date: it.date, orig_content: it.content });
            $("msg").textContent = ""; reset(); await load();
          } catch (e) { $("msg").textContent = e.message; }
        })
      );
      return tr;
    }));
  } catch (e) { $("msg").textContent = e.message; }
}

$("cancel").onclick = reset;
$("form").onsubmit = async ev => {
  ev.preventDefault();
  const body = { date: $("date").value, content: $("content").value };
  $("save").disabled = true;
  try {
    if (editing) {
      await call(`/api/news/${editing.row}`, "PUT", { ...body, orig_date: editing.date, orig_content: editing.content });
    } else {
      await call("/api/news", "POST", body);
    }
    $("msg").textContent = ""; reset(); await load();
  } catch (e) { $("msg").textContent = e.message; }
  finally { $("save").disabled = false; }
};
load();
