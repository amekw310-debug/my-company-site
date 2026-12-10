/*
 * storage.js
 * IndexedDB による端末内データ保存層。Promiseベースの薄いラッパー。
 * ストア: projects, customers, expenses, invoices, payments, settings(key-value)
 * バックアップ(JSON)・復元・CSV出力・CSVインジェクション対策を含む。
 */
(function (global) {
  'use strict';

  var DB_NAME = 'kantan_koji_kanri';
  var DB_VERSION = 1;
  var APP_VERSION = '1.0.0';
  var STORES = ['projects', 'customers', 'expenses', 'invoices', 'payments', 'settings'];

  var _db = null;

  function openDB() {
    return new Promise(function (resolve, reject) {
      if (_db) { resolve(_db); return; }
      if (!global.indexedDB) {
        reject(new Error('このブラウザはIndexedDBに対応していません。データを保存できません。'));
        return;
      }
      var req = global.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = function (e) {
        var db = e.target.result;
        if (!db.objectStoreNames.contains('projects')) {
          var s = db.createObjectStore('projects', { keyPath: 'id' });
          s.createIndex('customerId', 'customerId', { unique: false });
          s.createIndex('status', 'status', { unique: false });
        }
        if (!db.objectStoreNames.contains('customers')) {
          db.createObjectStore('customers', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('expenses')) {
          var e2 = db.createObjectStore('expenses', { keyPath: 'id' });
          e2.createIndex('projectId', 'projectId', { unique: false });
        }
        if (!db.objectStoreNames.contains('invoices')) {
          var i2 = db.createObjectStore('invoices', { keyPath: 'id' });
          i2.createIndex('projectId', 'projectId', { unique: false });
        }
        if (!db.objectStoreNames.contains('payments')) {
          var p2 = db.createObjectStore('payments', { keyPath: 'id' });
          p2.createIndex('invoiceId', 'invoiceId', { unique: false });
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' });
        }
      };
      req.onsuccess = function (e) { _db = e.target.result; resolve(_db); };
      req.onerror = function (e) { reject(e.target.error || new Error('DBを開けませんでした')); };
    });
  }

  function tx(storeNames, mode) {
    return openDB().then(function (db) {
      return db.transaction(storeNames, mode);
    });
  }

  function reqToPromise(request) {
    return new Promise(function (resolve, reject) {
      request.onsuccess = function () { resolve(request.result); };
      request.onerror = function () { reject(request.error); };
    });
  }

  /* ---------- 基本CRUD ---------- */

  function getAll(store) {
    return tx([store], 'readonly').then(function (t) {
      return reqToPromise(t.objectStore(store).getAll());
    });
  }
  function get(store, id) {
    return tx([store], 'readonly').then(function (t) {
      return reqToPromise(t.objectStore(store).get(id));
    });
  }
  function put(store, obj) {
    return tx([store], 'readwrite').then(function (t) {
      return reqToPromise(t.objectStore(store).put(obj)).then(function () { return obj; });
    });
  }
  function del(store, id) {
    return tx([store], 'readwrite').then(function (t) {
      return reqToPromise(t.objectStore(store)['delete'](id));
    });
  }
  function clearStore(store) {
    return tx([store], 'readwrite').then(function (t) {
      return reqToPromise(t.objectStore(store).clear());
    });
  }
  function byIndex(store, indexName, value) {
    return tx([store], 'readonly').then(function (t) {
      return reqToPromise(t.objectStore(store).index(indexName).getAll(value));
    });
  }

  /* ---------- 設定(key-value) ---------- */

  function getSetting(key, fallback) {
    return get('settings', key).then(function (r) {
      return r && r.value !== undefined ? r.value : fallback;
    });
  }
  function setSetting(key, value) {
    return put('settings', { key: key, value: value });
  }

  /* ---------- ID採番 ---------- */

  // 一意ID（時刻+乱数）
  function newId(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  // 工事番号採番: settings の projectSeq をインクリメント。形式 C-YYYY-000N
  function nextProjectNo() {
    return getSetting('projectSeq', 0).then(function (seq) {
      var next = (parseInt(seq, 10) || 0) + 1;
      return setSetting('projectSeq', next).then(function () {
        var y = new Date().getFullYear();
        return 'C-' + y + '-' + ('000' + next).slice(-4);
      });
    });
  }
  // 請求番号採番
  function nextInvoiceNo() {
    return getSetting('invoiceSeq', 0).then(function (seq) {
      var next = (parseInt(seq, 10) || 0) + 1;
      return setSetting('invoiceSeq', next).then(function () {
        var y = new Date().getFullYear();
        return 'INV-' + y + '-' + ('000' + next).slice(-4);
      });
    });
  }

  /* ---------- 全データ取得（集計・バックアップ用） ---------- */

  function loadAll() {
    return Promise.all([
      getAll('projects'), getAll('customers'), getAll('expenses'),
      getAll('invoices'), getAll('payments'), getAll('settings')
    ]).then(function (arr) {
      var settingsObj = {};
      (arr[5] || []).forEach(function (s) { settingsObj[s.key] = s.value; });
      return {
        projects: arr[0] || [], customers: arr[1] || [], expenses: arr[2] || [],
        invoices: arr[3] || [], payments: arr[4] || [], settings: settingsObj
      };
    });
  }

  /* ---------- JSONバックアップ ---------- */

  function exportBackup() {
    return loadAll().then(function (data) {
      var backup = {
        _format: 'kantan-koji-kanri-backup',
        _version: APP_VERSION,
        _dbVersion: DB_VERSION,
        _exportedAt: new Date().toISOString(),
        data: {
          projects: data.projects,
          customers: data.customers,
          expenses: data.expenses,
          invoices: data.invoices,
          payments: data.payments,
          settings: data.settings
        }
      };
      return backup;
    });
  }

  // バックアップJSONの整合性検証。問題があれば throw。
  function validateBackup(obj) {
    if (!obj || typeof obj !== 'object') throw new Error('ファイルを読み取れませんでした。');
    if (obj._format !== 'kantan-koji-kanri-backup') {
      throw new Error('このアプリのバックアップ形式ではありません。');
    }
    if (!obj.data || typeof obj.data !== 'object') {
      throw new Error('データ部が見つかりません。');
    }
    ['projects', 'customers', 'expenses', 'invoices', 'payments'].forEach(function (k) {
      if (obj.data[k] !== undefined && !Array.isArray(obj.data[k])) {
        throw new Error('データ形式が不正です（' + k + '）。');
      }
    });
    return true;
  }

  // 復元: 既存データを全消去して置き換える
  function restoreBackup(obj) {
    validateBackup(obj);
    var d = obj.data;
    return Promise.all(STORES.map(function (s) { return clearStore(s); }))
      .then(function () {
        var ops = [];
        ['projects', 'customers', 'expenses', 'invoices', 'payments'].forEach(function (k) {
          (d[k] || []).forEach(function (row) { ops.push(put(k, row)); });
        });
        var settings = d.settings || {};
        Object.keys(settings).forEach(function (key) {
          ops.push(setSetting(key, settings[key]));
        });
        return Promise.all(ops);
      });
  }

  // 全データ初期化
  function resetAll() {
    return Promise.all(STORES.map(function (s) { return clearStore(s); }));
  }

  /* ---------- CSV ---------- */

  // CSVインジェクション対策: =,+,-,@ で始まるセルの先頭に ' を付与
  function sanitizeCell(v) {
    if (v === null || v === undefined) return '';
    var s = String(v);
    if (/^[=+\-@\t\r]/.test(s)) {
      s = "'" + s;
    }
    // ダブルクォートエスケープ
    if (/[",\n\r]/.test(s)) {
      s = '"' + s.replace(/"/g, '""') + '"';
    }
    return s;
  }

  // 配列(ヘッダ+行)からCSV文字列を生成。ExcelでのUTF-8文字化け対策にBOM付与。
  function toCSV(headers, rows) {
    var lines = [];
    lines.push(headers.map(sanitizeCell).join(','));
    rows.forEach(function (r) {
      lines.push(r.map(sanitizeCell).join(','));
    });
    // CRLF改行 + BOM（Excel互換）
    return '﻿' + lines.join('\r\n');
  }

  global.Storage = {
    APP_VERSION: APP_VERSION,
    DB_VERSION: DB_VERSION,
    STORES: STORES,
    openDB: openDB,
    getAll: getAll,
    get: get,
    put: put,
    del: del,
    clearStore: clearStore,
    byIndex: byIndex,
    getSetting: getSetting,
    setSetting: setSetting,
    newId: newId,
    nextProjectNo: nextProjectNo,
    nextInvoiceNo: nextInvoiceNo,
    loadAll: loadAll,
    exportBackup: exportBackup,
    validateBackup: validateBackup,
    restoreBackup: restoreBackup,
    resetAll: resetAll,
    sanitizeCell: sanitizeCell,
    toCSV: toCSV
  };
})(typeof window !== 'undefined' ? window : this);
