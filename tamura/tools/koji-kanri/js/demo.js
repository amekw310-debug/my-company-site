/*
 * demo.js
 * デモデータ。架空の工事案件を生成する。実データと混在しないよう demo:true を付与。
 */
var App = window.App = window.App || {};

App.Demo = (function () {
  'use strict';

  function d(offsetDays) {
    var dt = new Date();
    dt.setDate(dt.getDate() + offsetDays);
    return Calc.toDateStr(dt);
  }

  // 固定IDでデモを作る（重複読み込み時は置き換え）
  function build() {
    var customers = [
      { id: 'demo_c1', demo: true, name: '株式会社山田建設', contact: '山田 太郎', tel: '03-1234-5678', email: 'yamada@example.com', zip: '150-0001', address: '東京都渋谷区神宮前1-1-1', note: '元請。支払いは月末締め翌月末払い。' },
      { id: 'demo_c2', demo: true, name: '佐藤邸', contact: '佐藤 花子', tel: '090-1111-2222', email: '', zip: '154-0001', address: '東京都世田谷区池尻2-2-2', note: '個人のお客様。' },
      { id: 'demo_c3', demo: true, name: '鈴木不動産', contact: '鈴木 一郎', tel: '03-9999-0000', email: 'suzuki@example.com', zip: '160-0022', address: '東京都新宿区新宿3-3-3', note: '' },
      { id: 'demo_c4', demo: true, name: '田中商事株式会社', contact: '田中 次郎', tel: '045-123-4567', email: 'tanaka@example.com', zip: '220-0011', address: '神奈川県横浜市西区高島4-4-4', note: '駐車場物件を複数所有。' }
    ];

    // プロジェクト（黒字/赤字/施工中/完了/未入金 を網羅）
    var projects = [
      // 1. 外構工事・完了・黒字・入金済み
      pj('demo_p1', 'C-DEMO-0001', '山田建設様 外構工事', 'demo_c1', '東京都渋谷区神宮前1-1-1', '外構工事', 'done',
        d(-80), d(-70), d(-40), d(-42), 1800000, 10, 500000, 450000, 300000, 100000, 'ブロック塀・土間コンクリート。'),
      // 2. 駐車場工事・完了・赤字（原価超過）・一部入金
      pj('demo_p2', 'C-DEMO-0002', '田中商事様 月極駐車場舗装', 'demo_c4', '神奈川県横浜市西区高島4-4-4', '駐車場工事', 'done',
        d(-60), d(-55), d(-30), d(-28), 1200000, 10, 400000, 300000, 250000, 50000, 'アスファルト舗装。追加工事で原価増。'),
      // 3. リフォーム工事・施工中・黒字見込み・未請求
      pj('demo_p3', 'C-DEMO-0003', '佐藤邸 浴室リフォーム', 'demo_c2', '東京都世田谷区池尻2-2-2', 'リフォーム工事', 'in_progress',
        d(-20), d(-10), d(10), '', 950000, 10, 300000, 200000, 150000, 50000, 'ユニットバス交換。'),
      // 4. 設備工事・施工中・未入金期限超過
      pj('demo_p4', 'C-DEMO-0004', '鈴木不動産様 給排水設備工事', 'demo_c3', '東京都新宿区新宿3-3-3', '設備工事', 'in_progress',
        d(-35), d(-25), d(5), '', 2200000, 10, 700000, 500000, 400000, 100000, '給排水・衛生設備。'),
      // 5. 解体工事・完了・黒字・入金済み
      pj('demo_p5', 'C-DEMO-0005', '鈴木不動産様 木造家屋解体', 'demo_c3', '東京都新宿区西新宿5-5-5', '解体工事', 'done',
        d(-95), d(-90), d(-80), d(-78), 850000, 10, 100000, 150000, 200000, 80000, '木造2階建て解体・廃材処分。'),
      // 6. 外構工事・受注済み（未着工）
      pj('demo_p6', 'C-DEMO-0006', '田中商事様 フェンス設置', 'demo_c4', '神奈川県横浜市西区みなとみらい6-6', '外構工事', 'ordered',
        d(-3), d(7), d(21), '', 650000, 10, 250000, 120000, 80000, 30000, 'アルミフェンス設置予定。'),
      // 7. リフォーム工事・見積中（集計除外対象）
      pj('demo_p7', 'C-DEMO-0007', '佐藤邸 キッチン改修（見積）', 'demo_c2', '東京都世田谷区池尻2-2-2', 'リフォーム工事', 'estimating',
        d(-1), '', '', '', 1400000, 10, 450000, 250000, 300000, 60000, '見積提出済み。受注前。')
    ];

    // 経費
    var expenses = [
      // p1 完了・黒字（合計 1,250,000 < 予定1,350,000）
      ex('demo_p1', d(-68), '材料費', 'ブロック・セメント', 1, '式', 480000, 480000, '建材商社', 'paid'),
      ex('demo_p1', d(-60), '労務費', '職人 5人工', 5, '人工', 22000, 110000, '', 'paid'),
      ex('demo_p1', d(-58), '外注費', '左官工事', 1, '式', 280000, 280000, '○○左官', 'paid'),
      ex('demo_p1', d(-50), '材料費', '土間コンクリート', 1, '式', 230000, 230000, '生コン会社', 'paid'),
      ex('demo_p1', d(-45), '車両費', '運搬・重機回送', 1, '式', 60000, 60000, '', 'paid'),
      ex('demo_p1', d(-44), '廃材処分費', '残土処分', 1, '式', 90000, 90000, '処分場', 'paid'),
      // p2 完了・赤字（合計 1,120,000 > 予定1,000,000、受注1,200,000だが実原価で利益圧迫）
      ex('demo_p2', d(-52), '材料費', 'アスファルト合材', 1, '式', 450000, 450000, '合材プラント', 'paid'),
      ex('demo_p2', d(-48), '機械・重機費', 'ローラー・重機リース', 3, '日', 45000, 135000, 'リース会社', 'paid'),
      ex('demo_p2', d(-45), '外注費', '舗装専門工（追加）', 1, '式', 380000, 380000, '△△舗装', 'unpaid'),
      ex('demo_p2', d(-40), '労務費', '職人 4人工', 4, '人工', 22000, 88000, '', 'paid'),
      ex('demo_p2', d(-38), '廃材処分費', '既設撤去処分', 1, '式', 67000, 67000, '処分場', 'paid'),
      // p3 施工中・黒字見込み（現時点 350,000）
      ex('demo_p3', d(-15), '材料費', 'ユニットバス本体', 1, '台', 320000, 320000, '住宅設備商社', 'paid'),
      ex('demo_p3', d(-8), '外注費', '設備配管工事', 1, '式', 180000, 180000, '□□設備', 'unpaid'),
      ex('demo_p3', d(-5), '労務費', '解体・設置 3人工', 3, '人工', 23000, 69000, '', 'paid'),
      // p4 施工中・原価進行中
      ex('demo_p4', d(-30), '材料費', '配管材料一式', 1, '式', 520000, 520000, '管材商社', 'paid'),
      ex('demo_p4', d(-22), '外注費', '設備工事', 1, '式', 450000, 450000, '◇◇設備工業', 'unpaid'),
      ex('demo_p4', d(-18), '労務費', '職人 6人工', 6, '人工', 22000, 132000, '', 'paid'),
      ex('demo_p4', d(-12), '機械・重機費', '高圧洗浄機リース', 2, '日', 18000, 36000, 'リース会社', 'paid'),
      // p5 完了・黒字（合計 400,000 < 予定450,000）
      ex('demo_p5', d(-88), '外注費', '解体重機作業', 1, '式', 180000, 180000, '解体業者', 'paid'),
      ex('demo_p5', d(-85), '廃材処分費', '混合廃棄物処分', 1, '式', 150000, 150000, '処分場', 'paid'),
      ex('demo_p5', d(-82), '労務費', '手壊し 3人工', 3, '人工', 23000, 69000, '', 'paid')
    ];

    // 請求・入金
    var invoices = [
      // p1 全額請求・入金済み
      inv('demo_i1', 'demo_p1', 'INV-DEMO-0001', d(-38), 1800000, 10, d(-8)),
      // p2 一部請求のみ
      inv('demo_i2', 'demo_p2', 'INV-DEMO-0002', d(-26), 800000, 10, d(4)),
      // p4 請求済みだが入金期限超過
      inv('demo_i4', 'demo_p4', 'INV-DEMO-0004', d(-20), 1100000, 10, d(-5)),
      // p5 全額請求・入金済み
      inv('demo_i5', 'demo_p5', 'INV-DEMO-0005', d(-76), 850000, 10, d(-46))
    ];
    var payments = [
      pay('demo_i1', d(-9), 1980000, '銀行振込'),       // p1 全額入金済み
      pay('demo_i2', d(-10), 400000, '銀行振込'),        // p2 一部入金（880,000請求税込に対し400,000）
      pay('demo_i5', d(-45), 935000, '銀行振込')         // p5 全額入金済み
      // p4 は入金なし（期限超過）
    ];

    return { customers: customers, projects: projects, expenses: expenses, invoices: invoices, payments: payments };
  }

  function pj(id, no, name, custId, addr, type, status, order, startP, endP, endA, amount, tax, mat, lab, sub, oth, note) {
    return {
      id: id, demo: true, projectNo: no, name: name, customerId: custId, siteAddress: addr, projectType: type,
      staff: '', orderDate: order, plannedStart: startP, plannedEnd: endP, actualEnd: endA,
      contractAmount: amount, taxRate: tax, plannedMaterial: mat, plannedLabor: lab, plannedSubcontract: sub,
      plannedOther: oth, status: status, note: note, createdAt: new Date().toISOString()
    };
  }
  function ex(pid, date, cat, name, qty, unit, unitPrice, amount, payee, payStatus) {
    return {
      id: Storage.newId('demo_e'), demo: true, projectId: pid, date: date, category: cat, name: name,
      qty: qty, unit: unit, unitPrice: unitPrice, amount: amount, payee: payee, payStatus: payStatus, note: ''
    };
  }
  function inv(id, pid, no, date, net, tax, due) {
    var taxAmt = Calc.taxAmount(net, tax, 'floor');
    return {
      id: id, demo: true, projectId: pid, invoiceNo: no, date: date, net: net, taxRate: tax,
      taxAmount: taxAmt, gross: net + taxAmt, dueDate: due, note: ''
    };
  }
  function pay(invId, date, amount, method) {
    return { id: Storage.newId('demo_pay'), demo: true, invoiceId: invId, date: date, amount: amount, method: method, note: '' };
  }

  function load() {
    var data = build();
    var ops = [];
    data.customers.forEach(function (r) { ops.push(Storage.put('customers', r)); });
    data.projects.forEach(function (r) { ops.push(Storage.put('projects', r)); });
    data.expenses.forEach(function (r) { ops.push(Storage.put('expenses', r)); });
    data.invoices.forEach(function (r) { ops.push(Storage.put('invoices', r)); });
    data.payments.forEach(function (r) { ops.push(Storage.put('payments', r)); });
    return Promise.all(ops).then(function () { return App.updateBadges && App.updateBadges(); });
  }

  function clear() {
    return Storage.loadAll().then(function (d) {
      var ops = [];
      d.projects.forEach(function (r) { if (r.demo) ops.push(Storage.del('projects', r.id)); });
      d.customers.forEach(function (r) { if (r.demo) ops.push(Storage.del('customers', r.id)); });
      d.expenses.forEach(function (r) { if (r.demo) ops.push(Storage.del('expenses', r.id)); });
      d.invoices.forEach(function (r) { if (r.demo) ops.push(Storage.del('invoices', r.id)); });
      d.payments.forEach(function (r) { if (r.demo) ops.push(Storage.del('payments', r.id)); });
      return Promise.all(ops);
    }).then(function () { return App.updateBadges && App.updateBadges(); });
  }

  return { load: load, clear: clear, build: build };
})();
