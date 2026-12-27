/**
 * A@Web Works サイト内お問い合わせフォーム
 * - STEP1 情報入力 → STEP2 内容確認 → STEP3 送信完了 の3ステップ構成
 * - フロント側バリデーション（必須・メール形式・具体的なエラー文言・該当箇所へフォーカス）
 * - STEP1「入力内容を確認する」の時点では送信しない。STEP2「この内容で送信する」でのみ
 *   Google Apps Script（window.AWEB_CONTACT_ENDPOINT）へ text/plain でPOSTする
 * - 送信状態を idle / sending / error で管理（二重送信防止）
 * - STEP1⇔STEP2間はDOM上の入力欄をそのまま残して表示切替するだけなので、
 *   選択状態・入力内容は常に保持される（コピーや再入力は不要）
 * - 送信完了までページ内で完結（別サイトへ遷移しない）
 */
(function () {
  'use strict';
  var form = document.getElementById('contact-form');
  if (!form) return;

  var endpoint = (window.AWEB_CONTACT_ENDPOINT || '').trim();
  var stepsEl = document.getElementById('cf-steps');
  var panelInput = document.getElementById('cf-panel-input');
  var panelConfirm = document.getElementById('cf-panel-confirm');
  var statusBox = document.getElementById('cf-status');
  var confirmStatusBox = document.getElementById('cf-confirm-status');
  var confirmList = document.getElementById('cf-confirm-list');
  var confirmTitle = panelConfirm ? panelConfirm.querySelector('.cf-confirm__title') : null;
  var doneBox = document.getElementById('cf-done');
  var sendBtn = document.getElementById('cf-send-btn');
  var backBtn = document.getElementById('cf-back-btn');
  var sendLabel = sendBtn ? sendBtn.textContent : '';

  var step = 'input';       // 'input' | 'confirm' | 'done'
  var sendState = 'idle';   // 'idle' | 'sending' | 'error'（STEP2でのみ使用）

  // 確認画面に表示する項目（ハニーポット・送信メタ情報は対象外）
  var CONFIRM_FIELDS = [
    { name: 'name', label: 'お名前' },
    { name: 'email', label: 'メールアドレス' },
    { name: 'tel', label: '電話番号' },
    { name: 'category', label: 'ご相談カテゴリ' },
    { name: 'trouble', label: '解決したいこと' },
    { name: 'budget', label: 'ご予算の目安' },
    { name: 'campaign', label: '実績掲載キャンペーンの希望' },
    { name: 'message', label: 'ご相談内容・ご要望' }
  ];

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

  function focusNoScroll(el) {
    if (!el) return;
    try { el.focus({ preventScroll: true }); } catch (e1) { try { el.focus(); } catch (e2) {} }
  }

  function scrollToSteps() {
    if (stepsEl && stepsEl.scrollIntoView) {
      stepsEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  /** ステップ表示（1/2/3）の見た目を現在のstepに合わせて更新する */
  function updateStepsUI() {
    if (!stepsEl) return;
    var order = ['input', 'confirm', 'done'];
    var curIdx = order.indexOf(step);
    var items = stepsEl.querySelectorAll('.cf-step');
    items.forEach(function (li) {
      var s = li.getAttribute('data-step');
      var idx = order.indexOf(s);
      li.classList.remove('is-active', 'is-done');
      if (idx === curIdx) li.classList.add('is-active');
      else if (idx < curIdx) li.classList.add('is-done');
    });
    var lines = stepsEl.querySelectorAll('.cf-step__line');
    lines.forEach(function (line, i) {
      // 0番目の線は STEP1→2、1番目は STEP2→3
      line.classList.toggle('is-done', i < curIdx);
    });
  }

  /** STEP1の入力内容を安全に（HTMLとして解釈させず）確認カードへ描画する */
  function renderConfirm() {
    if (!confirmList) return;
    confirmList.textContent = '';
    CONFIRM_FIELDS.forEach(function (f) {
      var v = valueOf(f.name);
      var row = document.createElement('div');
      row.className = 'cf-confirm__row';
      var dt = document.createElement('dt');
      dt.textContent = f.label;
      var dd = document.createElement('dd');
      if (v) {
        dd.textContent = v; // textContentのためHTMLとして解釈されない。改行はCSS(white-space:pre-wrap)で表示
      } else {
        dd.textContent = '未入力';
        dd.classList.add('is-empty');
      }
      row.appendChild(dt);
      row.appendChild(dd);
      confirmList.appendChild(row);
    });
  }

  function setInputStatus(kind, message) {
    if (!statusBox) return;
    if (kind === 'error') {
      statusBox.className = 'cf-statusbox cf-statusbox--err';
      statusBox.textContent = message || '入力内容をご確認ください。';
      statusBox.hidden = false;
    } else {
      statusBox.hidden = true;
      statusBox.textContent = '';
      statusBox.className = 'cf-statusbox';
    }
  }

  /** STEP2（確認画面）の送信中・エラー表示とボタン状態を一元管理する */
  function setConfirmUI(next, message) {
    sendState = next;
    if (sendBtn) {
      sendBtn.disabled = (next === 'sending');
      sendBtn.textContent = (next === 'sending') ? '送信中…' : sendLabel;
    }
    if (backBtn) {
      backBtn.disabled = (next === 'sending');
    }
    if (confirmStatusBox) {
      if (next === 'sending') {
        confirmStatusBox.className = 'cf-statusbox cf-statusbox--loading';
        confirmStatusBox.textContent = '送信しています…';
        confirmStatusBox.hidden = false;
      } else if (next === 'error') {
        confirmStatusBox.className = 'cf-statusbox cf-statusbox--err';
        confirmStatusBox.textContent = message || '送信に失敗しました。';
        confirmStatusBox.hidden = false;
      } else {
        confirmStatusBox.hidden = true;
        confirmStatusBox.textContent = '';
        confirmStatusBox.className = 'cf-statusbox';
      }
    }
  }

  function goToConfirm() {
    step = 'confirm';
    renderConfirm();
    setConfirmUI('idle');
    if (panelInput) panelInput.hidden = true;
    if (panelConfirm) panelConfirm.hidden = false;
    updateStepsUI();
    scrollToSteps();
    focusNoScroll(confirmTitle);
    if (typeof gtag === 'function') gtag('event', 'form_confirm');
  }

  function goToInput() {
    if (sendState === 'sending') return; // 送信中は戻れない
    step = 'input';
    setConfirmUI('idle');
    if (panelConfirm) panelConfirm.hidden = true;
    if (panelInput) panelInput.hidden = false;
    updateStepsUI();
    scrollToSteps();
    focusNoScroll(panelInput);
  }

  function showDone() {
    step = 'done';
    form.hidden = true; // STEP1・STEP2（送信ボタン・ステータスも含め）をまとめて非表示にする
    updateStepsUI();
    if (doneBox) {
      doneBox.hidden = false;
      doneBox.setAttribute('tabindex', '-1');
      doneBox.focus();
      doneBox.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    // GA4：Apps Scriptから正常な成功応答（res.ok）を確認した場合のみ、ここで1回だけ発火する
    if (typeof gtag === 'function') gtag('event', 'generate_lead');
  }

  if (backBtn) {
    backBtn.addEventListener('click', function () {
      goToInput();
    });
  }

  function doSend() {
    if (sendState === 'sending') return; // 二重送信防止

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

    setConfirmUI('sending');

    fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    })
      .then(function (r) { return r.json().catch(function () { return { ok: r.ok }; }); })
      .then(function (res) {
        if (res && res.ok) {
          showDone();
        } else {
          var msg = (res && res.errors && res.errors.length) ? res.errors.join(' ') : '送信に失敗しました。時間をおいて、もう一度お試しください。';
          setConfirmUI('error', msg);
        }
      })
      .catch(function () {
        // サーバーから応答が得られなかった場合、実際には保存されている可能性もゼロではないため、
        // 安易な連続再送信は避けるよう明示した上で、再送信ボタン自体は押せる状態に戻す。
        setConfirmUI('error', '送信に失敗しました。通信環境をご確認のうえ、少し時間をおいてから再度お試しください。短時間に何度も送信すると、内容が重複して届く場合があります。解決しない場合は InstagramのDM からご連絡ください。');
      });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();

    if (step === 'confirm') {
      doSend();
      return;
    }

    if (step !== 'input') return;

    var firstBad = validate();
    if (firstBad) {
      setInputStatus('error', '入力内容をご確認ください。');
      firstBad.focus();
      firstBad.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    if (!endpoint) {
      setInputStatus('error', '申し訳ありません。お問い合わせフォームは現在準備中です。お手数ですが InstagramのDM からご連絡ください。');
      return;
    }

    setInputStatus('idle');
    goToConfirm();
  });
})();
