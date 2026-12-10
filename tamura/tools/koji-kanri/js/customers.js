/*
 * customers.js
 * 顧客管理: 一覧・登録・編集・削除（関連案件があれば制限）・顧客別実績。
 */
var App = window.App = window.App || {};

(function () {
  'use strict';
  var U = App.util;

  App.renderCustomers = function (root) {
    return Storage.loadAll().then(function (data) {
      U.$('#topbar-actions').innerHTML = '<button class="btn btn-primary btn-sm" id="cust-new">＋ 新規登録</button>';
      U.$('#cust-new').addEventListener('click', function () { openForm(null); });

      var filtered = data.customers.slice();
      drawList();

      function drawList() {
        var kw = (U.$('#cust-search') && U.$('#cust-search').value || '').trim();
        var list = data.customers.filter(function (c) {
          if (!kw) return true;
          return [c.name, c.contact, c.tel, c.email, c.address].join(' ').indexOf(kw) >= 0;
        });
        var rows = list.map(function (c) {
          var pjs = data.projects.filter(function (p) { return p.customerId === c.id; });
          var ordered = pjs.filter(Calc.isCountedForOrders);
          var total = ordered.reduce(function (s, p) { return s + Calc.num(p.contractAmount); }, 0);
          var unpaid = pjs.reduce(function (s, p) {
            var invs = data.invoices.filter(function (i) { return i.projectId === p.id; });
            var invIds = invs.map(function (i) { return i.id; });
            var pays = data.payments.filter(function (pm) { return invIds.indexOf(pm.invoiceId) >= 0; });
            return s + Calc.unpaidGross(invs, pays);
          }, 0);
          return '<tr class="clickable" data-id="' + c.id + '">' +
            '<td>' + U.escapeHtml(c.name) + '</td>' +
            '<td>' + U.escapeHtml(c.contact || '—') + '</td>' +
            '<td>' + U.escapeHtml(c.tel || '—') + '</td>' +
            '<td class="num">' + pjs.length + '件</td>' +
            '<td class="num">' + U.yen(total) + '</td>' +
            '<td class="num ' + (unpaid > 0 ? 'val-orange' : '') + '">' + U.yen(unpaid) + '</td></tr>';
        }).join('');

        var content =
          '<div class="toolbar"><input class="search" id="cust-search" placeholder="顧客名・担当者・連絡先で検索" value="' + U.escapeHtml(kw) + '"></div>' +
          (list.length ? '<div class="card" style="padding:0"><div class="table-wrap"><table class="data"><thead><tr>' +
            '<th>顧客名・会社名</th><th>担当者</th><th>電話番号</th><th class="num">工事件数</th><th class="num">受注総額</th><th class="num">未入金</th>' +
            '</tr></thead><tbody>' + rows + '</tbody></table></div></div>'
            : emptyState('顧客がまだ登録されていません', '右上の「新規登録」から追加してください。'));
        root.innerHTML = content;
        var s = U.$('#cust-search');
        s.addEventListener('input', drawList);
        U.$$('tr[data-id]').forEach(function (tr) {
          tr.addEventListener('click', function () { openDetail(tr.dataset.id, data); });
        });
      }
    });
  };

  function openDetail(id, data) {
    var c = data.customers.filter(function (x) { return x.id === id; })[0];
    if (!c) return;
    var pjs = data.projects.filter(function (p) { return p.customerId === id; });
    var ordered = pjs.filter(Calc.isCountedForOrders);
    var total = ordered.reduce(function (s, p) { return s + Calc.num(p.contractAmount); }, 0);
    var billed = 0, unpaid = 0;
    pjs.forEach(function (p) {
      var invs = data.invoices.filter(function (i) { return i.projectId === p.id; });
      var invIds = invs.map(function (i) { return i.id; });
      var pays = data.payments.filter(function (pm) { return invIds.indexOf(pm.invoiceId) >= 0; });
      billed += Calc.billedGross(invs);
      unpaid += Calc.unpaidGross(invs, pays);
    });
    var pjRows = pjs.length ? pjs.map(function (p) {
      return '<div class="row-split"><span class="k">' + U.statusBadge(p.status) + ' ' + U.escapeHtml(p.name) + '</span>' +
        '<span class="v">' + U.yen(p.contractAmount) + '</span></div>';
    }).join('') : '<p class="muted small">関連する工事案件はありません。</p>';

    App.modal({
      title: U.escapeHtml(c.name),
      body:
        '<div class="detail-grid mb16">' +
        kv('担当者', c.contact) + kv('電話番号', c.tel) + kv('メール', c.email) +
        kv('郵便番号', c.zip) + kv('住所', c.address) + '</div>' +
        (c.note ? '<div class="notice muted mb16">' + U.escapeHtml(c.note) + '</div>' : '') +
        '<div class="grid grid-3 mb16">' +
        miniKpi('工事件数', pjs.length + '件') +
        miniKpi('受注総額', U.yen(total)) +
        miniKpi('未入金', U.yen(unpaid), unpaid > 0 ? 'val-orange' : '') + '</div>' +
        '<p class="section-title">工事履歴</p>' + pjRows,
      buttons: [
        { label: '削除', class: 'btn-danger', close: false, onClick: function () { tryDelete(c, pjs); } },
        { label: '編集', class: 'btn-outline', close: false, onClick: function () { App.closeModal(); openForm(c); } },
        { label: '閉じる', class: 'btn-primary' }
      ]
    });
  }

  function tryDelete(c, pjs) {
    if (pjs.length > 0) {
      App.toast('関連する工事案件があるため削除できません（' + pjs.length + '件）', 'warn', 3500);
      return;
    }
    App.confirm('顧客の削除', '「' + U.escapeHtml(c.name) + '」を削除しますか？この操作は元に戻せません。', function () {
      Storage.del('customers', c.id).then(function () {
        App.closeModal();
        App.toast('削除しました', 'success');
        App.navigate('customers');
      });
    }, { danger: true, yesLabel: '削除する' });
  }

  function openForm(c) {
    var isEdit = !!c;
    c = c || {};
    App.modal({
      title: isEdit ? '顧客の編集' : '顧客の新規登録',
      body: '<div class="form-grid">' +
        App.html.field('顧客名・会社名 <span class="req">必須</span>', '<input id="f-name" value="' + U.escapeHtml(c.name || '') + '">') +
        App.html.field('担当者名', '<input id="f-contact" value="' + U.escapeHtml(c.contact || '') + '">') +
        App.html.field('電話番号', '<input id="f-tel" inputmode="tel" value="' + U.escapeHtml(c.tel || '') + '">') +
        App.html.field('メールアドレス', '<input id="f-email" inputmode="email" value="' + U.escapeHtml(c.email || '') + '">') +
        App.html.field('郵便番号', '<input id="f-zip" inputmode="numeric" value="' + U.escapeHtml(c.zip || '') + '">') +
        App.html.field('住所', '<input id="f-address" value="' + U.escapeHtml(c.address || '') + '">') +
        '<div class="field full">' + '<label>備考</label><textarea id="f-note">' + U.escapeHtml(c.note || '') + '</textarea></div>' +
        '</div>',
      buttons: [
        { label: 'キャンセル', class: 'btn-outline' },
        { label: '保存', class: 'btn-primary', close: false, onClick: function () { return save(c, isEdit); } }
      ]
    });
  }

  function save(c, isEdit) {
    var name = U.$('#f-name').value.trim();
    if (!name) { App.toast('顧客名を入力してください', 'warn'); U.$('#f-name').focus(); return false; }
    var email = U.$('#f-email').value.trim();
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { App.toast('メールアドレスの形式が正しくありません', 'warn'); return false; }
    var obj = {
      id: c.id || Storage.newId('cust'),
      demo: c.demo || false,
      name: name,
      contact: U.$('#f-contact').value.trim(),
      tel: U.$('#f-tel').value.trim(),
      email: email,
      zip: U.$('#f-zip').value.trim(),
      address: U.$('#f-address').value.trim(),
      note: U.$('#f-note').value.trim(),
      createdAt: c.createdAt || new Date().toISOString()
    };
    Storage.put('customers', obj).then(function () {
      App.closeModal();
      App.toast(isEdit ? '更新しました' : '登録しました', 'success');
      App.navigate('customers');
    });
    return true;
  }

  // 他モジュール用: 顧客選択肢
  App.customerOptions = function (selectedId) {
    return Storage.getAll('customers').then(function (list) {
      list.sort(function (a, b) { return (a.name || '').localeCompare(b.name || '', 'ja'); });
      return '<option value="">（顧客を選択）</option>' + list.map(function (c) {
        return '<option value="' + c.id + '"' + (c.id === selectedId ? ' selected' : '') + '>' + U.escapeHtml(c.name) + '</option>';
      }).join('');
    });
  };
  App.customerName = function (id, customers) {
    var c = (customers || []).filter(function (x) { return x.id === id; })[0];
    return c ? c.name : '（顧客未設定）';
  };

  function kv(k, v) { return '<div><div class="small muted">' + U.escapeHtml(k) + '</div><div style="font-weight:600">' + U.escapeHtml(v || '—') + '</div></div>'; }
  function miniKpi(label, val, cls) { return '<div class="kpi"><div class="kpi-label">' + U.escapeHtml(label) + '</div><div class="kpi-value ' + (cls || '') + '" style="font-size:19px">' + val + '</div></div>'; }
  function emptyState(big, sub) { return '<div class="card"><div class="empty-state"><div class="big">' + U.escapeHtml(big) + '</div><div class="small muted">' + U.escapeHtml(sub) + '</div></div></div>'; }
  App.emptyState = emptyState;
})();
