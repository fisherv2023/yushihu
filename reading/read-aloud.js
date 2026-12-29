/*
 * Static-site read-aloud helper.
 * Paragraph buttons use pre-generated audio when a manifest entry exists;
 * otherwise they fall back to the browser SpeechSynthesis voice.
 */
(function () {
  if (!('speechSynthesis' in window)) {
    window.speakPara = function () {};
    window.stopSpeak = function () {};
    window.hideSel = function () {};
    return;
  }

  var synth = window.speechSynthesis;
  var seq = 0;
  var activeEl = null;
  var selText = '';
  var selLang = 'en-US';
  var audioMap = {};
  var player = null;
  var playingKey = '';

  fetch('audio-manifest.json')
    .then(function (r) { return r.ok ? r.json() : {}; })
    .then(function (m) { audioMap = m || {}; })
    .catch(function () {});

  function pickVoice(lang) {
    var vs = synth.getVoices() || [];
    var exact = vs.filter(function (v) { return v.lang === lang; });
    var pool = exact.length ? exact : vs.filter(function (v) {
      return v.lang.indexOf(lang.split('-')[0]) === 0;
    });
    var prefer = lang === 'zh-CN'
      ? /Tingting|Meijia|Sinji|Google 普通话|Chinese/
      : /Samantha|Alex|Google US English|Google UK English|Daniel|Serena|Ryan/;
    for (var i = 0; i < pool.length; i++) {
      if (prefer.test(pool[i].name)) return pool[i];
    }
    return pool[0] || null;
  }

  function stopSpeak() {
    seq++;
    synth.cancel();
    if (player) {
      player.pause();
      player.currentTime = 0;
      player = null;
    }
    playingKey = '';
    if (activeEl) activeEl.classList.remove('speaking');
    activeEl = null;
  }

  function speakText(text, lang, el) {
    if (el && activeEl === el) {
      stopSpeak();
      return;
    }
    stopSpeak();

    var mySeq = seq;
    activeEl = el || null;
    if (activeEl) activeEl.classList.add('speaking');

    // Split sentences: Chrome can stop a long utterance partway through.
    var parts = text.match(/[^.!?]+[.!?]+["')\]]*|[^.!?]+$/g) || [text];
    parts = parts.map(function (s) { return s.trim(); }).filter(Boolean);
    var i = 0;

    (function next() {
      if (mySeq !== seq) return;
      if (i >= parts.length) {
        if (activeEl) activeEl.classList.remove('speaking');
        activeEl = null;
        return;
      }
      var u = new SpeechSynthesisUtterance(parts[i++]);
      u.lang = lang;
      var v = pickVoice(lang);
      if (v) u.voice = v;
      u.rate = 0.9;
      u.pitch = 1;
      u.onend = next;
      u.onerror = function () {
        if (mySeq === seq && activeEl) {
          activeEl.classList.remove('speaking');
          activeEl = null;
        }
      };
      synth.speak(u);
    })();
  }

  function playAudio(url, el, key) {
    if (player && playingKey === key) {
      stopSpeak();
      return;
    }
    stopSpeak();
    playingKey = key;
    activeEl = el || null;
    if (activeEl) activeEl.classList.add('speaking');

    var a = new Audio(url);
    player = a;
    a.preload = 'none';
    a.onended = function () {
      if (player !== a) return;
      player = null;
      playingKey = '';
      if (activeEl) activeEl.classList.remove('speaking');
      activeEl = null;
    };
    a.onerror = function () {
      if (player !== a) return;
      stopSpeak();
      if (el) speakText(el.innerText.trim(), 'en-US', el);
    };
    var p = a.play();
    if (p && p.catch) {
      p.catch(function () {
        if (player !== a) return;
        stopSpeak();
        if (el) speakText(el.innerText.trim(), 'en-US', el);
      });
    }
  }

  function speakPara(btn) {
    var box = btn.closest('.pb');
    var p = box && box.querySelector('.pe');
    if (!p) return;
    var key = box.getAttribute('data-key');
    var url = key && audioMap[key];
    if (url) {
      playAudio(url, p, key);
      return;
    }
    speakText(p.innerText.trim(), 'en-US', p);
  }

  var bar = document.createElement('div');
  bar.id = 'sel-bar';
  bar.innerHTML = '<button type="button">▶ 朗读所选</button>';
  document.body.appendChild(bar);
  var barBtn = bar.querySelector('button');

  function hideSel() {
    bar.style.display = 'none';
  }

  function showSel() {
    setTimeout(function () {
      var s = window.getSelection();
      if (!s || s.isCollapsed) return hideSel();
      var text = s.toString().trim();
      if (!text) return hideSel();

      var node = s.anchorNode;
      var el = node && (node.nodeType === 3 ? node.parentElement : node);
      var box = el && el.closest ? el.closest('.pe,.pz') : null;
      if (!box) return hideSel();

      selText = text;
      selLang = box.classList.contains('pz') ? 'zh-CN' : 'en-US';
      var r = s.getRangeAt(0).getBoundingClientRect();
      bar.style.display = 'block';
      bar.style.left = Math.max(8, Math.min(window.innerWidth - 150, r.left + r.width / 2 - 60)) + 'px';
      bar.style.top = Math.max(8, r.top - 46) + 'px';
    }, 10);
  }

  bar.addEventListener('mousedown', function (e) { e.preventDefault(); });
  barBtn.addEventListener('click', function () {
    hideSel();
    if (selText) speakText(selText, selLang, null); // null: never toggle-stop a paragraph
  });
  document.addEventListener('mouseup', showSel);
  document.addEventListener('touchend', function () { setTimeout(showSel, 250); });
  document.addEventListener('selectionchange', function () {
    var s = window.getSelection();
    if (!s || s.isCollapsed) hideSel();
  });

  window.speakPara = speakPara;
  window.stopSpeak = stopSpeak;
  window.hideSel = hideSel;
})();
