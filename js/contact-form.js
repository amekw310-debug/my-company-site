/**
 * A@Web Works サイト内お問い合わせフォーム
 * - フロント側バリデーション（必須・メール形式・具体的なエラー文言・該当箇所へフォーカス）
 * - 送信中のボタン無効化／二重送信防止
 * - Google Apps Script（window.AWEB_CONTACT_ENDPOINT）へ text/plain でPOST
 * - 送信完了までページ内で完結（別サイトへ遷移しない）
 */
(function () {
  'use strict';
  var form = document.getElementById('contact-form');
  if (!form) return;

  var endpoint = (window.AWEB_CONTACT_ENDPOINT || '').trim();
  var statusBox = document.getElementById('cf-status');
  var submitBtn = form.querySelector('[type="submit"]');
  var sending = false;

  function byName(n) { return form.querySelector('[name="' + n + '"]'); }
  function valueOf(n) {
    var el = form.querySelector('[name="' + n + '"]');
    if (!el) return '';
    if (el.type === 'radio') {
      var checked = form.querySelector('[name="' + n + '"]:checked');
      return checked ? checked.value : '';
    }
    return (el.value || '').trim();
  }

  function fieldOf(el) { return el ? el.closest('.cf-field') : null; }

  function setError(el, msg) {
    var field = fieldOf(el);
    if (!field) return;
    field.classList.add('cf-field--error');
    var box = field.querySelector('.cf-error');
    if (box) { box.textContent = msg; }
    if (el.setAttribute) el.setAttribute('aria-invalid', 'true');
  }
  function clearError(el) {
    var field = fieldOf(el);
    if (!field) return;
    field.classList.remove('cf-field--error');
    var box = field.querySelector('.cf-error');
    if (box) { box.textContent = ''; }
    if (el.removeAttribute) el.removeAttribute('aria-invalid');
  }

  function isEmail(v) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v); }

  function validate() {
    var firstBad = null;
    // お名前（必須）
    var name = byName('name');
    if (name) {
      if (!name.value.trim()) { setError(name, 'お名前を入力してください。'); firstBad = firstBad || name; }
      else clearError(name);
    }
    // メール（必須・形式）
    var email = byName('email');
    if (email) {
      var ev = email.value.trim();
      if (!ev) { setError(email, 'メールアドレスを入力してください。'); firstBad = firstBad || email; }
      else if (!isEmail(ev)) { setError(email, 'メールアドレスの形式を確認してください（例：example@mail.com）。'); firstBad = firstBad || email; }
      else clearError(email);
    }
    // 電話（任意・入力があれば簡易チェック）
    var tel = byName('tel');
    if (tel && tel.value.trim()) {
      if (!/^[0-9+\-()\s]{8,20}$/.test(tel.value.trim())) { setError(tel, '電話番号は数字で入力してください（任意）。'); firstBad = firstBad || tel; }
      else clearError(tel);
    } else if (tel) { clearError(tel); }
    return firstBad;
  }

  // 入力中にエラーを解除
  form.addEventListener('input', function (e) {
    if (e.target && e.target.closest('.cf-field--error')) clearError(e.target);
  });
  form.addEventListener('change', function (e) {
    if (e.target && e.target.closest('.cf-field--error')) clearError(e.target);
  });

  function showStatus(type, msg) {
    if (!statusBox) return;
    statusBox.className = 'cf-statusbox cf-statusbox--' + type;
    statusBox.textContent = msg;
    statusBox.hidden = false;
  }

  function showSuccess() {
    var done = document.getElementById('cf-done');
    if (done) {
      form.hidden = true;
      done.hidden = false;
      done.setAttribute('tabindex', '-1');
      done.focus();
      done.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      showStatus('ok', '送信しました。ありがとうございます。');
    }
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (sending) return;

    var firstBad = validate();
    if (firstBad) {
      showStatus('err', '入力内容をご確認ください。');
      firstBad.focus();
      firstBad.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (statusBox) statusBox.hidden = true;

    if (!endpoint) {
      showStatus('err', '申し訳ありません。お問い合わせフォームは現在準備中です。お手数ですが InstagramのDM からご連絡ください。');
      return;
    }

    var payload = {
      name: valueOf('name'),
      email: valueOf('email'),
      tel: valueOf('tel'),
      category: valueOf('category'),
      trouble: valueOf('trouble'),
      budget: valueOf('budget'),
      campaign: valueOf('campaign'),
      message: valueOf('message'),
      company: valueOf('company'), // ハニーポット（スパム対策）
      source: location.pathname + location.search,
      ua: navigator.userAgent
    };

    sending = true;
    if (submitBtn) { submitBtn.disabled = true; submitBtn.dataset.label = submitBtn.textContent; submitBtn.textContent = '送信中…'; }
    showStatus('loading', '送信しています…');

    fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    })
      .then(function (r) { return r.json().catch(function () { return { ok: r.ok }; }); })
      .then(function (res) {
        if (res && res.ok) {
          showSuccess();
        } else {
          var msg = (res && res.errors && res.errors.length) ? res.errors.join(' ') : '送信に失敗しました。時間をおいて、もう一度お試しください。';
          showStatus('err', msg);
          reset();
        }
      })
      .catch(function () {
        showStatus('err', '送信に失敗しました。通信環境をご確認のうえ、もう一度お試しください。解決しない場合は InstagramのDM からご連絡ください。');
        reset();
      });

    function reset() {
      sending = false;
      if (submitBtn) { submitBtn.disabled = false; if (submitBtn.dataset.label) submitBtn.textContent = submitBtn.dataset.label; }
    }
  });
})();
