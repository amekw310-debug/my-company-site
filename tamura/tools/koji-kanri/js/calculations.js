/*
 * calculations.js
 * 原価・利益・請求・入金に関する計算ロジック（純粋関数）
 * すべての原価・利益計算は「税抜金額」で統一する。
 *
 * ブラウザ(global)・Node(module.exports)両対応。
 */
(function (root, factory) {
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  root.Calc = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- 数値ユーティリティ ---------- */

  // null/undefined/空文字/NaN を 0 に正規化
  function num(v) {
    if (v === null || v === undefined || v === '') return 0;
    var n = typeof v === 'number' ? v : parseFloat(String(v).replace(/,/g, ''));
    return isFinite(n) ? n : 0;
  }

  // 四捨五入（円未満）。消費税の端数処理は既定で切り捨て。
  function round(v) {
    return Math.round(num(v));
  }
  function floor(v) {
    return Math.floor(num(v));
  }

  /* ---------- 消費税 ---------- */

  // 税抜金額と税率(％)から消費税額を算出。既定は切り捨て(floor)。
  // rounding: 'floor' | 'round' | 'ceil'
  function taxAmount(netAmount, taxRatePercent, rounding) {
    var raw = num(netAmount) * (num(taxRatePercent) / 100);
    switch (rounding) {
      case 'round': return Math.round(raw);
      case 'ceil': return Math.ceil(raw);
      default: return Math.floor(raw);
    }
  }

  // 税込金額
  function grossAmount(netAmount, taxRatePercent, rounding) {
    return num(netAmount) + taxAmount(netAmount, taxRatePercent, rounding);
  }

  /* ---------- 予定原価 ---------- */

  // 予定原価合計 = 予定材料費 + 予定労務費 + 予定外注費 + 予定その他経費
  function plannedCostTotal(project) {
    if (!project) return 0;
    return num(project.plannedMaterial) +
      num(project.plannedLabor) +
      num(project.plannedSubcontract) +
      num(project.plannedOther);
  }

  /* ---------- 実際原価 ---------- */

  // 実際原価合計 = 登録された工事経費(税抜金額)の合計
  // 経費はすべて税抜で保持する想定。
  function actualCostTotal(expenses) {
    if (!expenses || !expenses.length) return 0;
    return expenses.reduce(function (s, e) { return s + num(e.amount); }, 0);
  }

  // 経費区分ごとの集計 { 区分名: 金額 }
  function costBreakdown(expenses) {
    var map = {};
    (expenses || []).forEach(function (e) {
      var k = e.category || '未分類';
      map[k] = (map[k] || 0) + num(e.amount);
    });
    return map;
  }

  /* ---------- 利益 ---------- */

  // 予定粗利益 = 受注金額(税抜) − 予定原価合計
  function plannedProfit(project) {
    return num(project.contractAmount) - plannedCostTotal(project);
  }

  // 現時点粗利益 = 受注金額(税抜) − 実際原価合計
  function currentProfit(project, expenses) {
    return num(project.contractAmount) - actualCostTotal(expenses);
  }

  // 粗利益率 = 粗利益 ÷ 受注金額 × 100
  // 受注金額が0の場合は null（＝算出不可）
  function profitRate(profit, contractAmount) {
    if (num(contractAmount) === 0) return null;
    return (num(profit) / num(contractAmount)) * 100;
  }

  // 原価差額 = 実際原価合計 − 予定原価合計
  function costVariance(project, expenses) {
    return actualCostTotal(expenses) - plannedCostTotal(project);
  }

  // 原価消化率 = 実際原価合計 ÷ 予定原価合計 × 100
  // 予定原価が0の場合は null（＝算出不可）
  function costConsumptionRate(project, expenses) {
    var planned = plannedCostTotal(project);
    if (planned === 0) return null;
    return (actualCostTotal(expenses) / planned) * 100;
  }

  // 予定原価超過しているか
  function isCostOverrun(project, expenses) {
    var planned = plannedCostTotal(project);
    if (planned === 0) return false;
    return actualCostTotal(expenses) > planned;
  }

  // 現時点で赤字か（受注金額 < 実際原価）
  function isCurrentLoss(project, expenses) {
    return currentProfit(project, expenses) < 0;
  }

  /* ---------- 請求・入金 ---------- */

  // 請求済み金額（税抜）合計
  function billedNet(invoices) {
    return (invoices || []).reduce(function (s, i) { return s + num(i.net); }, 0);
  }
  // 請求済み金額（税込）合計
  function billedGross(invoices) {
    return (invoices || []).reduce(function (s, i) { return s + num(i.gross); }, 0);
  }
  // 入金済み金額（税込）合計
  function paidGross(payments) {
    return (payments || []).reduce(function (s, p) { return s + num(p.amount); }, 0);
  }

  // 未請求金額 = 受注金額(税抜) − 請求済み金額(税抜)
  function unbilled(project, invoices) {
    return num(project.contractAmount) - billedNet(invoices);
  }

  // 入金差額（税込）= 請求済み金額(税込) − 入金済み金額(税込)
  // 正: 未入金 / 負: 過入金
  function paymentBalance(invoices, payments) {
    return billedGross(invoices) - paidGross(payments);
  }

  // 未入金金額（税込）: 過入金は0として扱い、別途 overpaid で区別する
  function unpaidGross(invoices, payments) {
    var bal = paymentBalance(invoices, payments);
    return bal > 0 ? bal : 0;
  }

  // 過入金金額（税込）
  function overpaidGross(invoices, payments) {
    var bal = paymentBalance(invoices, payments);
    return bal < 0 ? -bal : 0;
  }

  /* ---------- 入金ステータス判定 ----------
   * 未請求 / 未入金 / 一部入金 / 入金済み / 入金期限超過
   * invoices: その案件の請求配列, paymentsByInvoice(fn) または全payments
   * todayStr: 'YYYY-MM-DD'
   */
  function paymentStatus(invoices, payments, todayStr) {
    var billed = billedGross(invoices);
    if (!invoices || invoices.length === 0 || billed === 0) {
      return 'unbilled'; // 未請求
    }
    var paid = paidGross(payments);
    // 入金期限超過: 未入金が残っており、期限を過ぎた請求がある
    var today = todayStr || toDateStr(new Date());
    var hasOverdue = invoices.some(function (i) {
      var invPaidEnough = false;
      // 請求単位での厳密判定は難しいため、全体で未入金が残る＋期限超過請求ありで判定
      return i.dueDate && i.dueDate < today && !invPaidEnough;
    });

    if (paid === 0) {
      return hasOverdue ? 'overdue' : 'unpaid'; // 入金期限超過 / 未入金
    }
    if (paid + 0.0001 >= billed) {
      return 'paid'; // 入金済み（過入金含む）
    }
    // 一部入金。ただし期限超過があれば超過を優先表示
    return hasOverdue ? 'overdue' : 'partial';
  }

  /* ---------- 日付ユーティリティ ---------- */

  function toDateStr(d) {
    if (!d) return '';
    if (typeof d === 'string') return d.slice(0, 10);
    var y = d.getFullYear();
    var m = ('0' + (d.getMonth() + 1)).slice(-2);
    var day = ('0' + d.getDate()).slice(-2);
    return y + '-' + m + '-' + day;
  }

  // 'YYYY-MM' を返す
  function toMonthStr(dateStr) {
    if (!dateStr) return '';
    return String(dateStr).slice(0, 7);
  }

  // 期間内か（inclusive）。from/to は 'YYYY-MM-DD' か空
  function inRange(dateStr, from, to) {
    if (!dateStr) return false;
    var d = String(dateStr).slice(0, 10);
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  }

  /* ---------- 集計基準に基づくプロジェクト指標 ----------
   * 1案件分の主要指標をまとめて返す
   */
  function projectMetrics(project, expenses, invoices, payments, todayStr) {
    var pCost = plannedCostTotal(project);
    var aCost = actualCostTotal(expenses);
    var pProfit = num(project.contractAmount) - pCost;
    var cProfit = num(project.contractAmount) - aCost;
    return {
      plannedCost: pCost,
      actualCost: aCost,
      plannedProfit: pProfit,
      currentProfit: cProfit,
      plannedProfitRate: profitRate(pProfit, project.contractAmount),
      currentProfitRate: profitRate(cProfit, project.contractAmount),
      costVariance: aCost - pCost,
      costConsumptionRate: pCost === 0 ? null : (aCost / pCost) * 100,
      isOverrun: pCost !== 0 && aCost > pCost,
      isLoss: cProfit < 0,
      billedNet: billedNet(invoices),
      billedGross: billedGross(invoices),
      paidGross: paidGross(payments),
      unbilled: num(project.contractAmount) - billedNet(invoices),
      unpaidGross: unpaidGross(invoices, payments),
      overpaidGross: overpaidGross(invoices, payments),
      paymentStatus: paymentStatus(invoices, payments, todayStr)
    };
  }

  // 受注済み集計の対象か（見積中・中止は除外）
  function isCountedForOrders(project) {
    return project && project.status !== 'estimating' && project.status !== 'canceled';
  }

  return {
    num: num,
    round: round,
    floor: floor,
    taxAmount: taxAmount,
    grossAmount: grossAmount,
    plannedCostTotal: plannedCostTotal,
    actualCostTotal: actualCostTotal,
    costBreakdown: costBreakdown,
    plannedProfit: plannedProfit,
    currentProfit: currentProfit,
    profitRate: profitRate,
    costVariance: costVariance,
    costConsumptionRate: costConsumptionRate,
    isCostOverrun: isCostOverrun,
    isCurrentLoss: isCurrentLoss,
    billedNet: billedNet,
    billedGross: billedGross,
    paidGross: paidGross,
    unbilled: unbilled,
    paymentBalance: paymentBalance,
    unpaidGross: unpaidGross,
    overpaidGross: overpaidGross,
    paymentStatus: paymentStatus,
    toDateStr: toDateStr,
    toMonthStr: toMonthStr,
    inRange: inRange,
    projectMetrics: projectMetrics,
    isCountedForOrders: isCountedForOrders
  };
});
