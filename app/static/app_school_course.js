/**
 * app_school_course.js
 * コース内容の選択肢とコース料金を「設定」から取得する
 * （会員申込書・会員更新 共通）
 *
 *   コース内容 : 「設定」→「その他」→「コース内容」（会員申込書）
 *   コース更新 : 「設定」→「その他」→「コース更新」（会員更新）
 *   年会員料金 : 「設定」→「スクール料金」→「年会費」
 *   スクール料金: 「設定」→「スクール料金」→「入校料」
 */
"use strict";
window.SchoolCourse = (function () {
  const norm = s => String(s == null ? "" : s).normalize("NFKC").replace(/\s/g, "");
  const state = { options: [], updateOptions: [], fees: {} };

  const getJson = url => fetch(url).then(r => { if (!r.ok) throw new Error(url); return r.json(); });

  async function load() {
    const masters = (await getJson("/config/api/masters")).filter(m => m.is_active);
    const activeValues = async (category, itemName) => {
      const m = masters.find(x => norm(x.category) === category && norm(x.item_name) === itemName);
      if (!m) {
        console.warn(`設定に「${category}」→「${itemName}」がありません`);
        return [];
      }
      return (await getJson("/config/api/values/" + m.id)).filter(v => v.is_active);
    };
    const loadFee = async itemName => {
      const vals = await activeValues("スクール料金", itemName);
      if (!vals.length) return;
      const n = Number(norm(vals[0].value).replace(/[¥,円]/g, ""));
      if (n) state.fees[itemName] = n;
    };

    const toOptions = vals => vals.map(v => ({ value: v.value, text: v.label || v.value }));

    const results = await Promise.allSettled([
      activeValues("その他", "コース内容").then(vals => { state.options = toOptions(vals); }),
      activeValues("その他", "コース更新").then(vals => { state.updateOptions = toOptions(vals); }),
      loadFee("年会費"),
      loadFee("入校料"),
    ]);
    results.filter(r => r.status === "rejected")
           .forEach(r => console.error("設定の取得に失敗しました", r.reason));
  }

  /** 「年会費」なら年会費、それ以外（スクールの各コース内容・未選択）は入校料を返す */
  function feeFor(name) {
    const fee = state.fees[norm(name) === "年会費" ? "年会費" : "入校料"];
    return fee === undefined ? null : fee;
  }

  const ready = load().catch(e => console.error("設定の取得に失敗しました", e));
  return { ready, options: () => state.options, updateOptions: () => state.updateOptions, feeFor };
})();
