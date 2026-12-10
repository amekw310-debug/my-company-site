/*
 * app.js
 * アプリ本体: 名前空間・共通ユーティリティ・ルーター・ナビ・グラフ・設定・操作ガイド・起動制御。
 */
var App = window.App = window.App || {};

(function () {
  'use strict';

  /* ================= 状態 ================= */
  App.state = {
    view: 'dashboard',
    params: {},
    settings: null,
    period: { preset: 'this_month', from: '', to: '' }
  };

  /* ================= 定数 ================= */
  App.STATUS = {
    estimating: { label: '見積中', badge: 'badge-gray', mark: '◇' },
    ordered: { label: '受注済み', badge: 'badge-blue', mark: '●' },
    in_progress: { label: '施工中', badge: 'badge-orange', mark: '◧' },
    done: { label: '完了', badge: 'badge-green', mark: '✓' },
    canceled: { label: '中止', badge: 'badge-gray', mark: '×' }
  };
  App.PAYMENT_STATUS = {
    unbilled: { label: '未請求', badge: 'badge-gray', mark: '—' },
    unpaid: { label: '未入金', badge: 'badge-orange', mark: '○' },
    partial: { label: '一部入金', badge: 'badge-blue', mark: '◐' },
    paid: { label: '入金済み', badge: 'badge-green', mark: '✓' },
    overdue: { label: '入金期限超過', badge: 'badge-red', mark: '!' }
  };
  App.PAY_METHODS = ['銀行振込', '現金', '手形', 'クレジット', 'その他'];
  App.EXPENSE_UNITS = ['式', '個', '本', 'm', 'm2', 'm3', 'kg', 't', '台', '人工', '日', 'h', 'L'];

  App.DEFAULT_SETTINGS = {
    companyName: '',
    staffName: '',
    projectTypes: ['外構工事', '駐車場工事', 'リフォーム工事', '設備工事', '解体工事', '土木工事', 'その他'],
    expenseCategories: ['材料費', '労務費', '外注費', '機械・重機費', '車両費', '交通費', '廃材処分費', 'その他工事経費'],
    // 予定原価の「予定その他経費」に対応付ける追加区分（機械費・車両費など）
    otherCostCategories: ['機械・重機費', '車両費', '交通費', '廃材処分費', 'その他工事経費'],
    defaultTaxRate: 10,
    taxRounding: 'floor',
    profitWarnRate: 15 // 粗利益率がこれ未満で注意
  };

  var NAV = [
    { key: 'dashboard', label: 'ダッシュボード', ico: '▤', bottom: true },
    { key: 'projects', label: '工事案件', ico: '▦', bottom: true },
    { key: 'expenses', label: '原価・経費', ico: '¥', bottom: true },
    { key: 'payments', label: '請求・入金', ico: '✉', bottom: true },
    { key: 'customers', label: '顧客管理', ico: '☍' },
    { key: 'reports', label: '月別レポート', ico: '◷' },
    { key: 'settings', label: '設定', ico: '⚙' },
    { key: 'guide', label: '操作ガイド', ico: '?' }
  ];
  App.NAV = NAV;

  /* ================= 共通ユーティリティ ================= */
  var U = App.util = {};

  U.num = function (v) { return Calc.num(v); };

  // 3桁区切り円表示
  U.yen = function (v) {
    var n = Math.round(Calc.num(v));
    return (n < 0 ? '−' : '') + '¥' + Math.abs(n).toLocaleString('ja-JP');
  };
  // 区切りのみ（記号なし）
  U.fmt = function (v) {
    var n = Math.round(Calc.num(v));
    return (n < 0 ? '−' : '') + Math.abs(n).toLocaleString('ja-JP');
  };
  // 利益率（小数第1位）。null は「算出不可」
  U.pct = function (v) {
    if (v === null || v === undefined) return '算出不可';
    return (Math.round(v * 10) / 10).toFixed(1) + '%';
  };
  U.escapeHtml = function (s) {
    if (s === null || s === undefined) return '';
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  U.today = function () { return Calc.toDateStr(new Date()); };
  U.fmtDate = function (s) { return s ? String(s).slice(0, 10).replace(/-/g, '/') : '—'; };

  // 金額クラス（黒字/赤字）
  U.profitClass = function (v) { return Calc.num(v) < 0 ? 'val-red' : 'val-green'; };

  U.statusBadge = function (statusKey) {
    var s = App.STATUS[statusKey] || App.STATUS.ordered;
    return '<span class="badge ' + s.badge + '"><span class="badge-mark" aria-hidden="true">' +
      s.mark + '</span>' + s.label + '</span>';
  };
  U.paymentBadge = function (key) {
    var s = App.PAYMENT_STATUS[key] || App.PAYMENT_STATUS.unbilled;
    return '<span class="badge ' + s.badge + '"><span class="badge-mark" aria-hidden="true">' +
      s.mark + '</span>' + s.label + '</span>';
  };

  // 期間プリセット→{from,to}
  U.resolvePeriod = function (period) {
    var now = new Date();
    var y = now.getFullYear(), m = now.getMonth();
    function ds(yy, mm, dd) { return Calc.toDateStr(new Date(yy, mm, dd)); }
    switch (period.preset) {
      case 'this_month': return { from: ds(y, m, 1), to: ds(y, m + 1, 0), label: '今月' };
      case 'last_month': return { from: ds(y, m - 1, 1), to: ds(y, m, 0), label: '先月' };
      case 'this_year': return { from: ds(y, 0, 1), to: ds(y, 11, 31), label: '今年' };
      case 'all': return { from: '', to: '', label: '全期間' };
      case 'custom': return { from: period.from, to: period.to, label: '任意期間' };
      default: return { from: '', to: '', label: '全期間' };
    }
  };

  /* ---------- DOM ---------- */
  U.$ = function (sel, root) { return (root || document).querySelector(sel); };
  U.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ---------- トースト ---------- */
  App.toast = function (msg, type, ms) {
    var root = U.$('#toast-root');
    var t = document.createElement('div');
    t.className = 'toast ' + (type || '');
    t.textContent = msg;
    root.appendChild(t);
    setTimeout(function () {
      t.style.transition = 'opacity .3s'; t.style.opacity = '0';
      setTimeout(function () { t.remove(); }, 300);
    }, ms || 2600);
  };

  /* ---------- モーダル ---------- */
  App.modal = function (opts) {
    var root = U.$('#modal-root');
    U.$('#modal-title').textContent = opts.title || '';
    U.$('#modal-body').innerHTML = opts.body || '';
    var box = U.$('.modal-box', root);
    box.className = 'modal-box' + (opts.wide ? ' wide' : '');
    var foot = U.$('#modal-foot');
    foot.innerHTML = '';
    (opts.buttons || []).forEach(function (b) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn ' + (b.class || 'btn-outline');
      btn.textContent = b.label;
      btn.addEventListener('click', function () {
        if (b.onClick) { var r = b.onClick(); if (r === false) return; }
        if (b.close !== false) App.closeModal();
      });
      foot.appendChild(btn);
    });
    root.classList.remove('hidden');
    if (opts.onOpen) setTimeout(function () { opts.onOpen(U.$('#modal-body')); }, 0);
    return U.$('#modal-body');
  };
  App.closeModal = function () { U.$('#modal-root').classList.add('hidden'); };

  // 確認ダイアログ
  App.confirm = function (title, message, onYes, opts) {
    opts = opts || {};
    App.modal({
      title: title,
      body: '<p style="margin:0;color:var(--gray-700);line-height:1.6">' + message + '</p>',
      buttons: [
        { label: opts.cancelLabel || 'キャンセル', class: 'btn-outline' },
        { label: opts.yesLabel || '実行する', class: opts.danger ? 'btn-danger' : 'btn-primary', onClick: onYes }
      ]
    });
  };

  /* ================= グラフ（依存なしSVG） ================= */
  var Chart = App.chart = {};
  var PALETTE = ['#2563EB', '#16A34A', '#EA580C', '#7C3AED', '#0891B2', '#DC2626', '#CA8A04', '#64748B'];
  Chart.palette = PALETTE;

  // グループ化縦棒グラフ。series: [{name,color,values:[]}], labels: []
  Chart.groupedBar = function (labels, series, opts) {
    opts = opts || {};
    var W = opts.width || 680, H = opts.height || 240;
    var padL = 54, padR = 12, padT = 12, padB = 42;
    var plotW = W - padL - padR, plotH = H - padT - padB;
    var max = 0;
    series.forEach(function (s) { s.values.forEach(function (v) { if (v > max) max = v; }); });
    if (max <= 0) max = 1;
    var niceMax = niceCeil(max);
    var groups = labels.length || 1;
    var gw = plotW / groups;
    var bw = Math.min(26, (gw * 0.7) / series.length);
    var svg = ['<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="棒グラフ">'];
    // y軸グリッド
    for (var g = 0; g <= 4; g++) {
      var yy = padT + plotH - (plotH * g / 4);
      var val = niceMax * g / 4;
      svg.push('<line class="axis-line" x1="' + padL + '" y1="' + yy + '" x2="' + (W - padR) + '" y2="' + yy + '"/>');
      svg.push('<text class="axis-text" x="' + (padL - 6) + '" y="' + (yy + 3) + '" text-anchor="end">' + shortYen(val) + '</text>');
    }
    labels.forEach(function (lab, i) {
      var gx = padL + gw * i + gw / 2;
      var totalBarW = bw * series.length;
      var startX = gx - totalBarW / 2;
      series.forEach(function (s, si) {
        var v = s.values[i] || 0;
        var h = plotH * (v / niceMax);
        var x = startX + si * bw;
        var y = padT + plotH - h;
        svg.push('<rect x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + (bw - 2).toFixed(1) +
          '" height="' + Math.max(0, h).toFixed(1) + '" rx="2" fill="' + (s.color || PALETTE[si % PALETTE.length]) + '"><title>' +
          U.escapeHtml(s.name) + ' ' + lab + ': ' + U.yen(v) + '</title></rect>');
      });
      svg.push('<text class="bar-label" x="' + gx + '" y="' + (H - padB + 16) + '" text-anchor="middle">' + U.escapeHtml(lab) + '</text>');
    });
    svg.push('</svg>');
    var legend = '<div class="chart-legend">' + series.map(function (s, i) {
      return '<span><i style="background:' + (s.color || PALETTE[i % PALETTE.length]) + '"></i>' + U.escapeHtml(s.name) + '</span>';
    }).join('') + '</div>';
    return '<div class="chart">' + svg.join('') + legend + '</div>';
  };

  // 横棒グラフ（工事別など）items:[{label,value,color?}]
  Chart.hBar = function (items, opts) {
    opts = opts || {};
    var W = opts.width || 680;
    var rowH = 30, padL = 4, padR = 90, padT = 6;
    var labelW = opts.labelW || 150;
    var H = padT * 2 + rowH * Math.max(items.length, 1);
    var max = 0, min = 0;
    items.forEach(function (it) { if (it.value > max) max = it.value; if (it.value < min) min = it.value; });
    var range = (max - min) || 1;
    var plotW = W - labelW - padR;
    var zeroX = labelW + plotW * (0 - min) / range;
    var svg = ['<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="横棒グラフ">'];
    items.forEach(function (it, i) {
      var y = padT + rowH * i + 4;
      var val = it.value;
      var barW = plotW * Math.abs(val) / range;
      var x = val >= 0 ? zeroX : zeroX - barW;
      var color = it.color || (val < 0 ? '#DC2626' : '#2563EB');
      svg.push('<text class="axis-text" x="0" y="' + (y + 15) + '">' + U.escapeHtml(truncate(it.label, 10)) + '</text>');
      svg.push('<rect x="' + x.toFixed(1) + '" y="' + y + '" width="' + Math.max(1, barW).toFixed(1) + '" height="' + (rowH - 12) +
        '" rx="2" fill="' + color + '"><title>' + U.escapeHtml(it.label) + ': ' + U.yen(val) + '</title></rect>');
      svg.push('<text class="axis-text" x="' + (W - padR + 4) + '" y="' + (y + 15) + '">' + shortYen(val) + '</text>');
    });
    svg.push('</svg>');
    return '<div class="chart">' + svg.join('') + '</div>';
  };

  // ドーナツ（原価内訳など）items:[{label,value}]
  Chart.donut = function (items, opts) {
    opts = opts || {};
    var size = opts.size || 180, r = size / 2, inner = r * 0.6;
    var total = items.reduce(function (s, i) { return s + Math.max(0, i.value); }, 0);
    var svg = ['<svg viewBox="0 0 ' + size + ' ' + size + '" role="img" aria-label="内訳グラフ" style="max-width:' + size + 'px;margin:0 auto">'];
    if (total <= 0) {
      svg.push('<circle cx="' + r + '" cy="' + r + '" r="' + ((r + inner) / 2) + '" fill="none" stroke="#E2E8F0" stroke-width="' + (r - inner) + '"/>');
      svg.push('<text x="' + r + '" y="' + (r + 4) + '" text-anchor="middle" class="axis-text">データなし</text>');
      svg.push('</svg>');
      return '<div class="chart" style="display:flex;flex-direction:column;align-items:center">' + svg.join('') + '</div>';
    }
    var a0 = -Math.PI / 2;
    items.forEach(function (it, i) {
      var v = Math.max(0, it.value);
      if (v <= 0) return;
      var a1 = a0 + (v / total) * Math.PI * 2;
      var large = (a1 - a0) > Math.PI ? 1 : 0;
      var x0 = r + r * Math.cos(a0), y0 = r + r * Math.sin(a0);
      var x1 = r + r * Math.cos(a1), y1 = r + r * Math.sin(a1);
      var xi0 = r + inner * Math.cos(a1), yi0 = r + inner * Math.sin(a1);
      var xi1 = r + inner * Math.cos(a0), yi1 = r + inner * Math.sin(a0);
      var col = PALETTE[i % PALETTE.length];
      svg.push('<path d="M' + x0 + ' ' + y0 + ' A' + r + ' ' + r + ' 0 ' + large + ' 1 ' + x1 + ' ' + y1 +
        ' L' + xi0 + ' ' + yi0 + ' A' + inner + ' ' + inner + ' 0 ' + large + ' 0 ' + xi1 + ' ' + yi1 + ' Z" fill="' + col + '"><title>' +
        U.escapeHtml(it.label) + ': ' + U.yen(v) + ' (' + Math.round(v / total * 100) + '%)</title></path>');
      a0 = a1;
    });
    svg.push('</svg>');
    var legend = '<div class="chart-legend">' + items.filter(function (i) { return i.value > 0; }).map(function (it, i) {
      return '<span><i style="background:' + PALETTE[i % PALETTE.length] + '"></i>' + U.escapeHtml(it.label) + ' ' + U.yen(it.value) + '</span>';
    }).join('') + '</div>';
    return '<div class="chart" style="display:flex;flex-direction:column;align-items:center">' + svg.join('') + legend + '</div>';
  };

  function niceCeil(v) {
    if (v <= 0) return 1;
    var exp = Math.pow(10, Math.floor(Math.log10(v)));
    var f = v / exp;
    var nf = f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10;
    return nf * exp;
  }
  function shortYen(v) {
    var n = Math.round(v);
    var neg = n < 0; n = Math.abs(n);
    var s;
    if (n >= 100000000) s = (n / 100000000).toFixed(1).replace(/\.0$/, '') + '億';
    else if (n >= 10000) s = (n / 10000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, '') + '万';
    else s = n.toLocaleString('ja-JP');
    return (neg ? '−' : '') + s;
  }
  App.shortYen = shortYen;
  function truncate(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n) + '…' : s; }
  App.truncate = truncate;
  if (!Math.log10) Math.log10 = function (x) { return Math.log(x) / Math.LN10; };

  /* ================= ルーター ================= */
  App.navigate = function (view, params) {
    App.state.view = view;
    App.state.params = params || {};
    // モバイル: サイドメニューを閉じる
    U.$('.sidebar').classList.remove('open');
    var bd = U.$('.sidebar-backdrop'); if (bd) bd.remove();
    render();
    var c = U.$('#content'); if (c) c.scrollTop = 0;
    window.scrollTo(0, 0);
  };

  function render() {
    var view = App.state.view;
    var navItem = NAV.filter(function (n) { return n.key === view; })[0];
    U.$('#view-title').textContent = navItem ? navItem.label : '';
    U.$('#topbar-actions').innerHTML = '';
    highlightNav(view);
    var content = U.$('#content');
    var map = {
      dashboard: App.renderDashboard,
      projects: App.renderProjects,
      expenses: App.renderExpenses,
      payments: App.renderPayments,
      customers: App.renderCustomers,
      reports: App.renderReports,
      settings: App.renderSettings,
      guide: App.renderGuide,
      'project-detail': App.renderProjectDetail,
      'project-form': App.renderProjectForm
    };
    var fn = map[view] || App.renderDashboard;
    content.innerHTML = '<div class="empty-state">読み込み中…</div>';
    Promise.resolve().then(function () { return fn(content, App.state.params); })
      .catch(function (e) {
        console.error(e);
        content.innerHTML = '<div class="card"><p class="val-red">画面の表示中にエラーが発生しました。</p><p class="small muted">' +
          U.escapeHtml(e && e.message) + '</p></div>';
      });
  }
  App.rerender = render;

  function highlightNav(view) {
    U.$$('.nav-item').forEach(function (b) { b.classList.toggle('active', b.dataset.view === view); });
    // detail/form は親(projects)をアクティブ表示
    var active = view;
    if (view === 'project-detail' || view === 'project-form') active = 'projects';
    U.$$('.bn-item').forEach(function (b) { b.classList.toggle('active', b.dataset.view === active); });
    U.$$('.nav-item').forEach(function (b) { if (b.dataset.view === active) b.classList.add('active'); });
  }

  /* ================= ナビ描画 ================= */
  function buildNav() {
    var side = U.$('#sidebar-nav');
    side.innerHTML = NAV.map(function (n) {
      return '<button type="button" class="nav-item" data-view="' + n.key + '">' +
        '<span class="nav-ico" aria-hidden="true">' + n.ico + '</span>' + n.label +
        '<span class="nav-badge hidden" data-badge="' + n.key + '"></span></button>';
    }).join('');
    side.addEventListener('click', function (e) {
      var b = e.target.closest('.nav-item'); if (!b) return;
      App.navigate(b.dataset.view);
    });

    // 下部ナビ: 主要4 + メニュー
    var bottom = NAV.filter(function (n) { return n.bottom; });
    var bn = U.$('#bottomnav');
    bn.innerHTML = bottom.map(function (n) {
      return '<button type="button" class="bn-item" data-view="' + n.key + '">' +
        '<span class="bn-ico" aria-hidden="true">' + n.ico + '</span><span class="lbl">' + n.label.replace('工事案件', '案件').replace('原価・経費', '経費').replace('請求・入金', '請求') + '</span>' +
        '<span class="bn-badge hidden" data-bbadge="' + n.key + '"></span></button>';
    }).join('') +
      '<button type="button" class="bn-item" data-menu="1"><span class="bn-ico" aria-hidden="true">≡</span><span class="lbl">メニュー</span></button>';
    bn.addEventListener('click', function (e) {
      var b = e.target.closest('.bn-item'); if (!b) return;
      if (b.dataset.menu) { openSidebar(); return; }
      App.navigate(b.dataset.view);
    });
  }

  function openSidebar() {
    var sb = U.$('.sidebar');
    sb.classList.add('open');
    if (!U.$('.sidebar-backdrop')) {
      var bd = document.createElement('div');
      bd.className = 'sidebar-backdrop';
      bd.addEventListener('click', function () { sb.classList.remove('open'); bd.remove(); });
      document.body.appendChild(bd);
    }
  }

  // ダッシュボード等の警告件数をナビのバッジに反映
  App.updateBadges = function () {
    return Storage.loadAll().then(function (d) {
      var today = U.today();
      var alerts = App.computeAlerts(d, today);
      var redCount = alerts.loss.length + alerts.overrun.length;
      var payCount = alerts.overdue.length + alerts.unbilledDone.length;
      setBadge('dashboard', redCount + payCount);
      setBadge('payments', payCount);
    });
  };
  function setBadge(key, n) {
    U.$$('[data-badge="' + key + '"]').forEach(function (el) {
      el.textContent = n; el.classList.toggle('hidden', !n);
    });
    U.$$('[data-bbadge="' + key + '"]').forEach(function (el) {
      el.textContent = n; el.classList.toggle('hidden', !n);
    });
  }

  /* ================= 設定画面 ================= */
  App.getSettings = function () {
    if (App.state.settings) return Promise.resolve(App.state.settings);
    return Storage.getSetting('appSettings', null).then(function (s) {
      var merged = Object.assign({}, App.DEFAULT_SETTINGS, s || {});
      // 配列はデフォルトで補完
      merged.projectTypes = (s && s.projectTypes) || App.DEFAULT_SETTINGS.projectTypes.slice();
      merged.expenseCategories = (s && s.expenseCategories) || App.DEFAULT_SETTINGS.expenseCategories.slice();
      merged.otherCostCategories = (s && s.otherCostCategories) || App.DEFAULT_SETTINGS.otherCostCategories.slice();
      App.state.settings = merged;
      return merged;
    });
  };
  App.saveSettings = function (s) {
    App.state.settings = s;
    return Storage.setSetting('appSettings', s).then(function () {
      U.$('#company-name-label').textContent = s.companyName || '自社名未設定';
    });
  };

  App.renderSettings = function (root) {
    return App.getSettings().then(function (s) {
      return Storage.getSetting('lastBackup', null).then(function (lastBackup) {
        root.innerHTML =
          card('基本情報', '<div class="form-grid">' +
            field('自社名', '<input id="set-company" value="' + U.escapeHtml(s.companyName) + '">') +
            field('担当者名', '<input id="set-staff" value="' + U.escapeHtml(s.staffName) + '">') +
            field('初期消費税率（％）', '<input id="set-tax" type="number" min="0" max="30" step="0.1" value="' + s.defaultTaxRate + '">') +
            field('消費税の端数処理', '<select id="set-round">' +
              opt('floor', '切り捨て', s.taxRounding) + opt('round', '四捨五入', s.taxRounding) + opt('ceil', '切り上げ', s.taxRounding) + '</select>') +
            field('粗利益率の警告基準（％未満で注意）', '<input id="set-warn" type="number" min="0" max="100" step="1" value="' + s.profitWarnRate + '">') +
            '</div><div class="mt16"><button class="btn btn-primary" id="save-basic">基本情報を保存</button></div>') +
          card('工事種別', listEditor('ptype', s.projectTypes, '工事種別を追加')) +
          card('経費区分', listEditor('ecat', s.expenseCategories, '経費区分を追加') +
            '<p class="small muted mt16">予定原価の「予定その他経費」と比較する際、材料費・労務費・外注費以外の区分（機械費・車両費など）は自動的に「その他経費」として扱われます。</p>') +
          card('データ管理', dataManagementHtml(lastBackup)) +
          card('アプリ情報',
            '<div class="row-split"><span class="k">アプリ名</span><span class="v">かんたん工事管理</span></div>' +
            '<div class="row-split"><span class="k">バージョン</span><span class="v">' + Storage.APP_VERSION + '</span></div>' +
            '<div class="row-split"><span class="k">制作・販売元</span><span class="v">A@Web Works</span></div>' +
            '<p class="small muted mt16">本ツールは業務管理を補助するものであり、会計ソフト・税務申告ソフトではありません。</p>');

        bindSettings(s);
      });
    });
  };

  function dataManagementHtml(lastBackup) {
    return '<div class="notice warn mb16">データは使用中の端末・ブラウザ内（IndexedDB）に保存されます。ブラウザのデータ削除、端末の故障、別ブラウザへの変更などで失われる可能性があります。定期的なバックアップを強くおすすめします。</div>' +
      '<div class="row-split"><span class="k">最終バックアップ</span><span class="v">' + (lastBackup ? U.escapeHtml(lastBackup) : '未実施') + '</span></div>' +
      '<div class="mt16" style="display:flex;flex-wrap:wrap;gap:10px">' +
      '<button class="btn btn-primary" id="do-backup">バックアップ（JSON保存）</button>' +
      '<button class="btn btn-outline" id="do-restore">バックアップから復元</button>' +
      '<input type="file" id="restore-file" accept="application/json,.json" class="hidden">' +
      '</div>' +
      '<hr style="border:none;border-top:1px solid var(--gray-200);margin:18px 0">' +
      '<p class="section-title">CSV出力</p><div style="display:flex;flex-wrap:wrap;gap:10px">' +
      '<button class="btn btn-outline btn-sm" data-csv="projects">工事案件CSV</button>' +
      '<button class="btn btn-outline btn-sm" data-csv="expenses">経費CSV</button>' +
      '<button class="btn btn-outline btn-sm" data-csv="customers">顧客CSV</button>' +
      '<button class="btn btn-outline btn-sm" data-csv="billing">請求・入金CSV</button></div>' +
      '<hr style="border:none;border-top:1px solid var(--gray-200);margin:18px 0">' +
      '<p class="section-title">デモデータ</p><div style="display:flex;flex-wrap:wrap;gap:10px">' +
      '<button class="btn btn-outline btn-sm" id="load-demo">デモデータを読み込む</button>' +
      '<button class="btn btn-outline btn-sm" id="clear-demo">デモデータを削除</button></div>' +
      '<hr style="border:none;border-top:1px solid var(--gray-200);margin:18px 0">' +
      '<p class="section-title" style="color:var(--red)">初期化</p>' +
      '<button class="btn btn-danger btn-sm" id="reset-all">すべてのデータを初期化</button>';
  }

  function bindSettings(s) {
    U.$('#save-basic').addEventListener('click', function () {
      s.companyName = U.$('#set-company').value.trim();
      s.staffName = U.$('#set-staff').value.trim();
      var tax = parseFloat(U.$('#set-tax').value);
      s.defaultTaxRate = isFinite(tax) && tax >= 0 ? tax : 10;
      s.taxRounding = U.$('#set-round').value;
      var warn = parseFloat(U.$('#set-warn').value);
      s.profitWarnRate = isFinite(warn) ? warn : 15;
      App.saveSettings(s).then(function () { App.toast('基本情報を保存しました', 'success'); });
    });

    bindListEditor('ptype', s, 'projectTypes');
    bindListEditor('ecat', s, 'expenseCategories');

    U.$('#do-backup').addEventListener('click', App.doBackup);
    U.$('#do-restore').addEventListener('click', function () { U.$('#restore-file').click(); });
    U.$('#restore-file').addEventListener('change', App.handleRestoreFile);
    U.$$('[data-csv]').forEach(function (b) {
      b.addEventListener('click', function () { App.exportCSV(b.dataset.csv); });
    });
    U.$('#load-demo').addEventListener('click', function () {
      App.confirm('デモデータの読み込み', 'デモデータ（架空の工事案件）を追加します。既存のデータはそのまま残ります。よろしいですか？', function () {
        App.Demo.load().then(function () {
          App.state.settings = null;
          App.toast('デモデータを読み込みました', 'success');
          App.navigate('dashboard');
        });
      }, { yesLabel: '読み込む' });
    });
    U.$('#clear-demo').addEventListener('click', function () {
      App.confirm('デモデータの削除', 'デモデータのみを削除します（ご自身で登録したデータは残ります）。よろしいですか？', function () {
        App.Demo.clear().then(function () {
          App.toast('デモデータを削除しました', 'success');
          App.navigate('settings');
        });
      }, { danger: true, yesLabel: '削除する' });
    });
    U.$('#reset-all').addEventListener('click', function () {
      App.confirm('すべてのデータを初期化', '<strong>すべての工事案件・経費・顧客・請求入金データが完全に削除されます。</strong>この操作は元に戻せません。<br>先にバックアップを取ることを強くおすすめします。本当に初期化しますか？', function () {
        Storage.resetAll().then(function () {
          App.state.settings = null;
          App.toast('データを初期化しました', 'warn');
          App.navigate('settings');
        });
      }, { danger: true, yesLabel: 'すべて初期化する' });
    });
  }

  function listEditor(prefix, items, placeholder) {
    return '<div id="' + prefix + '-list">' + items.map(function (it, i) {
      return listRow(prefix, it, i);
    }).join('') + '</div>' +
      '<div style="display:flex;gap:8px;margin-top:10px"><input id="' + prefix + '-new" placeholder="' + placeholder + '" style="flex:1;padding:9px 11px;border:1px solid var(--gray-300);border-radius:8px">' +
      '<button class="btn btn-outline" data-add="' + prefix + '">追加</button></div>';
  }
  function listRow(prefix, it, i) {
    return '<div class="row-split" data-row="' + i + '"><span class="v">' + U.escapeHtml(it) + '</span>' +
      '<button class="btn btn-ghost btn-sm" data-del="' + prefix + '" data-i="' + i + '" style="color:var(--red)">削除</button></div>';
  }
  function bindListEditor(prefix, settings, key) {
    var listEl = U.$('#' + prefix + '-list');
    U.$('[data-add="' + prefix + '"]').addEventListener('click', function () {
      var inp = U.$('#' + prefix + '-new');
      var v = inp.value.trim();
      if (!v) return;
      if (settings[key].indexOf(v) >= 0) { App.toast('同じ項目が既にあります', 'warn'); return; }
      settings[key].push(v);
      App.saveSettings(settings).then(function () {
        listEl.insertAdjacentHTML('beforeend', listRow(prefix, v, settings[key].length - 1));
        inp.value = '';
        App.toast('追加しました', 'success');
      });
    });
    listEl.addEventListener('click', function (e) {
      var b = e.target.closest('[data-del]'); if (!b) return;
      var i = parseInt(b.dataset.i, 10);
      App.confirm('削除の確認', '「' + U.escapeHtml(settings[key][i]) + '」を削除しますか？既存データの区分名はそのまま残ります。', function () {
        settings[key].splice(i, 1);
        App.saveSettings(settings).then(function () { App.rerender(); });
      }, { danger: true, yesLabel: '削除' });
    });
  }

  /* ================= 操作ガイド ================= */
  App.renderGuide = function (root) {
    var sections = [
      ['はじめての使い方', '<p>このアプリは、工事ごとの売上（受注金額）・原価・利益を記録し、どの工事でいくら利益が残るかを見える化するためのものです。おすすめの進め方は次のとおりです。</p><ol class="guide-step"><li>設定画面で自社名・消費税率を入力します。</li><li>よく取引する顧客を「顧客管理」に登録します。</li><li>「工事案件」から案件を登録します。</li><li>工事中に発生した材料費・外注費などを「原価・経費」に入力します。</li><li>ダッシュボードや案件詳細で利益を確認します。</li></ol><p class="small muted">まず試したい場合は、設定画面の「デモデータを読み込む」で雰囲気を確認できます。</p>'],
      ['顧客の登録方法', '<p>「顧客管理」画面右上の「新規登録」から、顧客名・担当者・連絡先などを登録します。工事案件を登録するときに、ここで登録した顧客を選べるようになります。</p>'],
      ['工事案件の登録方法', '<p>「工事案件」画面の「新規登録」から登録します。工事番号は自動で発行されます。受注金額は<strong>税抜</strong>で入力してください。予定の材料費・労務費・外注費・その他経費を入れておくと、予定利益と実際の利益を比較できます。</p>'],
      ['経費の入力方法', '<p>「原価・経費」画面で対象の工事を選び、発生した経費を追加します。数量×単価で金額が自動計算されます（金額を直接入力することもできます）。経費はすべて<strong>税抜</strong>で入力してください。</p>'],
      ['利益の確認方法', '<p>案件詳細画面で、予定粗利益・現時点粗利益・粗利益率・原価差額を確認できます。施工中の案件は今後も原価が発生する可能性があるため「現時点粗利益」と表示されます。会社全体の固定費や税金は含みません。</p>'],
      ['請求・入金の管理方法', '<p>「請求・入金」画面または案件詳細から、請求を登録します。1つの工事に複数回の請求・分割入金を登録できます。入金予定日を過ぎると未入金として警告表示されます。</p>'],
      ['CSV出力方法', '<p>設定画面の「CSV出力」、または月別レポートからCSVを出力できます。ExcelでそのままUTF-8として開ける形式です。</p>'],
      ['バックアップ方法', '<p>設定画面の「バックアップ（JSON保存）」でファイルを保存してください。データは端末内にのみ保存されるため、<strong>定期的なバックアップが重要</strong>です。</p>'],
      ['データ復元方法', '<p>設定画面の「バックアップから復元」で、保存したJSONファイルを選びます。復元すると<strong>現在のデータは上書きされます</strong>ので、事前にバックアップを取ってください。</p>']
    ];
    var faqs = [
      ['入力したデータはどこに保存されますか？', 'お使いの端末のブラウザ内（IndexedDB）に保存されます。インターネット上やサーバーには送信されません。'],
      ['別のパソコンやスマホでも同じデータが見られますか？', '初期版では自動同期はありません。別の端末で使う場合は、バックアップ（JSON）を書き出して、もう一方の端末で復元してください。'],
      ['データが消えることはありますか？', 'ブラウザのデータ削除・端末の故障・ブラウザの変更などで失われる可能性があります。必ず定期的にバックアップを取ってください。'],
      ['このアプリで確定申告はできますか？', 'できません。本ツールは工事ごとの採算を把握するための補助ツールで、会計ソフト・税務申告ソフトではありません。'],
      ['表示される利益は手取り利益ですか？', 'いいえ。工事ごとの粗利益（受注金額−工事原価）です。会社全体の固定費や税金は含まれません。']
    ];
    root.innerHTML =
      '<div class="notice mb16">専門知識がなくても使えるよう、基本操作をまとめています。わからないときはこの画面に戻ってきてください。</div>' +
      card('操作ガイド',
        '<div class="guide-toc">' + sections.map(function (s, i) { return '<button data-goto="g' + i + '">' + U.escapeHtml(s[0]) + '</button>'; }).join('') + '</div>' +
        sections.map(function (s, i) {
          return '<div class="guide-section" id="g' + i + '"><h3><span class="nav-ico" style="color:var(--blue)">▸</span>' + U.escapeHtml(s[0]) + '</h3>' + s[1] + '</div>';
        }).join('')) +
      card('よくある質問', faqs.map(function (f) {
        return '<details class="faq"><summary>' + U.escapeHtml(f[0]) + '</summary><div class="faq-body">' + U.escapeHtml(f[1]) + '</div></details>';
      }).join('')) +
      card('利用上の注意事項',
        '<ul style="margin:0;padding-left:18px;color:var(--gray-700);font-size:14px;line-height:1.8">' +
        '<li>本ツールは業務管理を補助するものであり、会計・税務の正確性を保証するものではありません。</li>' +
        '<li>表示される利益は工事ごとの粗利益であり、会社全体の純利益ではありません。</li>' +
        '<li>データは端末内に保存されます。定期的なバックアップをお願いします。</li>' +
        '<li>重要な経営判断の際は、税理士など専門家にご相談ください。</li></ul>');
    root.addEventListener('click', function (e) {
      var b = e.target.closest('[data-goto]'); if (!b) return;
      var t = U.$('#' + b.dataset.goto); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  /* ================= 共通HTML断片ヘルパ ================= */
  function card(title, body) {
    return '<div class="card">' + (title ? '<div class="card-head"><h2>' + U.escapeHtml(title) + '</h2></div>' : '') + body + '</div>';
  }
  function field(label, control, hint) {
    return '<div class="field"><label>' + U.escapeHtml(label) + (hint ? ' <span class="hint">' + U.escapeHtml(hint) + '</span>' : '') + '</label>' + control + '</div>';
  }
  function opt(v, label, cur) { return '<option value="' + v + '"' + (String(cur) === String(v) ? ' selected' : '') + '>' + U.escapeHtml(label) + '</option>'; }
  App.html = { card: card, field: field, opt: opt };

  /* ================= 起動 ================= */
  function init() {
    U.$('#app-version').textContent = Storage.APP_VERSION;
    buildNav();
    U.$('#hamburger').addEventListener('click', openSidebar);
    U.$('#modal-root').addEventListener('click', function (e) {
      if (e.target.hasAttribute('data-modal-close')) App.closeModal();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') App.closeModal(); });

    Storage.openDB().then(function () {
      return Promise.all([App.getSettings(), Storage.getSetting('initialized', false)]);
    }).then(function (arr) {
      var settings = arr[0], initialized = arr[1];
      U.$('#company-name-label').textContent = settings.companyName || '自社名未設定';
      if (initialized) { startApp(); }
      else { showStartup(); }
    }).catch(function (e) {
      console.error(e);
      U.$('#startup-overlay').classList.add('hidden');
      U.$('#app').classList.remove('hidden');
      App.toast('データ保存機能を初期化できませんでした: ' + (e.message || ''), 'error', 6000);
      startApp();
    });
  }

  function showStartup() {
    var ov = U.$('#startup-overlay');
    ov.classList.remove('hidden');
    ov.addEventListener('click', function (e) {
      var b = e.target.closest('[data-startup]'); if (!b) return;
      var mode = b.dataset.startup;
      var p = mode === 'demo' ? App.Demo.load() : Promise.resolve();
      p.then(function () { return Storage.setSetting('initialized', true); })
        .then(function () {
          App.state.settings = null;
          ov.classList.add('hidden');
          startApp();
          if (mode === 'demo') App.toast('デモデータを読み込みました。自由にお試しください', 'success', 3500);
        });
    });
  }

  function startApp() {
    U.$('#app').classList.remove('hidden');
    checkBackupReminder();
    App.updateBadges();
    App.navigate('dashboard');
  }

  function checkBackupReminder() {
    Storage.loadAll().then(function (d) {
      var hasData = d.projects.length || d.expenses.length;
      if (!hasData) return;
      Storage.getSetting('lastBackup', null).then(function (last) {
        var remind = false, msg = '';
        if (!last) { remind = true; msg = 'まだバックアップがありません。設定画面からバックアップをおすすめします。'; }
        else {
          var days = Math.floor((Date.now() - new Date(last.replace(/\//g, '-')).getTime()) / 86400000);
          if (days >= 7) { remind = true; msg = '最後のバックアップから' + days + '日経過しています。'; }
        }
        var el = U.$('#backup-reminder');
        el.classList.toggle('hidden', !remind);
        el.textContent = msg;
      });
    });
  }
  App.checkBackupReminder = checkBackupReminder;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
