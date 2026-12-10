/*
 * projects.js
 * 工事案件管理: 一覧(検索/絞り込み/並び替え)・登録/編集・複製・削除・詳細画面。
 */
var App = window.App = window.App || {};

(function () {
  'use strict';
  var U = App.util;

  // 案件1件の集計（関連データを束ねる）
  function metricsFor(p, data, today) {
    var exp = data.expenses.filter(function (e) { return e.projectId === p.id; });
    var inv = data.invoices.filter(function (i) { return i.projectId === p.id; });
    var invIds = inv.map(function (i) { return i.id; });
    var pay = data.payments.filter(function (pm) { return invIds.indexOf(pm.invoiceId) >= 0; });
    return { exp: exp, inv: inv, pay: pay, m: Calc.projectMetrics(p, exp, inv, pay, today) };
  }
  App.projectMetricsFor = metricsFor;

  /* ===================== 一覧 ===================== */
  App.renderProjects = function (root) {
    return Promise.all([Storage.loadAll(), App.getSettings()]).then(function (arr) {
      var data = arr[0], settings = arr[1];
      var today = U.today();
      U.$('#topbar-actions').innerHTML = '<button class="btn btn-primary btn-sm" id="pj-new">＋ 新規登録</button>';
      U.$('#pj-new').addEventListener('click', function () { App.navigate('project-form', {}); });

      var state = App._pjFilter || { kw: '', status: '', type: '', cust: '', sort: 'date_desc' };
      App._pjFilter = state;

      root.innerHTML =
        '<div class="toolbar">' +
        '<input class="search" id="pf-kw" placeholder="工事名・工事番号・現場で検索" value="' + U.escapeHtml(state.kw) + '">' +
        '<select id="pf-status"><option value="">全ステータス</option>' + statusOpts(state.status) + '</select>' +
        '<select id="pf-type"><option value="">全工事種別</option>' + settings.projectTypes.map(function (t) { return '<option' + (state.type === t ? ' selected' : '') + '>' + U.escapeHtml(t) + '</option>'; }).join('') + '</select>' +
        '<select id="pf-cust"><option value="">全顧客</option>' + data.customers.map(function (c) { return '<option value="' + c.id + '"' + (state.cust === c.id ? ' selected' : '') + '>' + U.escapeHtml(c.name) + '</option>'; }).join('') + '</select>' +
        '<select id="pf-sort">' +
        opt('date_desc', '受注日が新しい順', state.sort) + opt('date_asc', '受注日が古い順', state.sort) +
        opt('profit_desc', '利益が高い順', state.sort) + opt('profit_asc', '利益が低い順', state.sort) + '</select>' +
        '</div><div id="pj-list-area"></div>';

      ['pf-kw', 'pf-status', 'pf-type', 'pf-cust', 'pf-sort'].forEach(function (id) {
        var el = U.$('#' + id);
        el.addEventListener(id === 'pf-kw' ? 'input' : 'change', function () {
          state.kw = U.$('#pf-kw').value.trim();
          state.status = U.$('#pf-status').value;
          state.type = U.$('#pf-type').value;
          state.cust = U.$('#pf-cust').value;
          state.sort = U.$('#pf-sort').value;
          draw();
        });
      });
      draw();

      function draw() {
        var list = data.projects.filter(function (p) {
          if (state.status && p.status !== state.status) return false;
          if (state.type && p.projectType !== state.type) return false;
          if (state.cust && p.customerId !== state.cust) return false;
          if (state.kw) {
            var hay = [p.name, p.projectNo, p.siteAddress, App.customerName(p.customerId, data.customers)].join(' ');
            if (hay.indexOf(state.kw) < 0) return false;
          }
          return true;
        });
        list.forEach(function (p) { p._mm = metricsFor(p, data, today).m; });
        list.sort(function (a, b) {
          switch (state.sort) {
            case 'date_asc': return (a.orderDate || '').localeCompare(b.orderDate || '');
            case 'profit_desc': return b._mm.currentProfit - a._mm.currentProfit;
            case 'profit_asc': return a._mm.currentProfit - b._mm.currentProfit;
            default: return (b.orderDate || '').localeCompare(a.orderDate || '');
          }
        });

        var area = U.$('#pj-list-area');
        if (!list.length) {
          area.innerHTML = App.emptyState('該当する工事案件がありません', data.projects.length ? '検索条件を変えてみてください。' : '右上の「新規登録」から最初の案件を登録しましょう。');
          return;
        }
        var rows = list.map(function (p) {
          var m = p._mm;
          var profitLabel = p.status === 'in_progress' || p.status === 'ordered' ? '現時点' : '';
          return '<tr class="clickable" data-id="' + p.id + '">' +
            '<td><div style="font-weight:600">' + U.escapeHtml(p.name) + '</div><div class="small muted">' + U.escapeHtml(p.projectNo) + ' / ' + U.escapeHtml(App.customerName(p.customerId, data.customers)) + '</div></td>' +
            '<td>' + U.statusBadge(p.status) + '</td>' +
            '<td class="num">' + U.yen(p.contractAmount) + '</td>' +
            '<td class="num">' + U.yen(m.actualCost) + (m.isOverrun ? ' <span class="badge badge-red" style="padding:1px 5px"><span class="badge-mark">!</span>超過</span>' : '') + '</td>' +
            '<td class="num ' + U.profitClass(m.currentProfit) + '">' + U.yen(m.currentProfit) + '<div class="small muted">' + profitLabel + ' ' + U.pct(m.currentProfitRate) + '</div></td>' +
            '<td>' + U.paymentBadge(m.paymentStatus) + '</td></tr>';
        }).join('');
        area.innerHTML = '<div class="card" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
          '<th>工事名 / 顧客</th><th>ステータス</th><th class="num">受注金額</th><th class="num">実際原価</th><th class="num">粗利益</th><th>入金</th>' +
          '</tr></thead><tbody>' + rows + '</tbody></table></div></div>' +
          '<p class="small muted mt16">※ 受注金額は税抜。見積中・中止の案件は受注集計から除外されます。利益は会社全体の純利益ではなく工事ごとの粗利益です。</p>';
        U.$$('tr[data-id]', area).forEach(function (tr) {
          tr.addEventListener('click', function () { App.navigate('project-detail', { id: tr.dataset.id }); });
        });
      }
    });
  };

  /* ===================== 登録・編集フォーム ===================== */
  App.renderProjectForm = function (root, params) {
    var id = params && params.id;
    return Promise.all([App.getSettings(), id ? Storage.get('projects', id) : Promise.resolve(null)]).then(function (arr) {
      var settings = arr[0], p = arr[1] || {};
      var isEdit = !!(p && p.id);
      return App.customerOptions(p.customerId).then(function (custOpts) {
        U.$('#view-title').textContent = isEdit ? '工事案件の編集' : '工事案件の登録';
        U.$('#topbar-actions').innerHTML = '';
        var taxRate = p.taxRate != null ? p.taxRate : settings.defaultTaxRate;
        root.innerHTML =
          '<div class="card">' +
          '<div class="form-grid">' +
          App.html.field('工事番号', '<input id="f-no" value="' + U.escapeHtml(p.projectNo || '') + '" ' + (isEdit ? '' : 'placeholder="保存時に自動発行" readonly') + ' style="background:var(--gray-100)">', '自動発行') +
          App.html.field('工事名 <span class="req">必須</span>', '<input id="f-name" value="' + U.escapeHtml(p.name || '') + '">') +
          App.html.field('顧客名', '<select id="f-cust">' + custOpts + '</select>') +
          App.html.field('現場住所', '<input id="f-site" value="' + U.escapeHtml(p.siteAddress || '') + '">') +
          App.html.field('工事種別', '<select id="f-type">' + settings.projectTypes.map(function (t) { return '<option' + (p.projectType === t ? ' selected' : '') + '>' + U.escapeHtml(t) + '</option>'; }).join('') + '</select>') +
          App.html.field('担当者', '<input id="f-staff" value="' + U.escapeHtml(p.staff || settings.staffName || '') + '">') +
          App.html.field('受注日', '<input id="f-order" type="date" value="' + (p.orderDate || U.today()) + '">') +
          App.html.field('工事ステータス', '<select id="f-status">' + statusOpts(p.status || 'ordered') + '</select>') +
          App.html.field('着工予定日', '<input id="f-start" type="date" value="' + (p.plannedStart || '') + '">') +
          App.html.field('完了予定日', '<input id="f-end" type="date" value="' + (p.plannedEnd || '') + '">') +
          App.html.field('実際の完了日', '<input id="f-actual" type="date" value="' + (p.actualEnd || '') + '">', '完了時に入力') +
          App.html.field('消費税率（％）', '<input id="f-tax" type="number" min="0" max="30" step="0.1" value="' + taxRate + '">') +
          App.html.field('受注金額（税抜）<span class="req">必須</span>', '<input id="f-amount" type="number" min="0" step="1" inputmode="numeric" value="' + (p.contractAmount != null ? p.contractAmount : '') + '">') +
          '<div class="field"><label>税込受注金額（参考）</label><div class="form-readout" id="f-gross">—</div></div>' +
          '</div>' +
          '<p class="section-title mt16">予定原価（税抜）</p>' +
          '<div class="form-grid">' +
          App.html.field('予定材料費', '<input id="f-mat" type="number" min="0" step="1" inputmode="numeric" value="' + (p.plannedMaterial != null ? p.plannedMaterial : '') + '">') +
          App.html.field('予定労務費', '<input id="f-lab" type="number" min="0" step="1" inputmode="numeric" value="' + (p.plannedLabor != null ? p.plannedLabor : '') + '">') +
          App.html.field('予定外注費', '<input id="f-sub" type="number" min="0" step="1" inputmode="numeric" value="' + (p.plannedSubcontract != null ? p.plannedSubcontract : '') + '">') +
          App.html.field('予定その他経費', '<input id="f-oth" type="number" min="0" step="1" inputmode="numeric" value="' + (p.plannedOther != null ? p.plannedOther : '') + '">') +
          '</div>' +
          '<div class="notice muted mt16" id="f-preview">予定原価合計・予定粗利益はここに表示されます。</div>' +
          App.html.field('備考', '<textarea id="f-note">' + U.escapeHtml(p.note || '') + '</textarea>') +
          '<div class="mt16" style="display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap">' +
          '<button class="btn btn-outline" id="f-cancel">キャンセル</button>' +
          '<button class="btn btn-primary" id="f-save">' + (isEdit ? '更新する' : '登録する') + '</button>' +
          '</div></div>';

        function recalc() {
          var amount = Calc.num(U.$('#f-amount').value);
          var tax = Calc.num(U.$('#f-tax').value);
          U.$('#f-gross').textContent = U.yen(Calc.grossAmount(amount, tax, settings.taxRounding));
          var planned = Calc.num(U.$('#f-mat').value) + Calc.num(U.$('#f-lab').value) + Calc.num(U.$('#f-sub').value) + Calc.num(U.$('#f-oth').value);
          var profit = amount - planned;
          var rate = Calc.profitRate(profit, amount);
          U.$('#f-preview').innerHTML = '予定原価合計 <strong>' + U.yen(planned) + '</strong> ／ 予定粗利益 <strong class="' + U.profitClass(profit) + '">' + U.yen(profit) + '</strong>（粗利益率 ' + U.pct(rate) + '）';
        }
        ['f-amount', 'f-tax', 'f-mat', 'f-lab', 'f-sub', 'f-oth'].forEach(function (i) { U.$('#' + i).addEventListener('input', recalc); });
        recalc();

        U.$('#f-cancel').addEventListener('click', function () { App.navigate(isEdit ? 'project-detail' : 'projects', isEdit ? { id: p.id } : {}); });
        U.$('#f-save').addEventListener('click', function () { saveProject(p, isEdit, settings); });
      });
    });
  };

  function saveProject(p, isEdit, settings) {
    var name = U.$('#f-name').value.trim();
    if (!name) { App.toast('工事名を入力してください', 'warn'); U.$('#f-name').focus(); return; }
    var amount = U.$('#f-amount').value;
    if (amount === '' || Calc.num(amount) < 0) { App.toast('受注金額（税抜）を0以上で入力してください', 'warn'); U.$('#f-amount').focus(); return; }
    var order = U.$('#f-order').value, start = U.$('#f-start').value, end = U.$('#f-end').value, actual = U.$('#f-actual').value;
    // 日付整合性の軽いチェック（警告のみ）
    if (start && end && start > end) { App.toast('完了予定日は着工予定日より後にしてください', 'warn'); return; }

    function finalize(no) {
      var obj = {
        id: p.id || Storage.newId('pj'),
        demo: p.demo || false,
        projectNo: no,
        name: name,
        customerId: U.$('#f-cust').value || '',
        siteAddress: U.$('#f-site').value.trim(),
        projectType: U.$('#f-type').value,
        staff: U.$('#f-staff').value.trim(),
        orderDate: order,
        plannedStart: start,
        plannedEnd: end,
        actualEnd: actual,
        contractAmount: Calc.num(amount),
        taxRate: Calc.num(U.$('#f-tax').value),
        plannedMaterial: Calc.num(U.$('#f-mat').value),
        plannedLabor: Calc.num(U.$('#f-lab').value),
        plannedSubcontract: Calc.num(U.$('#f-sub').value),
        plannedOther: Calc.num(U.$('#f-oth').value),
        status: U.$('#f-status').value,
        note: U.$('#f-note').value.trim(),
        createdAt: p.createdAt || new Date().toISOString()
      };
      Storage.put('projects', obj).then(function () {
        App.updateBadges();
        App.toast(isEdit ? '更新しました' : '登録しました', 'success');
        App.navigate('project-detail', { id: obj.id });
      });
    }
    if (p.projectNo) finalize(p.projectNo);
    else Storage.nextProjectNo().then(finalize);
  }

  /* ===================== 詳細画面 ===================== */
  App.renderProjectDetail = function (root, params) {
    var id = params && params.id;
    return Storage.loadAll().then(function (data) {
      var p = data.projects.filter(function (x) { return x.id === id; })[0];
      if (!p) { root.innerHTML = App.emptyState('案件が見つかりません', ''); return; }
      var today = U.today();
      var r = metricsFor(p, data, today), m = r.m;
      var isProgress = p.status === 'in_progress' || p.status === 'ordered';

      U.$('#view-title').textContent = p.name;
      U.$('#topbar-actions').innerHTML =
        '<button class="btn btn-outline btn-sm" id="d-back">← 一覧</button>' +
        '<button class="btn btn-outline btn-sm" id="d-edit">編集</button>';
      U.$('#d-back').addEventListener('click', function () { App.navigate('projects'); });
      U.$('#d-edit').addEventListener('click', function () { App.navigate('project-form', { id: p.id }); });

      // 原価内訳
      var bd = Calc.costBreakdown(r.exp);
      var bdItems = Object.keys(bd).map(function (k) { return { label: k, value: bd[k] }; });
      // 予定vs実際グラフ
      var compare = App.chart.groupedBar(['予定原価', '実際原価'], [
        { name: '金額', color: '#2563EB', values: [m.plannedCost, m.actualCost] }
      ], { height: 200 });

      var warnBanner = '';
      if (m.isOverrun) warnBanner += '<div class="notice warn mb16"><strong>予定原価を超過しています。</strong> 原価差額 ' + U.yen(m.costVariance) + '（消化率 ' + U.pct(m.costConsumptionRate) + '）</div>';
      if (m.isLoss) warnBanner += '<div class="notice mb16" style="background:var(--red-bg);border-color:#fecaca;color:#991b1b"><strong>現時点で赤字です。</strong> 受注金額より実際原価が大きくなっています。</div>';
      if (p.status === 'done' && m.paymentStatus === 'unbilled') warnBanner += '<div class="notice warn mb16">完了していますが、まだ請求が登録されていません。請求漏れにご注意ください。</div>';

      root.innerHTML =
        warnBanner +
        '<div class="card mb16"><div class="card-head"><h2>基本情報</h2><span class="spacer"></span>' + U.statusBadge(p.status) + '</div>' +
        '<div class="detail-grid">' +
        dkv('工事番号', p.projectNo) + dkv('顧客', App.customerName(p.customerId, data.customers)) +
        dkv('工事種別', p.projectType) + dkv('担当者', p.staff) +
        dkv('現場住所', p.siteAddress) +
        dkv('受注日', U.fmtDate(p.orderDate)) + dkv('着工予定', U.fmtDate(p.plannedStart)) +
        dkv('完了予定', U.fmtDate(p.plannedEnd)) + dkv('実際完了', U.fmtDate(p.actualEnd)) +
        '</div>' + (p.note ? '<div class="notice muted mt16">' + U.escapeHtml(p.note) + '</div>' : '') + '</div>' +

        '<div class="grid grid-kpi mb16">' +
        kpi('受注金額（税抜）', U.yen(p.contractAmount), 'is-navy') +
        kpi('予定原価', U.yen(m.plannedCost)) +
        kpi('実際原価', U.yen(m.actualCost), m.isOverrun ? 'is-red' : '') +
        kpi('予定粗利益', U.yen(m.plannedProfit), '', U.pct(m.plannedProfitRate)) +
        kpi((isProgress ? '現時点' : '') + '粗利益', U.yen(m.currentProfit), m.currentProfit < 0 ? 'is-red' : 'is-green', U.pct(m.currentProfitRate)) +
        kpi('原価差額', U.yen(m.costVariance), m.costVariance > 0 ? 'is-orange' : '', '消化率 ' + U.pct(m.costConsumptionRate)) +
        '</div>' +
        (isProgress ? '<p class="small muted mb16">※ 施工中・受注済みの案件は今後発生する原価が含まれないため「現時点粗利益」です。確定した利益ではありません。完了後、未登録の経費がないかご確認ください。</p>' : '') +

        '<div class="grid grid-2 mb16">' +
        '<div class="card"><div class="card-head"><h3>予定原価 vs 実際原価</h3></div>' + compare + '</div>' +
        '<div class="card"><div class="card-head"><h3>原価内訳</h3></div>' + (bdItems.length ? App.chart.donut(bdItems, { size: 170 }) : '<p class="muted small">経費が未登録です。</p>') + '</div>' +
        '</div>' +

        '<div class="card mb16"><div class="card-head"><h3>経費一覧</h3><span class="spacer"></span><button class="btn btn-primary btn-sm" id="d-add-exp">＋ 経費を追加</button></div>' +
        App.expenseTable(r.exp, false) + '</div>' +

        '<div class="card"><div class="card-head"><h3>請求・入金</h3><span class="spacer"></span>' +
        '<button class="btn btn-outline btn-sm" id="d-add-inv">＋ 請求登録</button></div>' +
        App.billingSummary(r.inv, r.pay, p) + '</div>';

      U.$('#d-add-exp').addEventListener('click', function () { App.openExpenseForm(p.id, null, function () { App.navigate('project-detail', { id: p.id }); }); });
      U.$('#d-add-inv').addEventListener('click', function () { App.openInvoiceForm(p, null, function () { App.navigate('project-detail', { id: p.id }); }); });

      // 経費行クリック→編集、請求行クリック→入金
      App.bindExpenseRows(root, p.id, function () { App.navigate('project-detail', { id: p.id }); });
      App.bindBillingRows(root, p, function () { App.navigate('project-detail', { id: p.id }); });

      // 削除・複製操作メニュー
      root.insertAdjacentHTML('beforeend',
        '<div class="mt16" style="display:flex;gap:10px;flex-wrap:wrap">' +
        '<button class="btn btn-outline btn-sm" id="d-dup">この案件を複製</button>' +
        '<button class="btn btn-danger btn-sm" id="d-del">この案件を削除</button></div>');
      U.$('#d-dup').addEventListener('click', function () { duplicate(p); });
      U.$('#d-del').addEventListener('click', function () { removeProject(p, r); });
    });
  };

  function duplicate(p) {
    Storage.nextProjectNo().then(function (no) {
      var copy = Object.assign({}, p, {
        id: Storage.newId('pj'), projectNo: no, name: p.name + '（複製）',
        status: 'estimating', actualEnd: '', demo: false, createdAt: new Date().toISOString()
      });
      Storage.put('projects', copy).then(function () {
        App.toast('複製しました（経費・請求はコピーされません）', 'success', 3200);
        App.navigate('project-detail', { id: copy.id });
      });
    });
  }

  function removeProject(p, r) {
    var extra = (r.exp.length || r.inv.length) ? '<br>関連する経費' + r.exp.length + '件・請求' + r.inv.length + '件も削除されます。' : '';
    App.confirm('工事案件の削除', '「' + U.escapeHtml(p.name) + '」を削除しますか？この操作は元に戻せません。' + extra, function () {
      var ops = [Storage.del('projects', p.id)];
      r.exp.forEach(function (e) { ops.push(Storage.del('expenses', e.id)); });
      r.inv.forEach(function (i) { ops.push(Storage.del('invoices', i.id)); });
      r.pay.forEach(function (pm) { ops.push(Storage.del('payments', pm.id)); });
      Promise.all(ops).then(function () {
        App.updateBadges();
        App.toast('削除しました', 'success');
        App.navigate('projects');
      });
    }, { danger: true, yesLabel: '削除する' });
  }

  /* ---- ヘルパ ---- */
  function statusOpts(cur) {
    return Object.keys(App.STATUS).map(function (k) {
      return '<option value="' + k + '"' + (cur === k ? ' selected' : '') + '>' + App.STATUS[k].label + '</option>';
    }).join('');
  }
  function opt(v, l, cur) { return '<option value="' + v + '"' + (cur === v ? ' selected' : '') + '>' + l + '</option>'; }
  function kpi(label, val, cls, sub) {
    return '<div class="kpi ' + (cls || '') + '"><div class="kpi-label">' + U.escapeHtml(label) + '</div><div class="kpi-value">' + val + '</div>' + (sub ? '<div class="kpi-sub">' + sub + '</div>' : '') + '</div>';
  }
  function dkv(k, v) { return '<div><div class="small muted">' + U.escapeHtml(k) + '</div><div style="font-weight:600">' + U.escapeHtml(v || '—') + '</div></div>'; }
  App.statusOptsHtml = statusOpts;
})();
