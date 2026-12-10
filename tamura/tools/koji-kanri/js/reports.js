/*
 * reports.js
 * ダッシュボード・月別レポート・注意事項アラート・バックアップ/復元・CSV出力。
 * 集計基準を画面上に明記する。
 */
var App = window.App = window.App || {};

(function () {
  'use strict';
  var U = App.util;

  /* ===================== 注意事項アラート ===================== */
  App.computeAlerts = function (data, today) {
    var loss = [], overrun = [], overdue = [], unbilledDone = [];
    data.projects.forEach(function (p) {
      if (!Calc.isCountedForOrders(p)) return;
      var r = App.projectMetricsFor(p, data, today), m = r.m;
      if (m.isLoss) loss.push({ p: p, m: m });
      if (m.isOverrun) overrun.push({ p: p, m: m });
      if (m.paymentStatus === 'overdue') overdue.push({ p: p, m: m });
      if (p.status === 'done' && m.unbilled > 0.5) unbilledDone.push({ p: p, m: m });
    });
    return { loss: loss, overrun: overrun, overdue: overdue, unbilledDone: unbilledDone };
  };

  /* ===================== ダッシュボード ===================== */
  App.renderDashboard = function (root) {
    return Storage.loadAll().then(function (data) {
      var today = U.today();
      var period = App.state.period;
      var pr = U.resolvePeriod(period);

      // 期間フィルタ適用の集計
      var counted = data.projects.filter(Calc.isCountedForOrders);

      // 受注総額（受注日ベース・税抜）
      var orderTotal = 0;
      counted.forEach(function (p) { if (Calc.inRange(p.orderDate, pr.from, pr.to) || (!pr.from && !pr.to)) orderTotal += Calc.num(p.contractAmount); });

      // 工事原価合計（経費発生日ベース・税抜）
      var costTotal = 0;
      var periodExpenses = data.expenses.filter(function (e) { return (!pr.from && !pr.to) || Calc.inRange(e.date, pr.from, pr.to); });
      costTotal = Calc.actualCostTotal(periodExpenses);

      // 完了工事の粗利益（完了日ベース）
      var doneInPeriod = counted.filter(function (p) { return p.status === 'done' && ((!pr.from && !pr.to) || Calc.inRange(p.actualEnd || p.plannedEnd, pr.from, pr.to)); });
      var doneProfit = 0, doneContract = 0;
      doneInPeriod.forEach(function (p) {
        var r = App.projectMetricsFor(p, data, today);
        doneProfit += r.m.currentProfit; doneContract += Calc.num(p.contractAmount);
      });
      var doneRate = Calc.profitRate(doneProfit, doneContract);

      // 請求・入金（請求日/入金日ベース）
      var billedInPeriod = data.invoices.filter(function (i) { return (!pr.from && !pr.to) || Calc.inRange(i.date, pr.from, pr.to); });
      var paidInPeriod = data.payments.filter(function (p) { return (!pr.from && !pr.to) || Calc.inRange(p.date, pr.from, pr.to); });
      var billedGross = Calc.billedGross(billedInPeriod);
      var paidGross = Calc.paidGross(paidInPeriod);

      // 未入金（全体・現時点・税込）
      var unpaidTotal = 0;
      counted.forEach(function (p) { var r = App.projectMetricsFor(p, data, today); unpaidTotal += r.m.unpaidGross; });

      // 件数（現時点状態）
      var inProgress = data.projects.filter(function (p) { return p.status === 'in_progress'; }).length;
      var doneCount = doneInPeriod.length;
      var alerts = App.computeAlerts(data, today);
      var lossCount = alerts.loss.length;

      // トップバー: 期間選択
      U.$('#topbar-actions').innerHTML = periodSelector(period);
      bindPeriodSelector(function () { App.rerender(); });

      if (!data.projects.length) {
        root.innerHTML = App.emptyState('ようこそ！まだデータがありません', 'まず「工事案件」から案件を登録するか、設定画面でデモデータを読み込んでお試しください。') +
          '<div style="text-align:center;margin-top:16px"><button class="btn btn-primary" id="dash-new">工事案件を登録する</button></div>';
        U.$('#dash-new').addEventListener('click', function () { App.navigate('project-form', {}); });
        return;
      }

      // KPI
      var kpis =
        '<div class="grid grid-kpi mb16">' +
        kpi('受注総額', U.yen(orderTotal), 'is-navy', '受注日ベース・税抜') +
        kpi('工事原価合計', U.yen(costTotal), '', '経費発生日ベース・税抜') +
        kpi('工事粗利益', U.yen(doneProfit), doneProfit < 0 ? 'is-red' : 'is-green', '完了工事ベース ' + U.pct(doneRate)) +
        kpi('請求済み金額', U.yen(billedGross), '', '請求日ベース・税込') +
        kpi('入金済み金額', U.yen(paidGross), '', '入金日ベース・税込') +
        kpi('未入金金額', U.yen(unpaidTotal), unpaidTotal > 0 ? 'is-orange' : '', '全期間・現時点・税込') +
        kpi('施工中の案件', inProgress + '件', 'is-navy', '現時点') +
        kpi('完了案件数', doneCount + '件', '', '期間内に完了') +
        kpi('赤字案件数', lossCount + '件', lossCount > 0 ? 'is-red' : '', '現時点・全期間') +
        '</div>';

      // 注意事項
      var alertCard = buildAlerts(alerts, data);

      // グラフ
      var monthly = buildMonthlyChart(data, today);
      var byProject = buildProjectProfitChart(data, today, pr);
      var costBd = Calc.costBreakdown(periodExpenses);
      var costItems = Object.keys(costBd).map(function (k) { return { label: k, value: costBd[k] }; });
      var payStatusItems = [
        { label: '入金済み', value: paidGross },
        { label: '未入金', value: unpaidTotal }
      ];

      root.innerHTML =
        '<div class="notice muted mb16"><strong>集計期間：' + pr.label + '</strong>' + (pr.from ? '（' + U.fmtDate(pr.from) + '〜' + U.fmtDate(pr.to) + '）' : '') +
        '　／　受注総額は受注時点の工事金額の合計で、会計上の売上高（計上基準）とは異なります。表示される利益は工事ごとの粗利益であり、会社全体の固定費・税金を含む純利益ではありません。</div>' +
        kpis +
        alertCard +
        '<div class="grid grid-2 mb16">' +
        '<div class="card"><div class="card-head"><h3>月別 受注・原価・粗利益</h3></div><p class="small muted mb8">受注=受注日 / 原価=経費発生日 / 粗利益=完了日。基準が異なります。</p>' + monthly + '</div>' +
        '<div class="card"><div class="card-head"><h3>工事別 粗利益</h3></div>' + byProject + '</div>' +
        '</div>' +
        '<div class="grid grid-2">' +
        '<div class="card"><div class="card-head"><h3>原価内訳（期間内の経費）</h3></div>' + (costItems.length ? App.chart.donut(costItems, { size: 180 }) : '<p class="muted small">期間内の経費がありません。</p>') + '</div>' +
        '<div class="card"><div class="card-head"><h3>入金状況</h3></div>' + (paidGross + unpaidTotal > 0 ? App.chart.donut(payStatusItems, { size: 180 }) : '<p class="muted small">データがありません。</p>') + '</div>' +
        '</div>';

      // アラートのクリック遷移
      U.$$('[data-alert-id]', root).forEach(function (li) {
        li.addEventListener('click', function () { App.navigate('project-detail', { id: li.dataset.alertId }); });
      });
    });
  };

  function buildAlerts(alerts, data) {
    var total = alerts.loss.length + alerts.overrun.length + alerts.overdue.length + alerts.unbilledDone.length;
    if (!total) {
      return '<div class="card mb16"><div class="card-head"><h3>注意事項</h3></div><p class="muted small" style="margin:0">現在、注意が必要な案件はありません。</p></div>';
    }
    function group(title, cls, items, fmt) {
      if (!items.length) return '';
      return '<p class="section-title" style="margin-top:10px">' + title + '（' + items.length + '件）</p><ul class="alert-list">' +
        items.map(function (it) {
          return '<li class="' + cls + '" data-alert-id="' + it.p.id + '"><span>' + U.escapeHtml(it.p.name) + '</span><span style="margin-left:auto">' + fmt(it) + '</span><span class="a-arrow">›</span></li>';
        }).join('') + '</ul>';
    }
    return '<div class="card mb16"><div class="card-head"><h3>注意事項</h3></div>' +
      group('現時点で赤字の案件', 'a-red', alerts.loss, function (it) { return U.yen(it.m.currentProfit); }) +
      group('予定原価を超過している案件', 'a-orange', alerts.overrun, function (it) { return '差額 ' + U.yen(it.m.costVariance); }) +
      group('入金予定日を過ぎている案件', 'a-red', alerts.overdue, function (it) { return '未入金 ' + U.yen(it.m.unpaidGross); }) +
      group('完了済みで未請求の案件', 'a-orange', alerts.unbilledDone, function (it) { return '未請求 ' + U.yen(it.m.unbilled); }) +
      '</div>';
  }

  // 直近6ヶ月の月別チャート
  function buildMonthlyChart(data, today) {
    var months = [];
    var now = new Date();
    for (var i = 5; i >= 0; i--) {
      var dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push(Calc.toDateStr(dt).slice(0, 7));
    }
    var labels = months.map(function (m) { return parseInt(m.slice(5), 10) + '月'; });
    var orders = months.map(function (mo) {
      return data.projects.filter(Calc.isCountedForOrders).reduce(function (s, p) {
        return s + (Calc.toMonthStr(p.orderDate) === mo ? Calc.num(p.contractAmount) : 0);
      }, 0);
    });
    var costs = months.map(function (mo) {
      return data.expenses.reduce(function (s, e) { return s + (Calc.toMonthStr(e.date) === mo ? Calc.num(e.amount) : 0); }, 0);
    });
    var profits = months.map(function (mo) {
      return data.projects.filter(function (p) { return p.status === 'done' && Calc.toMonthStr(p.actualEnd || p.plannedEnd) === mo; })
        .reduce(function (s, p) { return s + App.projectMetricsFor(p, data, today).m.currentProfit; }, 0);
    });
    return App.chart.groupedBar(labels, [
      { name: '受注', color: '#2563EB', values: orders },
      { name: '原価', color: '#EA580C', values: costs },
      { name: '粗利益', color: '#16A34A', values: profits }
    ], { height: 240 });
  }

  function buildProjectProfitChart(data, today, pr) {
    var items = data.projects.filter(Calc.isCountedForOrders)
      .filter(function (p) { return (!pr.from && !pr.to) || Calc.inRange(p.orderDate, pr.from, pr.to) || p.status === 'in_progress'; })
      .map(function (p) { return { label: p.name, value: App.projectMetricsFor(p, data, today).m.currentProfit }; });
    items.sort(function (a, b) { return b.value - a.value; });
    items = items.slice(0, 8);
    if (!items.length) return '<p class="muted small">対象の案件がありません。</p>';
    return App.chart.hBar(items, { labelW: 130 });
  }

  /* ===================== 月別レポート ===================== */
  App.renderReports = function (root) {
    return Storage.loadAll().then(function (data) {
      var today = U.today();
      var period = App.state.period;
      var pr = U.resolvePeriod(period);

      U.$('#topbar-actions').innerHTML =
        '<button class="btn btn-outline btn-sm no-print" id="rep-csv">CSV出力</button>' +
        '<button class="btn btn-outline btn-sm no-print" id="rep-print">印刷/PDF</button>';

      function compute() {
        pr = U.resolvePeriod(App.state.period);
        var counted = data.projects.filter(Calc.isCountedForOrders);
        // 受注金額（受注日ベース）
        var orderTotal = counted.filter(function (p) { return inP(p.orderDate); }).reduce(function (s, p) { return s + Calc.num(p.contractAmount); }, 0);
        // 実際原価（経費発生日ベース）
        var periodExp = data.expenses.filter(function (e) { return inP(e.date); });
        var costTotal = Calc.actualCostTotal(periodExp);
        // 完了工事の粗利益（完了日ベース）
        var doneP = counted.filter(function (p) { return p.status === 'done' && inP(p.actualEnd || p.plannedEnd); });
        var doneProfit = 0, doneContract = 0, ranking = [];
        doneP.forEach(function (p) {
          var m = App.projectMetricsFor(p, data, today).m;
          doneProfit += m.currentProfit; doneContract += Calc.num(p.contractAmount);
          ranking.push({ name: p.name, profit: m.currentProfit, rate: m.currentProfitRate });
        });
        ranking.sort(function (a, b) { return b.profit - a.profit; });
        // 請求・入金
        var billed = Calc.billedGross(data.invoices.filter(function (i) { return inP(i.date); }));
        var paid = Calc.paidGross(data.payments.filter(function (p) { return inP(p.date); }));
        var unpaidNow = counted.reduce(function (s, p) { return s + App.projectMetricsFor(p, data, today).m.unpaidGross; }, 0);
        // 経費区分別
        var bd = Calc.costBreakdown(periodExp);
        return { orderTotal: orderTotal, costTotal: costTotal, doneProfit: doneProfit, doneContract: doneContract, doneRate: Calc.profitRate(doneProfit, doneContract), ranking: ranking, doneCount: doneP.length, billed: billed, paid: paid, unpaidNow: unpaidNow, bd: bd, periodExp: periodExp };
        function inP(d) { return (!pr.from && !pr.to) || Calc.inRange(d, pr.from, pr.to); }
      }

      function draw() {
        pr = U.resolvePeriod(App.state.period);
        var c = compute();
        var bdRows = Object.keys(c.bd).length ? Object.keys(c.bd).map(function (k) {
          return '<div class="row-split"><span class="k">' + U.escapeHtml(k) + '</span><span class="v">' + U.yen(c.bd[k]) + '</span></div>';
        }).join('') : '<p class="muted small">期間内の経費はありません。</p>';
        var rankRows = c.ranking.length ? '<div class="table-wrap"><table class="data"><thead><tr><th>順位</th><th>工事名</th><th class="num">粗利益</th><th class="num">粗利益率</th></tr></thead><tbody>' +
          c.ranking.map(function (r, i) { return '<tr><td>' + (i + 1) + '</td><td>' + U.escapeHtml(r.name) + '</td><td class="num ' + U.profitClass(r.profit) + '">' + U.yen(r.profit) + '</td><td class="num">' + U.pct(r.rate) + '</td></tr>'; }).join('') +
          '</tbody></table></div>' : '<p class="muted small">期間内に完了した工事はありません。</p>';

        root.innerHTML =
          '<div class="print-only print-title">月別レポート</div>' +
          '<div class="toolbar no-print">' + periodSelector(App.state.period) + '</div>' +
          '<div class="notice muted mb16"><strong>集計期間：' + pr.label + '</strong>' + (pr.from ? '（' + U.fmtDate(pr.from) + ' 〜 ' + U.fmtDate(pr.to) + '）' : '（全期間）') + '</div>' +

          '<div class="card mb16"><div class="card-head"><h3>① 期間内に完了した工事の採算（完了日ベース）</h3></div>' +
          '<div class="grid grid-3 mb16">' +
          miniKpi('完了工事数', c.doneCount + '件') +
          miniKpi('完了工事の粗利益', U.yen(c.doneProfit), c.doneProfit < 0 ? 'val-red' : 'val-green') +
          miniKpi('粗利益率', U.pct(c.doneRate)) + '</div>' +
          '<p class="section-title">工事別 粗利益ランキング</p>' + rankRows + '</div>' +

          '<div class="card mb16"><div class="card-head"><h3>② 期間内の発生・入出金（各基準）</h3></div>' +
          '<div class="row-split"><span class="k">受注金額（受注日ベース・税抜）</span><span class="v">' + U.yen(c.orderTotal) + '</span></div>' +
          '<div class="row-split"><span class="k">実際原価（経費発生日ベース・税抜）</span><span class="v">' + U.yen(c.costTotal) + '</span></div>' +
          '<div class="row-split"><span class="k">請求金額（請求日ベース・税込）</span><span class="v">' + U.yen(c.billed) + '</span></div>' +
          '<div class="row-split"><span class="k">入金金額（入金日ベース・税込）</span><span class="v">' + U.yen(c.paid) + '</span></div>' +
          '<div class="row-split"><span class="k">未入金金額（全期間・現時点・税込）</span><span class="v ' + (c.unpaidNow > 0 ? 'val-orange' : '') + '">' + U.yen(c.unpaidNow) + '</span></div>' +
          '<p class="small muted mt16">※ 受注・原価・請求・入金・完了はそれぞれ集計基準（日付）が異なります。当月受注金額から当月発生経費を単純に差し引いた額は、当月の確定粗利益ではありません。完了工事の採算（①）と期間内の発生額（②）は分けて表示しています。</p>' +
          '</div>' +

          '<div class="card"><div class="card-head"><h3>経費区分別集計（期間内・発生日ベース）</h3></div>' + bdRows + '</div>' +

          '<div class="print-only small" style="margin-top:14px;color:#666">本レポートは工事ごとの採算把握を補助するものであり、会計・税務上の確定値ではありません。／ かんたん工事管理</div>';

        bindPeriodSelector(draw);
      }
      draw();

      U.$('#rep-csv').addEventListener('click', function () { App.exportReportCSV(compute(), U.resolvePeriod(App.state.period)); });
      U.$('#rep-print').addEventListener('click', function () { window.print(); });
    });
  };

  /* ===================== 期間セレクタ ===================== */
  function periodSelector(period) {
    var presets = [['this_month', '今月'], ['last_month', '先月'], ['this_year', '今年'], ['all', '全期間'], ['custom', '任意']];
    return '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">' +
      '<select id="period-preset" class="btn-sm" style="padding:7px 10px;border:1px solid var(--gray-300);border-radius:8px">' +
      presets.map(function (p) { return '<option value="' + p[0] + '"' + (period.preset === p[0] ? ' selected' : '') + '>' + p[1] + '</option>'; }).join('') +
      '</select>' +
      '<span id="period-custom" class="' + (period.preset === 'custom' ? '' : 'hidden') + '" style="display:inline-flex;gap:4px;align-items:center">' +
      '<input type="date" id="period-from" value="' + (period.from || '') + '" style="padding:6px;border:1px solid var(--gray-300);border-radius:6px">〜' +
      '<input type="date" id="period-to" value="' + (period.to || '') + '" style="padding:6px;border:1px solid var(--gray-300);border-radius:6px"></span>' +
      '</div>';
  }
  function bindPeriodSelector(onChange) {
    var sel = U.$('#period-preset'); if (!sel) return;
    sel.addEventListener('change', function () {
      App.state.period.preset = sel.value;
      var cust = U.$('#period-custom');
      if (cust) cust.classList.toggle('hidden', sel.value !== 'custom');
      if (sel.value !== 'custom') onChange();
    });
    ['period-from', 'period-to'].forEach(function (id) {
      var el = U.$('#' + id); if (!el) return;
      el.addEventListener('change', function () {
        App.state.period.from = U.$('#period-from').value;
        App.state.period.to = U.$('#period-to').value;
        if (App.state.period.from && App.state.period.to) onChange();
      });
    });
  }

  /* ===================== バックアップ・復元 ===================== */
  function download(filename, content, mime) {
    var blob = new Blob([content], { type: mime || 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 100);
  }
  App.download = download;

  App.doBackup = function () {
    Storage.exportBackup().then(function (backup) {
      var stamp = Calc.toDateStr(new Date()).replace(/-/g, '') + '_' + new Date().toTimeString().slice(0, 5).replace(':', '');
      download('kantan-koji-backup_' + stamp + '.json', JSON.stringify(backup, null, 2), 'application/json');
      var now = Calc.toDateStr(new Date()) + ' ' + new Date().toTimeString().slice(0, 5);
      Storage.setSetting('lastBackup', now).then(function () {
        App.toast('バックアップを保存しました', 'success');
        App.checkBackupReminder();
        if (App.state.view === 'settings') App.navigate('settings');
      });
    });
  };

  App.handleRestoreFile = function (e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var obj;
      try { obj = JSON.parse(reader.result); }
      catch (err) { App.toast('JSONとして読み取れませんでした', 'error', 4000); e.target.value = ''; return; }
      try { Storage.validateBackup(obj); }
      catch (err) { App.toast('復元できません: ' + err.message, 'error', 5000); e.target.value = ''; return; }
      var d = obj.data;
      var summary = '形式: ' + (obj._format || '不明') + ' / バージョン: ' + (obj._version || '不明') + '<br>' +
        '工事案件 ' + (d.projects || []).length + '件 ／ 経費 ' + (d.expenses || []).length + '件 ／ 顧客 ' + (d.customers || []).length + '件 ／ 請求 ' + (d.invoices || []).length + '件 ／ 入金 ' + (d.payments || []).length + '件';
      App.confirm('バックアップから復元',
        summary + '<br><br><strong style="color:var(--red)">現在のデータはすべて上書きされます。</strong>続行する前に、念のため現在のデータのバックアップを取ることをおすすめします。復元しますか？',
        function () {
          Storage.restoreBackup(obj).then(function () {
            App.state.settings = null;
            App.toast('復元しました', 'success');
            App.updateBadges();
            App.navigate('dashboard');
          }).catch(function (err) { App.toast('復元に失敗しました: ' + err.message, 'error', 5000); });
        }, { danger: true, yesLabel: '上書きして復元' });
      e.target.value = '';
    };
    reader.readAsText(file, 'utf-8');
  };

  /* ===================== CSV出力 ===================== */
  App.exportCSV = function (kind) {
    Storage.loadAll().then(function (data) {
      var custMap = {}; data.customers.forEach(function (c) { custMap[c.id] = c.name; });
      var pjMap = {}; data.projects.forEach(function (p) { pjMap[p.id] = p; });
      var invMap = {}; data.invoices.forEach(function (i) { invMap[i.id] = i; });
      var headers, rows, name;
      var today = U.today();

      if (kind === 'projects') {
        name = '工事案件';
        headers = ['工事番号', '工事名', '顧客名', '現場住所', '工事種別', '担当者', '受注日', '着工予定日', '完了予定日', '実際完了日', 'ステータス', '受注金額(税抜)', '消費税率', '予定原価合計', '実際原価', '現時点粗利益', '粗利益率(%)', '原価差額', '備考'];
        rows = data.projects.map(function (p) {
          var m = App.projectMetricsFor(p, data, today).m;
          return [p.projectNo, p.name, custMap[p.customerId] || '', p.siteAddress, p.projectType, p.staff, p.orderDate, p.plannedStart, p.plannedEnd, p.actualEnd, App.STATUS[p.status] ? App.STATUS[p.status].label : p.status, p.contractAmount, p.taxRate, m.plannedCost, m.actualCost, m.currentProfit, m.currentProfitRate == null ? '算出不可' : (Math.round(m.currentProfitRate * 10) / 10), m.costVariance, p.note];
        });
      } else if (kind === 'expenses') {
        name = '経費';
        headers = ['工事番号', '工事名', '発生日', '経費区分', '品名・内容', '数量', '単位', '単価', '金額(税抜)', '支払先', '支払状況', '備考'];
        rows = data.expenses.map(function (e) {
          var p = pjMap[e.projectId] || {};
          return [p.projectNo || '', p.name || '', e.date, e.category, e.name, e.qty, e.unit, e.unitPrice, e.amount, e.payee, e.payStatus === 'paid' ? '支払済' : '未払', e.note];
        });
      } else if (kind === 'customers') {
        name = '顧客';
        headers = ['顧客名・会社名', '担当者名', '電話番号', 'メールアドレス', '郵便番号', '住所', '工事件数', '受注総額(税抜)', '備考'];
        rows = data.customers.map(function (c) {
          var pjs = data.projects.filter(function (p) { return p.customerId === c.id; });
          var total = pjs.filter(Calc.isCountedForOrders).reduce(function (s, p) { return s + Calc.num(p.contractAmount); }, 0);
          return [c.name, c.contact, c.tel, c.email, c.zip, c.address, pjs.length, total, c.note];
        });
      } else if (kind === 'billing') {
        name = '請求入金';
        headers = ['工事番号', '工事名', '請求番号', '請求日', '請求額(税抜)', '消費税', '請求額(税込)', '入金予定日', '入金済み(税込)', '残額(税込)', '入金状況'];
        rows = data.invoices.map(function (inv) {
          var p = pjMap[inv.projectId] || {};
          var pays = data.payments.filter(function (x) { return x.invoiceId === inv.id; });
          var paid = Calc.paidGross(pays);
          var remain = Calc.num(inv.gross) - paid;
          var st = remain <= 0.5 ? '入金済' : paid > 0 ? '一部入金' : (inv.dueDate && inv.dueDate < today ? '期限超過' : '未入金');
          return [p.projectNo || '', p.name || '', inv.invoiceNo, inv.date, inv.net, inv.taxAmount, inv.gross, inv.dueDate, paid, remain, st];
        });
      }
      var csv = Storage.toCSV(headers, rows);
      var stamp = Calc.toDateStr(new Date()).replace(/-/g, '');
      download('kantan-koji_' + name + '_' + stamp + '.csv', csv, 'text/csv;charset=utf-8');
      App.toast(name + 'CSVを出力しました', 'success');
    });
  };

  App.exportReportCSV = function (c, pr) {
    var headers = ['項目', '集計基準', '金額/件数'];
    var rows = [
      ['集計期間', '', pr.label + (pr.from ? '(' + pr.from + '〜' + pr.to + ')' : '')],
      ['完了工事数', '完了日ベース', c.doneCount],
      ['完了工事の粗利益', '完了日ベース・税抜', c.doneProfit],
      ['粗利益率(%)', '完了日ベース', c.doneRate == null ? '算出不可' : Math.round(c.doneRate * 10) / 10],
      ['受注金額', '受注日ベース・税抜', c.orderTotal],
      ['実際原価', '経費発生日ベース・税抜', c.costTotal],
      ['請求金額', '請求日ベース・税込', c.billed],
      ['入金金額', '入金日ベース・税込', c.paid],
      ['未入金金額', '現時点・税込', c.unpaidNow]
    ];
    Object.keys(c.bd).forEach(function (k) { rows.push(['経費区分:' + k, '経費発生日ベース・税抜', c.bd[k]]); });
    c.ranking.forEach(function (r, i) { rows.push(['粗利益ランキング' + (i + 1), '完了日ベース', r.name + ' / ' + r.profit]); });
    var csv = Storage.toCSV(headers, rows);
    App.download('kantan-koji_月別レポート_' + Calc.toDateStr(new Date()).replace(/-/g, '') + '.csv', csv, 'text/csv;charset=utf-8');
    App.toast('レポートCSVを出力しました', 'success');
  };

  /* ---- ヘルパ ---- */
  function kpi(label, val, cls, sub) { return '<div class="kpi ' + (cls || '') + '"><div class="kpi-label">' + U.escapeHtml(label) + '</div><div class="kpi-value">' + val + '</div>' + (sub ? '<div class="kpi-sub">' + U.escapeHtml(sub) + '</div>' : '') + '</div>'; }
  function miniKpi(label, val, cls) { return '<div class="kpi"><div class="kpi-label">' + U.escapeHtml(label) + '</div><div class="kpi-value ' + (cls || '') + '" style="font-size:20px">' + val + '</div></div>'; }
})();
