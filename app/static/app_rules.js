/**
 * app_rules.js
 * 会員規約の表示と「全文を読むまでロック」制御（会員申込書・移籍申込書 共通）
 * data-rules-lock を付けた項目は、規約を最後までスクロールするまで入力できない。
 * app_apply.js より先に読み込むこと。
 */
"use strict";
(function () {
  const $id = id => document.getElementById(id);
  const modal = $id("rulesModal"), body = $id("rulesModalBody"), openBtn = $id("rulesOpenBtn");
  if (!modal || !body || !openBtn) return;

  let isRead = false;
  const locked = () => document.querySelectorAll("[data-rules-lock]");

  // 未読の間だけロックする（コース選択で全項目が有効化された後にも呼ばれる）
  function applyLock() {
    if (!isRead) locked().forEach(e => { e.disabled = true; });
  }

  function markRead() {
    if (isRead) return;
    isRead = true;
    locked().forEach(e => { e.disabled = false; });
    const st = $id("rulesReadStatus"), hint = $id("rulesModalHint");
    if (st)   { st.textContent   = "✔ 全文を確認しました"; st.classList.add("is-read"); }
    if (hint) { hint.textContent = "✔ 全文を確認しました"; hint.classList.add("is-read"); }
  }
  function checkBottom() {
    if (!modal.hidden && body.scrollTop + body.clientHeight >= body.scrollHeight - 8) markRead();
  }

  function open()  { modal.hidden = false; body.scrollTop = 0; body.focus(); requestAnimationFrame(checkBottom); }
  function close() { modal.hidden = true; openBtn.focus(); }

  openBtn.addEventListener("click", open);
  body.addEventListener("scroll", checkBottom, { passive: true });
  $id("rulesCloseBtn").addEventListener("click", close);
  $id("rulesCloseX").addEventListener("click", close);
  modal.addEventListener("click", e => { if (e.target === modal) close(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !modal.hidden) close(); });

  // 「規約確認」にチェックした日を同意日にする
  const agreed = $id("rules_agreed");
  if (agreed) agreed.addEventListener("change", function () {
    const d = new Date(), y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();
    const iso  = $id("rules_agreement_date"), disp = $id("rules_agreement_date_disp");
    if (iso)  iso.value  = this.checked ? `${y}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}` : "";
    if (disp) disp.value = this.checked ? `${y}年${m}月${day}日` : "";
  });

  applyLock();
  window.MemberRules = { applyLock };
})();
