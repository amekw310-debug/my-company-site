/*
 * payments.js
 * 請求・入金管理: 1案件に複数回請求・分割入金・過入金。入金ステータス自動判定・期限超過警告。
 */
var App = window.App = window.App || {};

(function () {
  'use strict';
  var U = App.util;

  /* ===== 案件の請求・入金サマリ（詳細画面用） ===== */
  App.billingSummary = function (invoices, payments, project) {
    var today = U.today();
    var m = Calc.projectMetrics(project, [], invoices, payments, today);
    var header =
      '<div class="grid grid-kpi mb16">' +
      k('請求済み（税込）', U.yen(Calc.billedGross(invoices))) +
      k('入金済み（税込）', U.yen(Calc.paidGross(payments))) +
      k('未入金（税込）', U.yen(m.unpaidGross), m.unpaidGross > 0 ? 'is-orange' : '') +
      (m.overpaidGross > 0 ? k('過入金（税込）', U.yen(m.overpaidGross), 'is-blue') : k('未請求（税抜）', U.yen(m.unbilled), m.unbilled > 0 ? 'is-navy' : '')) +
      '</div>';
    if (!invoices.length) {
      return header + '<div class="empty-state"><div class="big">請求がまだありません</div><div class="small muted">「請求登録」から登録してください。</div></div>';
    }
    var sorted = invoices.slice().sort(function (a, b) { return (b.date || '').localeCompare(a.date || ''); });
    var rows = sorted.map(function (inv) {
      var invPays = payments.filter(function (p) { return p.invoiceId === inv.id; });
      var paid = Calc.paidGross(invPays);
      var remain = Calc.num(inv.gross) - paid;
      var overdue = remain > 0.5 && inv.dueDate && inv.dueDate < today;
      var st = remain <= 0.5 ? '<span class="badge badge-green"><span class="badge-mark">✓</span>入金済</span>'
        : paid > 0 ? '<span class="badge badge-blue"><span class="badge-mark">◐</span>一部入金</span>'
          : overdue ? '<span class="badge badge-red"><span class="badge-mark">!</span>期限超過</span>'
            : '<span class="badge badge-orange"><span class="badge-mark">○</span>未入金</span>';
      return '<tr class="clickable" data-inv="' + inv.id + '">' +
        '<td>' + U.escapeHtml(inv.invoiceNo || '—') + '</td>' +
        '<td>' + U.fmtDate(inv.date) + '</td>' +
        '<td class="num">' + U.yen(inv.gross) + '</td>' +
        '<td class="num">' + U.yen(paid) + '</td>' +
        '<td class="num ' + (remain > 0.5 ? 'val-orange' : '') + '">' + U.yen(remain) + '</td>' +
        '<td>' + U.fmtDate(inv.dueDate) + '</td>' +
        '<td>' + st + '</td></tr>';
    }).join('');
    return header +
      '<div class="table-wrap"><table class="data"><thead><tr>' +
      '<th>請求番号</th><th>請求日</th><th class="num">請求額(税込)</th><th class="num">入金額</th><th class="num">残額</th><th>入金予定日</th><th>状況</th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<p class="small muted mt16">請求行をタップすると入金を登録できます。</p>';
  };

  App.bindBillingRows = function (root, project, onChange) {
    U.$$('tr[data-inv]', root).forEach(function (tr) {
      tr.addEventListener('click', function () {
        Storage.get('invoices', tr.dataset.inv).then(function (inv) { openInvoiceDetail(inv, project, onChange); });
      });
    });
  };

  function openInvoiceDetail(inv, project, onChange) {
    Storage.byIndex('payments', 'invoiceId', inv.id).then(function (pays) {
      var paid = Calc.paidGross(pays);
      var remain = Calc.num(inv.gross) - paid;
      var payRows = pays.length ? pays.slice().sort(function (a, b) { return (b.date || '').localeCompare(a.date || ''); }).map(function (p) {
        return '<div class="row-split"><span class="k">' + U.fmtDate(p.date) + ' ・ ' + U.escapeHtml(p.method || '') + '</span>' +
          '<span class="v">' + U.yen(p.amount) + ' <button class="btn btn-ghost btn-sm" data-delpay="' + p.id + '" style="color:var(--red)">削除</button></span></div>';
      }).join('') : '<p class="muted small">入金記録はありません。</p>';
      App.modal({
        title: '請求 ' + U.escapeHtml(inv.invoiceNo || ''),
        body:
          '<div class="detail-grid mb16">' +
          dkv('請求日', U.fmtDate(inv.date)) + dkv('入金予定日', U.fmtDate(inv.dueDate)) +
          dkv('請求額（税抜）', U.yen(inv.net)) + dkv('消費税', U.yen(inv.taxAmount)) +
          dkv('請求額（税込）', U.yen(inv.gross)) + dkv('残額（税込）', U.yen(remain)) +
          '</div>' + (inv.note ? '<div class="notice muted mb16">' + U.escapeHtml(inv.note) + '</div>' : '') +
          '<p class="section-title">入金記録</p>' + payRows,
        buttons: [
          { label: '請求を削除', class: 'btn-danger', close: false, onClick: function () { delInvoice(inv, pays, onChange); } },
          { label: '請求を編集', class: 'btn-outline', close: false, onClick: function () { App.closeModal(); App.openInvoiceForm(project, inv, onChange); } },
          { label: '入金を登録', class: 'btn-primary', close: false, onClick: function () { App.closeModal(); App.openPaymentForm(inv, onChange); } }
        ],
        onOpen: function (body) {
          U.$$('[data-delpay]', body).forEach(function (b) {
            b.addEventListener('click', function () {
              Storage.del('payments', b.dataset.delpay).then(function () {
                App.closeModal(); App.updateBadges(); App.toast('入金を削除しました', 'success'); if (onChange) onChange();
              });
            });
          });
        }
      });
    });
  }

  function delInvoice(inv, pays, onChange) {
    App.confirm('請求の削除', 'この請求を削除しますか？' + (pays.length ? '関連する入金記録' + pays.length + '件も削除されます。' : ''), function () {
      var ops = [Storage.del('invoices', inv.id)];
      pays.forEach(function (p) { ops.push(Storage.del('payments', p.id)); });
      Promise.all(ops).then(function () { App.closeModal(); App.updateBadges(); App.toast('削除しました', 'success'); if (onChange) onChange(); });
    }, { danger: true, yesLabel: '削除する' });
  }

  /* ===== 請求フォーム ===== */
  App.openInvoiceForm = function (project, inv, onChange) {
    var isEdit = !!inv;
    inv = inv || {};
    App.getSettings().then(function (settings) {
      var taxRate = inv.taxRate != null ? inv.taxRate : (project.taxRate != null ? project.taxRate : settings.defaultTaxRate);
      App.modal({
        title: isEdit ? '請求の編集' : '請求の登録',
        body: '<p class="small muted mb16">対象工事：' + U.escapeHtml(project.name) + '</p>' +
          '<div class="form-grid">' +
          App.html.field('請求番号', '<input id="i-no" value="' + U.escapeHtml(inv.invoiceNo || '') + '" ' + (isEdit ? '' : 'placeholder="保存時に自動発行"') + '>') +
          App.html.field('請求日 <span class="req">必須</span>', '<input id="i-date" type="date" value="' + (inv.date || U.today()) + '">') +
          App.html.field('請求金額（税抜）<span class="req">必須</span>', '<input id="i-net" type="number" min="0" step="1" inputmode="numeric" value="' + (inv.net != null ? inv.net : '') + '">') +
          App.html.field('消費税率（％）', '<input id="i-tax" type="number" min="0" max="30" step="0.1" value="' + taxRate + '">') +
          '<div class="field"><label>消費税額</label><div class="form-readout" id="i-taxamt">—</div></div>' +
          '<div class="field"><label>請求金額（税込）</label><div class="form-readout" id="i-gross">—</div></div>' +
          App.html.field('入金予定日', '<input id="i-due" type="date" value="' + (inv.dueDate || '') + '">') +
          '<div class="field full"><label>備考</label><textarea id="i-note">' + U.escapeHtml(inv.note || '') + '</textarea></div>' +
          '</div>' +
          '<div class="notice muted mt16" id="i-remain"></div>',
        buttons: [
          { label: 'キャンセル', class: 'btn-outline' },
          { label: '保存', class: 'btn-primary', close: false, onClick: function () { return saveInvoice(project, inv, isEdit, settings, onChange); } }
        ],
        onOpen: function () {
          var net = U.$('#i-net'), tax = U.$('#i-tax');
          function recalc() {
            var t = Calc.taxAmount(net.value, tax.value, settings.taxRounding);
            U.$('#i-taxamt').textContent = U.yen(t);
            U.$('#i-gross').textContent = U.yen(Calc.num(net.value) + t);
          }
          net.addEventListener('input', recalc); tax.addEventListener('input', recalc); recalc();
          // 未請求残の表示
          Storage.byIndex('invoices', 'projectId', project.id).then(function (invs) {
            var others = invs.filter(function (x) { return x.id !== inv.id; });
            var unbilled = Calc.num(project.contractAmount) - Calc.billedNet(others);
            U.$('#i-remain').innerHTML = '受注金額（税抜）' + U.yen(project.contractAmount) + ' に対し、未請求（税抜）残は約 <strong>' + U.yen(unbilled) + '</strong> です。';
          });
        }
      });
    });
  };

  function saveInvoice(project, inv, isEdit, settings, onChange) {
    var netRaw = U.$('#i-net').value;
    if (netRaw === '' || Calc.num(netRaw) < 0) { App.toast('請求金額（税抜）を入力してください', 'warn'); return false; }
    var net = Calc.num(netRaw);
    var taxRate = Calc.num(U.$('#i-tax').value);
    var taxAmt = Calc.taxAmount(net, taxRate, settings.taxRounding);
    function finalize(no) {
      var obj = {
        id: inv.id || Storage.newId('inv'),
        demo: inv.demo || false,
        projectId: project.id,
        invoiceNo: no,
        date: U.$('#i-date').value || U.today(),
        net: net, taxRate: taxRate, taxAmount: taxAmt, gross: net + taxAmt,
        dueDate: U.$('#i-due').value,
        note: U.$('#i-note').value.trim(),
        createdAt: inv.createdAt || new Date().toISOString()
      };
      Storage.put('invoices', obj).then(function () {
        App.closeModal(); App.updateBadges(); App.toast(isEdit ? '更新しました' : '請求を登録しました', 'success'); if (onChange) onChange();
      });
    }
    var no = U.$('#i-no').value.trim();
    if (no) finalize(no);
    else if (inv.invoiceNo) finalize(inv.invoiceNo);
    else Storage.nextInvoiceNo().then(finalize);
    return true;
  }

  /* ===== 入金フォーム ===== */
  App.openPaymentForm = function (inv, onChange) {
    Storage.byIndex('payments', 'invoiceId', inv.id).then(function (pays) {
      var paid = Calc.paidGross(pays);
      var remain = Calc.num(inv.gross) - paid;
      App.modal({
        title: '入金の登録',
        body: '<p class="small muted mb16">請求 ' + U.escapeHtml(inv.invoiceNo || '') + '（税込 ' + U.yen(inv.gross) + ' ／ 残額 ' + U.yen(remain) + '）</p>' +
          '<div class="form-grid">' +
          App.html.field('入金日 <span class="req">必須</span>', '<input id="p-date" type="date" value="' + U.today() + '">') +
          App.html.field('入金金額（税込）<span class="req">必須</span>', '<input id="p-amount" type="number" min="0" step="1" inputmode="numeric" value="' + (remain > 0 ? Math.round(remain) : '') + '">') +
          App.html.field('入金方法', '<select id="p-method">' + App.PAY_METHODS.map(function (m) { return '<option>' + m + '</option>'; }).join('') + '</select>') +
          '<div class="field full"><label>備考</label><textarea id="p-note"></textarea></div>' +
          '</div>' +
          '<div class="notice muted mt16" id="p-warn"></div>',
        buttons: [
          { label: 'キャンセル', class: 'btn-outline' },
          { label: '登録', class: 'btn-primary', close: false, onClick: function () { return savePayment(inv, remain, onChange); } }
        ],
        onOpen: function () {
          var amt = U.$('#p-amount');
          function chk() {
            var v = Calc.num(amt.value);
            if (v > remain + 0.5) U.$('#p-warn').innerHTML = '残額を超える入金です。超過分（' + U.yen(v - remain) + '）は過入金として扱われます。';
            else U.$('#p-warn').textContent = '';
          }
          amt.addEventListener('input', chk); chk();
        }
      });
    });
  };

  function savePayment(inv, remain, onChange) {
    var amtRaw = U.$('#p-amount').value;
    if (amtRaw === '' || Calc.num(amtRaw) <= 0) { App.toast('入金金額を入力してください', 'warn'); return false; }
    var obj = {
      id: Storage.newId('pay'),
      demo: false,
      invoiceId: inv.id,
      date: U.$('#p-date').value || U.today(),
      amount: Calc.num(amtRaw),
      method: U.$('#p-method').value,
      note: U.$('#p-note').value.trim(),
      createdAt: new Date().toISOString()
    };
    Storage.put('payments', obj).then(function () {
      App.closeModal(); App.updateBadges(); App.toast('入金を登録しました', 'success'); if (onChange) onChange();
    });
    return true;
  }

  /* ===== 請求・入金 画面（全案件一覧） ===== */
  App.renderPayments = function (root) {
    return Storage.loadAll().then(function (data) {
      var today = U.today();
      var filter = App._payFilter || 'all';
      App._payFilter = filter;

      var items = data.projects.filter(Calc.isCountedForOrders).map(function (p) {
        var r = App.projectMetricsFor(p, data, today);
        return { p: p, r: r, m: r.m };
      });

      function draw() {
        var list = items.filter(function (it) {
          if (filter === 'unpaid') return it.m.unpaidGross > 0;
          if (filter === 'overdue') return it.m.paymentStatus === 'overdue';
          if (filter === 'unbilled') return it.m.unbilled > 0.5;
          return true;
        });
        list.sort(function (a, b) {
          var order = { overdue: 0, partial: 1, unpaid: 2, unbilled: 3, paid: 4 };
          return (order[a.m.paymentStatus] - order[b.m.paymentStatus]) || (b.p.orderDate || '').localeCompare(a.p.orderDate || '');
        });
        var totalUnpaid = items.reduce(function (s, it) { return s + it.m.unpaidGross; }, 0);
        var totalOverdue = items.filter(function (it) { return it.m.paymentStatus === 'overdue'; }).reduce(function (s, it) { return s + it.m.unpaidGross; }, 0);

        U.$('#topbar-actions').innerHTML = '';
        var rows = list.map(function (it) {
          return '<tr class="clickable" data-id="' + it.p.id + '">' +
            '<td><div style="font-weight:600">' + U.escapeHtml(it.p.name) + '</div><div class="small muted">' + U.escapeHtml(App.customerName(it.p.customerId, data.customers)) + '</div></td>' +
            '<td class="num">' + U.yen(it.p.contractAmount) + '</td>' +
            '<td class="num">' + U.yen(Calc.billedGross(it.r.inv)) + '</td>' +
            '<td class="num">' + U.yen(Calc.paidGross(it.r.pay)) + '</td>' +
            '<td class="num ' + (it.m.unpaidGross > 0 ? 'val-orange' : '') + '">' + U.yen(it.m.unpaidGross) + (it.m.overpaidGross > 0 ? '<div class="small val-red">過入金 ' + U.yen(it.m.overpaidGross) + '</div>' : '') + '</td>' +
            '<td>' + U.paymentBadge(it.m.paymentStatus) + '</td></tr>';
        }).join('');

        root.innerHTML =
          '<div class="grid grid-kpi mb16">' +
          k('未入金合計（税込）', U.yen(totalUnpaid), totalUnpaid > 0 ? 'is-orange' : '') +
          k('期限超過分（税込）', U.yen(totalOverdue), totalOverdue > 0 ? 'is-red' : '') +
          '</div>' +
          '<div class="toolbar">' +
          btn('all', '全件', filter) + btn('unbilled', '未請求あり', filter) + btn('unpaid', '未入金あり', filter) + btn('overdue', '期限超過', filter) +
          '</div>' +
          (list.length ? '<div class="card" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
            '<th>工事 / 顧客</th><th class="num">受注(税抜)</th><th class="num">請求(税込)</th><th class="num">入金(税込)</th><th class="num">未入金</th><th>状況</th>' +
            '</tr></thead><tbody>' + rows + '</tbody></table></div></div>'
            : App.emptyState('該当する案件がありません', '')) +
          '<p class="small muted mt16">行をタップすると案件詳細で請求・入金を登録・編集できます。</p>';

        U.$$('[data-pf]').forEach(function (b) { b.addEventListener('click', function () { App._payFilter = b.dataset.pf; draw(); }); });
        U.$$('tr[data-id]', root).forEach(function (tr) { tr.addEventListener('click', function () { App.navigate('project-detail', { id: tr.dataset.id }); }); });
      }
      draw();
    });
  };

  function btn(v, label, cur) { return '<button class="btn btn-sm ' + (cur === v ? 'btn-primary' : 'btn-outline') + '" data-pf="' + v + '">' + label + '</button>'; }
  function k(label, val, cls) { return '<div class="kpi ' + (cls || '') + '"><div class="kpi-label">' + U.escapeHtml(label) + '</div><div class="kpi-value" style="font-size:20px">' + val + '</div></div>'; }
  function dkv(k2, v) { return '<div><div class="small muted">' + U.escapeHtml(k2) + '</div><div style="font-weight:600">' + U.escapeHtml(v || '—') + '</div></div>'; }
})();
