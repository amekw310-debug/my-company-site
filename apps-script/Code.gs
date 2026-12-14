/**
 * A@Web Works お問い合わせフォーム 受信処理（Google Apps Script）
 * --------------------------------------------------------------
 * 役割：サイト内フォーム（/contact.html）からの送信を受け取り、
 *   1) Googleスプレッドシートへ保存
 *   2) 管理者へメール通知
 *   3) 入力者へ自動返信（メールアドレスがある場合）
 * を行う「裏側の送信処理」。フロント（静的サイト）には秘密情報を持たせない。
 *
 * 【重要】メールアドレス・スプレッドシートIDなどの設定値はコードに直書きせず、
 *   Apps Script の「スクリプト プロパティ（Script Properties）」で管理する。
 *   設定手順は apps-script/README.md を参照。
 *
 * 必要なスクリプト プロパティ：
 *   ADMIN_EMAIL   … 通知先の管理者メールアドレス（必須）
 *   SHEET_ID      … 保存先スプレッドシートのID（任意。未設定ならバインド中のシート）
 *   SHEET_NAME    … シート名（任意。既定「お問い合わせ」）
 *   SITE_NAME     … サイト名（任意。既定「A@Web Works」）
 *   REPLY_ENABLED … 自動返信の有効/無効（任意。"false" で無効。既定 有効）
 */

var HEADERS = [
  '送信日時', 'お名前', 'メールアドレス', '電話番号', '相談内容カテゴリ',
  '解決したいこと', 'ご予算の目安', '実績掲載キャンペーン希望', 'ご相談内容・ご要望',
  '送信元ページ', 'User Agent', '送信ステータス'
];

function prop_(key, fallback) {
  var v = PropertiesService.getScriptProperties().getProperty(key);
  return (v === null || v === undefined || v === '') ? (fallback || '') : v;
}

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/** 動作確認用（ブラウザでWebアプリURLを開いたときの応答） */
function doGet() {
  return json_({ ok: true, service: 'aweb-contact', message: 'This endpoint accepts POST only.' });
}

function doPost(e) {
  try {
    Logger.log('doPost: start');
    var data = {};
    if (e && e.postData && e.postData.contents) {
      try { data = JSON.parse(e.postData.contents); }
      catch (err) { data = (e.parameter || {}); }
    } else {
      data = (e && e.parameter) || {};
    }
    // 受信確認（キー名のみ。個人情報の中身はログに残さない）
    Logger.log('doPost: received fields = ' + Object.keys(data).join(', '));

    // スパム対策：ハニーポット（人間には見えない隠しフィールド）が埋まっていたら無視
    if (data.company) {
      return json_({ ok: true, skipped: true });
    }

    var name    = trim_(data.name);
    var email   = trim_(data.email);
    var tel     = trim_(data.tel);
    var category = trim_(data.category);
    var trouble = trim_(data.trouble);
    var budget  = trim_(data.budget);
    var campaign = trim_(data.campaign);
    var message = trim_(data.message);
    var source  = trim_(data.source);
    var ua      = trim_(data.ua);

    // サーバ側バリデーション（フロントと二重で担保）
    var errors = [];
    if (!name) errors.push('お名前が未入力です。');
    if (!email) errors.push('メールアドレスが未入力です。');
    else if (!isEmail_(email)) errors.push('メールアドレスの形式が正しくありません。');
    if (errors.length) {
      return json_({ ok: false, errors: errors });
    }

    var now = new Date();
    var status = 'received';

    // 1) スプレッドシートへ保存
    var sheet = getSheet_();
    sheet.appendRow([
      now, name, email, tel, category, trouble, budget, campaign, message, source, ua, status
    ]);
    Logger.log('doPost: sheet appended (' + sheet.getName() + ')');

    // 2) 管理者へメール通知
    var siteName = prop_('SITE_NAME', 'A@Web Works');
    var admin = prop_('ADMIN_EMAIL', '');
    if (!admin) {
      // 設定不足は「どのキーが足りないか」をログに出す（値そのものは出さない）
      Logger.log('WARN: Script Property "ADMIN_EMAIL" が未設定のため、管理者通知をスキップしました。');
    }
    if (admin) {
      MailApp.sendEmail({
        to: admin,
        subject: '【' + siteName + '】新しいお問い合わせが届きました',
        replyTo: isEmail_(email) ? email : undefined,
        body: adminBody_(siteName, now, { name: name, email: email, tel: tel,
          category: category, budget: budget, campaign: campaign, trouble: trouble,
          message: message, source: source })
      });
      Logger.log('doPost: admin notified');
    }

    // 3) 入力者へ自動返信
    var replyEnabled = prop_('REPLY_ENABLED', 'true') !== 'false';
    if (replyEnabled && isEmail_(email)) {
      MailApp.sendEmail({
        to: email,
        name: siteName,
        subject: '【' + siteName + '】お問い合わせありがとうございます',
        body: replyBody_(siteName, name, { category: category, budget: budget,
          trouble: trouble, message: message })
      });
      Logger.log('doPost: auto-reply sent');
    }

    Logger.log('doPost: success');
    return json_({ ok: true });
  } catch (err) {
    // エラーの中身はログにのみ残す（レスポンス本文には詳細を返さない＝秘密情報の漏えい防止）
    Logger.log('doPost: ERROR = ' + (err && err.stack ? err.stack : err));
    return json_({ ok: false, errors: ['送信処理でエラーが発生しました。しばらくしてからもう一度お試しください。'] });
  }
}

/**
 * 【手動実行用】権限承認＆設定チェック
 * Apps Scriptエディタで関数「testSetup」を選び「実行」すると、
 *   - スプレッドシート / メール送信 / プロパティ の権限承認ダイアログが出る → 「許可」
 *   - 必要な Script Properties の設定状況がログに出る（値は表示しません）
 *   - 保存先シートが無ければ作成し、見出し行を用意する
 * 実行後は「表示 → ログ（実行ログ）」で結果を確認してください。
 * ※このテストでは実際のメール送信は行いません（送信可否のクォータのみ確認）。
 */
function testSetup() {
  var out = [];
  var p = PropertiesService.getScriptProperties();
  var admin = p.getProperty('ADMIN_EMAIL');
  var sheetId = p.getProperty('SHEET_ID');

  out.push('— 設定チェック —');
  out.push('ADMIN_EMAIL : ' + (admin ? '設定あり ✔（必須）' : '未設定 ✗（必須：これが無いと管理者通知が届きません）'));
  out.push('SHEET_ID    : ' + (sheetId ? '設定あり ✔' : '未設定（スプレッドシートにバインドされていればOK）'));
  out.push('SHEET_NAME  : ' + (p.getProperty('SHEET_NAME') || '（既定「お問い合わせ」）'));
  out.push('SITE_NAME   : ' + (p.getProperty('SITE_NAME') || '（既定「A@Web Works」）'));

  try {
    var sheet = getSheet_();
    out.push('保存先シート : OK → ' + sheet.getName() + '（現在 ' + sheet.getLastRow() + ' 行）');
  } catch (err) {
    out.push('保存先シート : ✗ ' + err);
  }

  try {
    out.push('メール送信   : OK（本日の残り送信可能数 ' + MailApp.getRemainingDailyQuota() + '）');
  } catch (err) {
    out.push('メール送信   : ✗ ' + err);
  }

  out.push('— 完了。権限ダイアログが出たら「許可」してください。—');
  var msg = out.join('\n');
  Logger.log(msg);
  return msg;
}

function getSheet_() {
  var id = prop_('SHEET_ID', '');
  var ss = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('保存先スプレッドシートが見つかりません（SHEET_ID を設定するか、スプレッドシートにバインドしてください）。');
  var name = prop_('SHEET_NAME', 'お問い合わせ');
  var sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
  } else if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function adminBody_(siteName, now, d) {
  var tz = Session.getScriptTimeZone() || 'Asia/Tokyo';
  var dt = Utilities.formatDate(now, tz, 'yyyy/MM/dd HH:mm');
  var L = [];
  L.push(siteName + ' に新しいお問い合わせが届きました。');
  L.push('');
  L.push('■ 送信日時：' + dt);
  L.push('■ お名前：' + (d.name || '（未入力）'));
  L.push('■ メールアドレス：' + (d.email || '（未入力）'));
  L.push('■ 電話番号：' + (d.tel || '（未入力）'));
  L.push('■ 相談カテゴリ：' + (d.category || '（未選択）'));
  L.push('■ ご予算の目安：' + (d.budget || '（未選択）'));
  L.push('■ 実績掲載キャンペーン：' + (d.campaign || '（未選択）'));
  L.push('');
  L.push('■ 解決したい「めんどくさい」：');
  L.push(d.trouble || '（未入力）');
  L.push('');
  L.push('■ ご相談内容・ご要望：');
  L.push(d.message || '（未入力）');
  L.push('');
  L.push('■ 送信元ページ：' + (d.source || '（不明）'));
  L.push('');
  L.push('※このメールに返信すると、入力者のメールアドレス宛に返信できます。');
  return L.join('\n');
}

function replyBody_(siteName, name, d) {
  var L = [];
  L.push((name || 'お客様') + ' 様');
  L.push('');
  L.push('この度は ' + siteName + ' にお問い合わせいただき、ありがとうございます。');
  L.push('以下の内容でお問い合わせを受け付けました。');
  L.push('担当者より、通常2〜3営業日以内にご返信いたします。いましばらくお待ちください。');
  L.push('');
  L.push('―――――――――――――――');
  if (d.category) L.push('ご相談カテゴリ：' + d.category);
  if (d.budget)   L.push('ご予算の目安：' + d.budget);
  if (d.trouble) {
    L.push('解決したいこと：');
    L.push(d.trouble);
  }
  if (d.message) {
    L.push('ご相談内容：');
    L.push(d.message);
  }
  L.push('―――――――――――――――');
  L.push('');
  L.push('ご相談・お見積りは無料です。「これってできますか？」という段階でも大丈夫です。');
  L.push('追加のご質問があれば、このメールにそのままご返信ください。');
  L.push('');
  L.push('―――――――――――――――');
  L.push(siteName);
  L.push('https://a-webworks.jp/');
  L.push('―――――――――――――――');
  L.push('※このメールは送信専用の自動返信です。お心当たりのない場合は破棄してください。');
  return L.join('\n');
}

function trim_(v) { return (v === null || v === undefined) ? '' : String(v).trim(); }
function isEmail_(v) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v); }
