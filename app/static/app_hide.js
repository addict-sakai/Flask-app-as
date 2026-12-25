/* ショート体験・キャンプ・冬季会員の項目を画面から削除 */
(function () {
  const NG = /ショート|スロープ|キャンプ|冬季|^セット|タンデム.*セット/;
  const css = document.createElement("style");
  css.textContent = "#tabCamp,#secShort,#secCamp{display:none!important}";
  (document.head || document.documentElement).appendChild(css);
  function clean() {
    document.querySelectorAll("option").forEach(o => {
      if (NG.test(o.value) || NG.test(o.textContent.trim())) o.remove();
    });
    document.querySelectorAll('input[name="course_exp"]').forEach(i => {
      if (i.value === "slope" || i.value === "package") (i.closest("label") || i).remove();
    });
  }
  function start() {
    clean();
    new MutationObserver(clean).observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
