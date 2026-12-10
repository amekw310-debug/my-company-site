/*
 * expenses.js
 * 原価・経費管理: 工事別の経費一覧・追加・編集・削除、数量×単価自動計算。
 * 原価・経費管理画面（工事選択式）も提供。
 */
var App = window.App = window.App || {};

(function () {
  'use strict';
  var U = App.util;

  /* ===== 経費一覧テーブル（詳細画面・経費画面共用） ===== */
  App.expenseTable = function (expenses, showProject, projectsMap) {
    if (!expenses || !expenses.length) {
      return '<div class="empty-state"><div class="big">経費が登録されていません</div><div class="small muted">「経費を追加」から材料費・外注費などを入力してください。</div></div>';
    }
    var sorted = expenses.slice().sort(function (a, b) { return (b.date || '').localeCompare(a.date || ''); });
    var total = Calc.actualCostTotal(expenses);
    var rows = sorted.map(function (e) {
      return '<tr class="clickable" data-exp="' + e.id + '">' +
        '<td>' + U.fmtDate(e.date) + '</td>' +
        (showProject ? '<td>' + U.escapeHtml((projectsMap && projectsMap[e.projectId]) || '—') + '</td>' : '') +
        '<td><span class="badge badge-gray" style="font-weight:600">' + U.escapeHtml(e.category) + '</span></td>' +
        '<td>' + U.escapeHtml(e.name) + '</td>' +
        '<td class="num">' + (e.qty ? U.fmt(e.qty) + (e.unit || '') : '—') + '</td>' +
        '<td class="num">' + (e.unitPrice ? U.yen(e.unitPrice) : '—') + '</td>' +
        '<td class="num" style="font-weight:600">' + U.yen(e.amount) + '</td>' +
        '<td>' + payChip(e.payStatus) + '</td></tr>';
    }).join('');
    var colspan = showProject ? 6 : 5;
    return '<div class="table-wrap"><table class="data"><thead><tr>' +
      '<th>発生日</th>' + (showProject ? '<th>工事</th>' : '') + '<th>区分</th><th>品名・内容</th><th class="num">数量</th><th class="num">単価</th><th class="num">金額</th><th>支払</th>' +
      '</tr></thead><tbody>' + rows + '</tbody>' +
      '<tfoot><tr><th colspan="' + colspan + '">実際原価合計（税抜）</th><th class="num" style="font-size:15px">' + U.yen(total) + '</th><th></th></tr></tfoot>' +
      '</table></div>';
  };

  function payChip(s) {
    if (s === 'paid') return '<span class="badge badge-green"><span class="badge-mark">✓</span>支払済</span>';
    return '<span class="badge badge-orange"><span class="badge-mark">○</span>未払</span>';
  }

  App.bindExpenseRows = function (root, projectId, onChange) {
    U.$$('tr[data-exp]', root).forEach(function (tr) {
      tr.addEventListener('click', function () {
        Storage.get('expenses', tr.dataset.exp).then(function (e) {
          App.openExpenseForm(e.projectId, e, onChange);
        });
      });
    });
  };

  /* ===== 経費フォーム ===== */
  App.openExpenseForm = function (projectId, exp, onChange) {
    var isEdit = !!exp;
    exp = exp || {};
    App.getSettings().then(function (settings) {
      App.modal({
        title: isEdit ? '経費の編集' : '経費の追加',
        body: '<div class="form-grid">' +
          App.html.field('発生日 <span class="req">必須</span>', '<input id="e-date" type="date" value="' + (exp.date || U.today()) + '">') +
          App.html.field('経費区分', '<select id="e-cat">' + settings.expenseCategories.map(function (c) { return '<option' + (exp.category === c ? ' selected' : '') + '>' + U.escapeHtml(c) + '</option>'; }).join('') + '</select>') +
          '<div class="field full">' + '<label>品名・内容 <span class="req">必須</span></label><input id="e-name" value="' + U.escapeHtml(exp.name || '') + '"></div>' +
          App.html.field('数量', '<input id="e-qty" type="number" min="0" step="0.01" inputmode="decimal" value="' + (exp.qty != null && exp.qty !== '' ? exp.qty : '') + '">') +
          App.html.field('単位', '<select id="e-unit"><option value="">—</option>' + App.EXPENSE_UNITS.map(function (u) { return '<option' + (exp.unit === u ? ' selected' : '') + '>' + u + '</option>'; }).join('') + '</select>') +
          App.html.field('単価（税抜）', '<input id="e-price" type="number" min="0" step="1" inputmode="numeric" value="' + (exp.unitPrice != null && exp.unitPrice !== '' ? exp.unitPrice : '') + '">') +
          App.html.field('金額（税抜）<span class="req">必須</span>', '<input id="e-amount" type="number" min="0" step="1" inputmode="numeric" value="' + (exp.amount != null ? exp.amount : '') + '">', '数量×単価で自動計算') +
          App.html.field('支払先', '<input id="e-payee" value="' + U.escapeHtml(exp.payee || '') + '">') +
          App.html.field('支払状況', '<select id="e-pay">' + optPay(exp.payStatus) + '</select>') +
          '<div class="field full"><label>備考</label><textarea id="e-note">' + U.escapeHtml(exp.note || '') + '</textarea></div>' +
          '</div>' +
          '<p class="small muted mt16">経費はすべて税抜で入力してください。原価・利益は税抜で計算されます。</p>',
        buttons: [
          (isEdit ? { label: '削除', class: 'btn-danger', close: false, onClick: function () { delExp(exp, onChange); } } : { label: 'キャンセル', class: 'btn-outline' }),
          { label: '保存', class: 'btn-primary', close: false, onClick: function () { return saveExp(projectId, exp, isEdit, onChange); } }
        ],
        onOpen: function () {
          var qty = U.$('#e-qty'), price = U.$('#e-price'), amount = U.$('#e-amount');
          var manual = isEdit && (exp.amount != null) && (!exp.qty || !exp.unitPrice);
          function auto() {
            var q = Calc.num(qty.value), pr = Calc.num(price.value);
            if (q > 0 && pr > 0) { amount.value = Math.round(q * pr); manual = false; }
          }
          qty.addEventListener('input', auto);
          price.addEventListener('input', auto);
          amount.addEventListener('input', function () { manual = true; });
        }
      });
    });
  };

  function optPay(cur) {
    return '<option value="unpaid"' + (cur !== 'paid' ? ' selected' : '') + '>未払</option>' +
      '<option value="paid"' + (cur === 'paid' ? ' selected' : '') + '>支払済</option>';
  }

  function saveExp(projectId, exp, isEdit, onChange) {
    var name = U.$('#e-name').value.trim();
    if (!name) { App.toast('品名・内容を入力してください', 'warn'); return false; }
    var amountRaw = U.$('#e-amount').value;
    var qty = U.$('#e-qty').value, price = U.$('#e-price').value;
    var amount;
    if (amountRaw !== '' ) amount = Calc.num(amountRaw);
    else if (qty && price) amount = Math.round(Calc.num(qty) * Calc.num(price));
    else { App.toast('金額、または数量と単価を入力してください', 'warn'); return false; }
    if (amount < 0) { App.toast('金額は0以上で入力してください', 'warn'); return false; }
    var obj = {
      id: exp.id || Storage.newId('exp'),
      demo: exp.demo || false,
      projectId: projectId,
      date: U.$('#e-date').value || U.today(),
      category: U.$('#e-cat').value,
      name: name,
      qty: qty === '' ? '' : Calc.num(qty),
      unit: U.$('#e-unit').value,
      unitPrice: price === '' ? '' : Calc.num(price),
      amount: amount,
      payee: U.$('#e-payee').value.trim(),
      payStatus: U.$('#e-pay').value,
      note: U.$('#e-note').value.trim(),
      createdAt: exp.createdAt || new Date().toISOString()
    };
    Storage.put('expenses', obj).then(function () {
      App.closeModal();
      App.updateBadges();
      App.toast(isEdit ? '更新しました' : '追加しました', 'success');
      if (onChange) onChange();
    });
    return true;
  }

  function delExp(exp, onChange) {
    App.confirm('経費の削除', '「' + U.escapeHtml(exp.name) + '」を削除しますか？', function () {
      Storage.del('expenses', exp.id).then(function () {
        App.closeModal();
        App.updateBadges();
        App.toast('削除しました', 'success');
        if (onChange) onChange();
      });
    }, { danger: true, yesLabel: '削除' });
  }

  /* ===== 原価・経費管理画面（工事を選んで管理） ===== */
  App.renderExpenses = function (root) {
    return Storage.loadAll().then(function (data) {
      var projectsMap = {};
      data.projects.forEach(function (p) { projectsMap[p.id] = p.name; });
      var sel = App._expSelProject || '';
      // 既定: 施工中の案件を優先、なければ受注日が新しい案件
      if (!sel && data.projects.length) {
        var prog = data.projects.filter(function (p) { return p.status === 'in_progress'; });
        var pool = prog.length ? prog : data.projects.slice();
        pool.sort(function (a, b) { return (b.orderDate || '').localeCompare(a.orderDate || ''); });
        sel = pool[0].id;
      }
      App._expSelProject = sel;

      if (!data.projects.length) {
        root.innerHTML = App.emptyState('先に工事案件を登録してください', '経費は工事案件ごとに登録します。');
        return;
      }

      U.$('#topbar-actions').innerHTML = '<button class="btn btn-primary btn-sm" id="ex-add">＋ 経費を追加</button>';

      function draw() {
        var p = data.projects.filter(function (x) { return x.id === App._expSelProject; })[0];
        var r = App.projectMetricsFor(p, data, U.today());
        var m = r.m;
        root.innerHTML =
          '<div class="toolbar"><label class="small muted" style="align-self:center">対象工事：</label>' +
          '<select id="ex-project" style="flex:1;min-width:200px">' +
          data.projects.map(function (x) { return '<option value="' + x.id + '"' + (x.id === p.id ? ' selected' : '') + '>' + U.escapeHtml(x.projectNo + ' ' + x.name) + '</option>'; }).join('') +
          '</select></div>' +
          '<div class="grid grid-kpi mb16">' +
          miniKpi('受注金額', U.yen(p.contractAmount), 'is-navy') +
          miniKpi('予定原価', U.yen(m.plannedCost)) +
          miniKpi('実際原価', U.yen(m.actualCost), m.isOverrun ? 'is-red' : '') +
          miniKpi('原価消化率', U.pct(m.costConsumptionRate), m.isOverrun ? 'is-orange' : '') +
          miniKpi((p.status === 'in_progress' || p.status === 'ordered' ? '現時点' : '') + '粗利益', U.yen(m.currentProfit), m.currentProfit < 0 ? 'is-red' : 'is-green') +
          '</div>' +
          (m.isOverrun ? '<div class="notice warn mb16"><strong>予定原価を超過しています。</strong>原価差額 ' + U.yen(m.costVariance) + '</div>' : '') +
          '<div class="card"><div class="card-head"><h3>経費一覧</h3><span class="spacer"></span>' +
          '<button class="btn btn-outline btn-sm" id="ex-detail">案件詳細へ</button></div>' +
          App.expenseTable(r.exp, false) + '</div>';

        U.$('#ex-project').addEventListener('change', function () { App._expSelProject = this.value; draw(); });
        U.$('#ex-detail').addEventListener('click', function () { App.navigate('project-detail', { id: p.id }); });
        U.$('#ex-add').onclick = function () { App.openExpenseForm(p.id, null, draw); };
        App.bindExpenseRows(root, p.id, draw);
      }
      draw();
    });
  };

  function miniKpi(label, val, cls) { return '<div class="kpi ' + (cls || '') + '"><div class="kpi-label">' + U.escapeHtml(label) + '</div><div class="kpi-value" style="font-size:20px">' + val + '</div></div>'; }
})();
