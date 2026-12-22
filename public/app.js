(function(){
"use strict";

function h(tag, attrs, kids){
  var el = document.createElement(tag);
  attrs = attrs || {};
  for (var k in attrs){
    if (k === 'text') el.textContent = attrs[k];
    else if (k === 'html') el.innerHTML = attrs[k];
    else if (k.indexOf('on') === 0 && typeof attrs[k] === 'function') el.addEventListener(k.slice(2), attrs[k]);
    else el.setAttribute(k, attrs[k]);
  }
  (kids || []).forEach(function(c){ if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
  return el;
}
function uid(){ return Math.random().toString(36).slice(2) + Date.now().toString(36); }
/* pick feminine/masculine phrasing by cfg.gender ('female' default, 'male' for a guy) */
function gt(cfg, fem, masc){ return (cfg.gender === 'male') ? masc : fem; }
function arDigits(n){ return String(n).replace(/\d/g, function(d){ return '٠١٢٣٤٥٦٧٨٩'[d]; }); }
var COLORS = ['#ff5d73','#ffc94d','#4fd1c5','#6bb6ff','#b98aff','#ff9a4d'];

/* ---------- config ---------- */
function defaultCfg(){
  return {
    theme: 'birthday',
    gender: 'female',
    secret: 'birthday',
    hint: 'اللي بنقوله كل سنة 🎂',
    heroTitle: 'happy birthday',
    name: 'my fav person',
    heroSub: 'النهاردة يومك إنتِ',
    heroPhoto: '',
    birthDate: '2000-05-29',
    letterTitle: 'كل سنة وإنتِ طيبة',
    letter: [
      'النهاردة يوم مميز عشان فيه اتولد أحلى شخص في حياتي.',
      'بتمنالك سنة مليانة فرح وأحلام بتتحقق.',
      'ودايمًا أكون جنبك في كل لحظة حلوة.'
    ],
    cakeTitle: 'اطفي الشموع',
    cakeHint: 'دوسي على كل شمعة عشان تطفيها',
    wishLine: 'يارب أمنيتك تتحقق 🎉',
    photosTitle: 'ذكرياتنا',
    photos: [],
    wishesTitle: 'فرقعي البالونات',
    wishesSub: 'كل بالونة جواها أمنية ليكِ',
    wishes: ['كل سنة وإنتِ أحلى', 'يارب السنة دي تبقى أجمل سنة', 'ضحكتك تفضل منورة', 'تتحقق كل أحلامك'],
    countTitle: 'لحد عيد ميلادك الجاي',
    todayLine: 'النهاردة عيد ميلادك 🎉',
    finalLine: 'كل سنة وإنتِ أغلى حاجة عندي 🎂',
    replyEnabled: true,
    replyTitle: 'اكتبيلي رد'
  };
}
function normalize(c){
  var d = defaultCfg(); c = c || {};
  var o = {};
  for (var k in d) o[k] = (c[k] === undefined || c[k] === null) ? d[k] : c[k];
  if (!Array.isArray(o.letter)) o.letter = d.letter;
  ['photos','wishes'].forEach(function(k){ if (!Array.isArray(o[k])) o[k] = d[k]; });
  o.photos.forEach(function(p){ if (!p.id) p.id = uid(); });
  return o;
}

var PW_KEY = 'bdaygift_pw';
function savedPw(){ try{ var v = sessionStorage.getItem(PW_KEY); if (v) return v; }catch(e){} return window.__bdpw || ''; }
function setSavedPw(v){ window.__bdpw = v || ''; try{ sessionStorage.setItem(PW_KEY, v || ''); }catch(e){} }

function isDashPath(){ return /^\/dashboard\/?$/.test(location.pathname); }
function loadCfg(){
  function seed(){ return fetch('/seed.json').then(function(r){ return r.ok ? r.json() : {}; }).then(normalize).catch(function(){ return normalize({}); }); }
  var early = window.__cfgP; window.__cfgP = null;
  return (early || fetch('/api/config')).then(function(r){ return r.json(); }).then(function(j){ return (j && j.cfg) ? normalize(j.cfg) : seed(); }).catch(seed);
}
function saveCfg(cfg){
  return fetch('/api/config', { method:'PUT', headers:{'content-type':'application/json','x-password':savedPw()}, body: JSON.stringify(cfg) })
    .then(function(r){ if (!r.ok) return r.json().then(function(j){ throw new Error(j.error || 'save_failed'); }); return r.json(); });
}
function uploadMedia(file){
  return new Promise(function(resolve, reject){
    if (!/^image\//.test(file.type)) { reject(new Error('bad_type')); return; }
    var img = new Image(), reader = new FileReader();
    reader.onload = function(){
      img.onload = function(){
        var max = 900, w = img.width, hh = img.height;
        if (w > max || hh > max){ var sc = max / Math.max(w, hh); w = Math.round(w*sc); hh = Math.round(hh*sc); }
        var cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
        cv.getContext('2d').drawImage(img, 0, 0, w, hh);
        cv.toBlob(function(blob){
          fetch('/api/media', { method:'POST', headers:{'content-type':'image/jpeg','x-password':savedPw()}, body: blob })
            .then(function(r){ if (!r.ok) return r.json().then(function(j){ throw new Error(j.error || 'upload_failed'); }); return r.json(); })
            .then(function(j){ resolve(j.url); }).catch(reject);
        }, 'image/jpeg', .8);
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/* ---------- confetti ---------- */
var confettiBits = [], confettiRun = false;

// نغمة "Happy Birthday" بالـ WebAudio (من غير ملفات)
var _ac = null;
function tone(f, t0, d, vol){
  try {
    _ac = _ac || new (window.AudioContext || window.webkitAudioContext)();
    var o = _ac.createOscillator(), g = _ac.createGain();
    o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, _ac.currentTime + t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.18, _ac.currentTime + t0 + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, _ac.currentTime + t0 + d);
    o.connect(g); g.connect(_ac.destination); o.start(_ac.currentTime + t0); o.stop(_ac.currentTime + t0 + d + 0.05);
  } catch (e) {}
}
function playBirthdayTune(){
  var N = { C:262, D:294, E:330, F:349, G:392, A:440, B:494, C2:523 };
  var seq = [['G',.3],['G',.2],['A',.5],['G',.5],['C2',.5],['B',1],
             ['G',.3],['G',.2],['A',.5],['G',.5],['D',.5],['C2',1]];
  var t = 0; seq.forEach(function(n){ tone(N[n[0]], t, n[1] * 0.9 + 0.1); t += n[1] * 0.9; });
}
function burst(x, y, n){
  var cv = document.getElementById('confetti'); if (!cv) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  var ctx = cv.getContext('2d');
  cv.width = innerWidth; cv.height = innerHeight;
  x = x == null ? cv.width / 2 : x; y = y == null ? cv.height * .35 : y;
  for (var i = 0; i < (n || 110); i++){
    var a = Math.random() * Math.PI * 2, s = 3 + Math.random() * 8;
    confettiBits.push({ x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 5, w: 6 + Math.random() * 6, hh: 4 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: COLORS[i % COLORS.length], life: 0 });
  }
  if (confettiRun) return;
  confettiRun = true;
  (function tick(){
    ctx.clearRect(0, 0, cv.width, cv.height);
    confettiBits = confettiBits.filter(function(p){ return p.y < cv.height + 20 && p.life < 260; });
    confettiBits.forEach(function(p){
      p.life++; p.vy += .22; p.vx *= .992; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.w/2, -p.hh/2, p.w, p.hh); ctx.restore();
    });
    if (confettiBits.length) requestAnimationFrame(tick);
    else { confettiRun = false; ctx.clearRect(0, 0, cv.width, cv.height); }
  })();
}

/* ---------- artwork ---------- */
function balloonSvg(color, withString){
  return '<svg viewBox="0 0 60 96" aria-hidden="true"><path d="M30 2C14 2 5 15 5 29c0 17 14 31 25 35 11-4 25-18 25-35C55 15 46 2 30 2Z" fill="' + color + '"/>'
    + '<ellipse cx="20" cy="20" rx="6" ry="10" fill="#fff" opacity=".35" transform="rotate(-20 20 20)"/>'
    + '<path d="M26 64h8l-4 7z" fill="' + color + '"/>'
    + (withString === false ? '' : '<path d="M30 71c-6 8 6 14 0 24" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="1.6"/>') + '</svg>';
}
function clusterSvg(){
  return '<svg class="bal-cluster" viewBox="0 0 190 170" aria-hidden="true">'
    + '<g transform="translate(6 18) rotate(-12 45 50) scale(1.05)">' + balloonSvg('#ff5d73').replace(/<svg[^>]*>|<\/svg>/g, '') + '</g>'
    + '<g transform="translate(112 12) rotate(12 45 50) scale(1.05)">' + balloonSvg('#4fd1c5').replace(/<svg[^>]*>|<\/svg>/g, '') + '</g>'
    + '<g transform="translate(58 0) scale(1.15)">' + balloonSvg('#ffc94d').replace(/<svg[^>]*>|<\/svg>/g, '') + '</g></svg>';
}
function buntingSvg(){
  var n = 9, w = 400, pts = '', string = 'M0 6Q200 46 400 6';
  for (var i = 0; i < n; i++){
    var t = (i + .5) / n, x = w * t, y = (1-t)*(1-t)*6 + 2*(1-t)*t*26 + t*t*6;
    pts += '<polygon points="' + (x-15) + ',' + y.toFixed(1) + ' ' + (x+15) + ',' + y.toFixed(1) + ' ' + x + ',' + (y+34).toFixed(1) + '" fill="' + COLORS[i % COLORS.length] + '"/>';
  }
  return '<svg class="bunting" viewBox="0 0 400 64" preserveAspectRatio="none" aria-hidden="true"><path d="' + string + '" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2"/>' + pts + '</svg>';
}
var LOCK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"><rect x="5" y="11" width="14" height="10" rx="2.5" fill="#ffc94d" stroke="#ffc94d"/><path d="M8 11V8a4 4 0 018 0v3"/></svg>';
var EYE_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="#8a6f9a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
var EYE_OFF_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="#8a6f9a" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M10.6 5.2A10.6 10.6 0 0112 5c7 0 11 7 11 7a18 18 0 01-3.6 4.4M6.5 6.6C3.4 8.6 1 12 1 12s4 7 11 7c1.4 0 2.7-.3 3.9-.8M9.5 9.6a3 3 0 004.2 4.2"/></svg>';
var HINT_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="#ff5d73" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.01"/></svg>';

/* date helpers */
function parseBirth(s){
  var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || '');
  return m ? { y: +m[1], m: +m[2] - 1, d: +m[3] } : null;
}
function nextBirthday(b, now){
  var t = new Date(now.getFullYear(), b.m, b.d);
  var today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (t.getTime() < today.getTime()) t = new Date(now.getFullYear() + 1, b.m, b.d);
  return t;
}

/* ================= GIFT VIEW ================= */
var timer = null;
function mountGift(root, cfg){
  if (timer) { clearInterval(timer); timer = null; }
  root.innerHTML = '';
  var birth = parseBirth(cfg.birthDate);

  /* gate */
  var gate = h('section', { class: 'gate' });
  var input = h('input', { type: 'password', placeholder: 'Password', autocomplete: 'off', 'aria-label': 'كلمة السر' });
  var eyeBtn = h('button', { class: 'iconBtn', type: 'button', 'aria-label': 'إظهار السر', html: EYE_SVG, onclick: function(){
    var show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    eyeBtn.innerHTML = show ? EYE_OFF_SVG : EYE_SVG;
  } });
  var msg = h('div', { class: 'msg', role: 'status' });
  var hint = h('div', { class: 'hintTxt', hidden: '' }, ['تلميحة: ' + cfg.hint]);
  var top = cfg.heroPhoto ? h('img', { class: 'avatar', src: cfg.heroPhoto, alt: '', fetchpriority: 'high', decoding: 'async' }) : h('div', { html: clusterSvg() }).firstChild;
  var card = h('div', { class: 'card gateCard' }, [
    top,
    h('div', { class: 'script', text: cfg.heroTitle }),
    h('div', { class: 'toName', text: cfg.name }),
    h('div', { class: 'heroSub', text: cfg.heroSub }),
    h('div', { class: 'passRow' }, [
      input, eyeBtn,
      h('button', { class: 'iconBtn', type: 'button', 'aria-label': 'تلميحة', html: HINT_SVG, onclick: function(){ hint.hidden = !hint.hidden; } })
    ]),
    h('button', { class: 'unlock', type: 'button', onclick: tryUnlock, html: LOCK_SVG + '<span>' + gt(cfg, 'افتحي', 'افتح') + '</span>' }),
    msg, hint
  ]);
  gate.appendChild(h('div', { html: buntingSvg() }).firstChild);
  gate.appendChild(card);
  root.appendChild(gate);
  input.addEventListener('keydown', function(ev){ if (ev.key === 'Enter') tryUnlock(); });

  function tryUnlock(){
    if ((input.value || '').trim().toLowerCase() === String(cfg.secret).trim().toLowerCase()){
      gate.hidden = true;
      story.hidden = false;
      window.scrollTo(0, 0);
      burst(null, null, 140);
    } else {
      msg.textContent = gt(cfg, 'مش دي، جربي تاني 🙂', 'مش دي، جرب تاني 🙂');
    }
  }

  /* story */
  var story = h('div', { class: 'story', hidden: '' });
  root.appendChild(story);
  story.appendChild(h('div', { html: buntingSvg() }).firstChild);
  if (cfg.heroPhoto) story.appendChild(h('img', { class: 'avatar storyAv', src: cfg.heroPhoto, alt: '', loading: 'lazy', decoding: 'async' }));

  // letter
  story.appendChild(h('section', { class: 'card letter' }, [
    h('h2', { text: cfg.letterTitle }),
    h('p', { text: cfg.letter.join('\n') }),
    h('button', { class: 'moreBtn', type: 'button', text: gt(cfg, 'كمّلي ↓', 'كمّل ↓'), onclick: function(){ cakeSec.scrollIntoView({ behavior: 'smooth', block: 'start' }); } })
  ]));

  // cake
  var cakeSec = h('section', { class: 'sec' });
  cakeSec.appendChild(h('h2', { class: 'secTitle', text: cfg.cakeTitle }));
  cakeSec.appendChild(h('p', { class: 'secSub', text: cfg.cakeHint }));
  var wrap = h('div', { class: 'cakeWrap' });
  var candles = h('div', { class: 'candles' });
  var age = 5;
  if (birth){ var nb = nextBirthday(birth, new Date()); age = nb.getFullYear() - birth.y; }
  var count = Math.max(1, Math.min(7, age));
  var left = count;
  var relight = h('button', { type: 'button', class: 'relight', text: 'ولّع الشموع تاني 🕯️', hidden: 'hidden', onclick: function(){
    cakeSec.querySelectorAll('.candle.out').forEach(function(c){ c.classList.remove('out'); });
    left = count; wishLine.textContent = ''; relight.hidden = true;
  } });
  var wishLine = h('div', { class: 'wishLine', 'aria-live': 'polite' });
  for (var i = 0; i < count; i++){
    (function(i){
      var pct = count === 1 ? 50 : 6 + i * (88 / (count - 1));
      var c = h('button', { class: 'candle', type: 'button', 'aria-label': 'شمعة', style: 'left:calc(' + pct + '% - 5px)' }, [ h('i', { class: 'flame' }) ]);
      c.addEventListener('click', function(){
        if (c.classList.contains('out')) return;
        c.classList.add('out'); left--; tone(660, 0, 0.12, 0.08);
        var r = c.getBoundingClientRect();
        burst(r.left + r.width / 2, r.top, 16);
        if (left === 0){ wishLine.textContent = cfg.wishLine; playBirthdayTune(); relight.hidden = false; setTimeout(function(){ burst(null, null, 170); }, 250); }
      });
      candles.appendChild(c);
    })(i);
  }
  wrap.appendChild(candles);
  wrap.appendChild(h('div', { class: 'tier t1' }));
  wrap.appendChild(h('div', { class: 'tier t2' }));
  wrap.appendChild(h('div', { class: 'tier t3' }, [ h('div', { class: 'dots' }) ]));
  wrap.appendChild(h('div', { class: 'plate' }));
  cakeSec.appendChild(wrap);
  cakeSec.appendChild(wishLine);
  cakeSec.appendChild(relight);
  story.appendChild(cakeSec);

  // photos
  if (cfg.photos.length){
    var ps = h('section', { class: 'sec' });
    ps.appendChild(h('h2', { class: 'secTitle', text: cfg.photosTitle }));
    var strip = h('div', { class: 'photos', tabindex: '0', 'aria-label': 'الصور' });
    cfg.photos.forEach(function(p, i){
      strip.appendChild(h('div', { class: 'pol', style: '--r:' + ((i % 3 - 1) * 2.4) + 'deg' }, [
        h('img', { src: p.src, alt: p.caption || '', loading: 'lazy', decoding: 'async' }),
        h('p', { text: p.caption || '' })
      ]));
    });
    ps.appendChild(strip);
    function slide(dir){ strip.scrollBy({ left: dir * (strip.clientWidth * .7), behavior: 'smooth' }); }
    strip.addEventListener('keydown', function(ev){ if (ev.key === 'ArrowLeft') slide(-1); if (ev.key === 'ArrowRight') slide(1); });
    ps.appendChild(h('div', { class: 'arrows' }, [
      h('button', { type: 'button', 'aria-label': 'السابق', text: '→', onclick: function(){ slide(1); } }),
      h('button', { type: 'button', 'aria-label': 'التالي', text: '←', onclick: function(){ slide(-1); } })
    ]));
    story.appendChild(ps);
  }

  // wishes
  if (cfg.wishes.length){
    var ws = h('section', { class: 'sec' });
    ws.appendChild(h('h2', { class: 'secTitle', text: cfg.wishesTitle }));
    ws.appendChild(h('p', { class: 'secSub', text: cfg.wishesSub }));
    var card2 = h('div', { class: 'wishCard idle', 'aria-live': 'polite', text: gt(cfg, 'دوسي على أي بالونة', 'دوس على أي بالونة') });
    var row = h('div', { class: 'wishes' });
    cfg.wishes.forEach(function(w, i){
      var b = h('button', { class: 'bal', type: 'button', 'aria-label': 'بالونة', style: '--d:' + (i * .35) + 's', html: balloonSvg(COLORS[i % COLORS.length]) });
      b.addEventListener('click', function(){
        var r = b.getBoundingClientRect();
        burst(r.left + r.width / 2, r.top + r.height / 3, 26);
        b.classList.add('pop');
        card2.classList.remove('idle'); card2.textContent = w;
        setTimeout(function(){ b.style.visibility = 'hidden'; }, 280);
      });
      row.appendChild(b);
    });
    ws.appendChild(row); ws.appendChild(card2);
    story.appendChild(ws);
  }

  // countdown
  if (birth){
    var cs = h('section', { class: 'sec' });
    cs.appendChild(h('h2', { class: 'secTitle', text: cfg.countTitle }));
    var tiles = { d: h('b'), h: h('b'), m: h('b'), s: h('b') };
    var grid = h('div', { class: 'tiles' }, [
      h('div', { class: 'tile' }, [tiles.d, h('span', { text: 'يوم' })]),
      h('div', { class: 'tile' }, [tiles.h, h('span', { text: 'ساعة' })]),
      h('div', { class: 'tile' }, [tiles.m, h('span', { text: 'دقيقة' })]),
      h('div', { class: 'tile' }, [tiles.s, h('span', { text: 'ثانية' })])
    ]);
    var todayEl = h('div', { class: 'today', hidden: '', text: cfg.todayLine });
    cs.appendChild(grid); cs.appendChild(todayEl);
    story.appendChild(cs);
    var tick = function(){
      var now = new Date();
      var isToday = now.getMonth() === birth.m && now.getDate() === birth.d;
      todayEl.hidden = !isToday; grid.hidden = isToday;
      var diff = Math.max(0, Math.floor((nextBirthday(birth, now).getTime() - now.getTime()) / 1000));
      tiles.d.textContent = arDigits(Math.floor(diff / 86400));
      tiles.h.textContent = arDigits(Math.floor(diff % 86400 / 3600));
      tiles.m.textContent = arDigits(Math.floor(diff % 3600 / 60));
      tiles.s.textContent = arDigits(diff % 60);
    };
    tick(); timer = setInterval(tick, 1000);
  }

  // ending
  story.appendChild(h('p', { class: 'finalLine', text: cfg.finalLine }));
  if (cfg.replyEnabled){
    var ta = h('textarea', { placeholder: gt(cfg, 'اكتبي اللي في قلبك...', 'اكتب اللي في قلبك...'), 'aria-label': cfg.replyTitle });
    var note = h('div', { class: 'ok' });
    story.appendChild(h('section', { class: 'card reply' }, [
      h('h3', { text: cfg.replyTitle }), ta,
      h('button', { class: 'moreBtn', type: 'button', text: gt(cfg, 'ابعتي 💌', 'ابعت 💌'), onclick: function(){
        var v = (ta.value || '').trim(); if (!v) return;
        fetch('/api/replies', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: v }) })
          .then(function(r){ if (!r.ok) throw 0; ta.value = ''; note.textContent = gt(cfg, 'اتبعتت ❤️', 'اتبعت ❤️'); })
          .catch(function(){ note.textContent = gt(cfg, 'حصل خطأ، جربي تاني', 'حصل خطأ، جرب تاني'); });
      } }), note
    ]));
  }
  story.appendChild(h('button', { class: 'again', type: 'button', text: 'نقراها تاني ↑', onclick: function(){ window.scrollTo({ top: 0, behavior: 'smooth' }); } }));
}

/* ================= DASHBOARD ================= */
function mountDash(root, cfg) {
  root.innerHTML = "";
  var dirty = false;
  var dash = h("div", { class: "dash dx" });
  root.appendChild(dash);

  /* ---------- save bar state ---------- */
  var saveSt = h("span", {
    class: "dxSt",
    role: "status",
    "aria-live": "polite",
    text: "كل حاجة محفوظة",
  });
  var saveBtn = h("button", {
    class: "btn red dxSave",
    type: "button",
    text: "حفظ التعديلات",
  });
  function markDirty() {
    if (!dirty) {
      dirty = true;
    }
    saveSt.textContent = "فيه تعديلات لسه متحفظتش";
    saveSt.className = "dxSt warn";
  }
  window.onbeforeunload = function () {
    return dirty ? "فيه تعديلات لسه متحفظتش" : undefined;
  };

  /* ---------- header ---------- */
  var giftUrl = isDashPath() ? location.origin + "/" : location.href.split("#")[0];
  dash.appendChild(
    h("div", { class: "dashHead" }, [
      h("div", {}, [
        h("h1", { text: "لوحة التحكم" }),
        h("p", {
          class: "help",
          text: 'الأقسام مترتبة زي ما بتظهر في الهدية من فوق لتحت. عدّل وبعدها دوس "حفظ التعديلات".',
        }),
      ]),
      h("div", { class: "dxHeadBtns" }, [
        h("button", {
          class: "btn ghost",
          type: "button",
          text: "👁 معاينة الهدية",
          onclick: openPreview,
        }),
        h("button", {
          class: "btn ghost",
          type: "button",
          text: "خروج",
          onclick: function () {
            if (dirty && !confirm("فيه تعديلات لسه متحفظتش. تخرج من غير حفظ؟"))
              return;
            window.onbeforeunload = null;
            setSavedPw("");
            if (isDashPath()) {
              location.href = "/";
            } else {
              location.hash = "";
              location.reload();
            }
          },
        }),
      ]),
    ]),
  );

  /* ---------- building blocks ---------- */
  var fidN = 0;
  function fid() {
    fidN++;
    return "dx" + fidN;
  }

  function group(icon, title, open) {
    var sum = h("span", { class: "dxSum" });
    var d = h("details", { class: "dxGroup" });
    if (open) d.setAttribute("open", "");
    d.appendChild(
      h("summary", {}, [
        h("span", { class: "dxIco", "aria-hidden": "true", text: icon }),
        h("span", { class: "dxTtl", text: title }),
        sum,
      ]),
    );
    var body = h("div", { class: "dxBody" });
    d.appendChild(body);
    dash.appendChild(d);
    body.setSummary = function (t) {
      sum.textContent = t || "";
    };
    return body;
  }
  function field(parent, label, value, onInput, multi, type, hintTxt) {
    var id = fid();
    var inp = h(
      multi ? "textarea" : "input",
      multi ? { id: id } : { id: id, type: type || "text" },
    );
    inp.value = value || "";
    inp.addEventListener("input", function () {
      onInput(inp.value);
      markDirty();
    });
    parent.appendChild(h("label", { for: id, text: label }));
    parent.appendChild(inp);
    if (hintTxt) parent.appendChild(h("p", { class: "help", text: hintTxt }));
    return inp;
  }
  function note(parent, text) {
    var p = h("p", { class: "help", text: text });
    parent.appendChild(p);
    return p;
  }

  /* move helper: swaps neighbours in an array */
  function mover(arr, i, d, redraw) {
    return function () {
      var j = i + d;
      if (j < 0 || j >= arr.length) return;
      var t = arr[i];
      arr[i] = arr[j];
      arr[j] = t;
      markDirty();
      redraw();
    };
  }
  function actions(arr, i, redraw, delLabel) {
    var up = h("button", { class: "dxMini", type: "button", "aria-label": "فوق", title: "فوق", text: "↑ فوق", onclick: mover(arr, i, -1, redraw) });
    var dn = h("button", { class: "dxMini", type: "button", "aria-label": "تحت", title: "تحت", text: "↓ تحت", onclick: mover(arr, i, 1, redraw) });
    up.disabled = i === 0;
    dn.disabled = i === arr.length - 1;
    return h("div", { class: "dxActs" }, [
      up,
      dn,
      h("button", { class: "dxMini del", type: "button", "aria-label": delLabel || "حذف", title: "حذف", text: "✕ حذف", onclick: function () { arr.splice(i, 1); markDirty(); redraw(); } }),
    ]);
  }

  /* drop zone + file picker; onUrl called for each uploaded image URL, in order */
  function dropzone(parent, label, onUrl, multiple) {
    var st = h("div", {
      class: "dxUpSt",
      role: "status",
      "aria-live": "polite",
    });
    var fi = h("input", {
      type: "file",
      accept: "image/*",
      hidden: "",
      "aria-label": label,
    });
    if (multiple) fi.setAttribute("multiple", "");
    var zone = h("button", { class: "dxDrop", type: "button" }, [
      h("span", { class: "dxDropIco", "aria-hidden": "true", text: "📷" }),
      h("strong", { text: label }),
      h("small", {
        text: multiple
          ? "دوس هنا أو اسحب الصور وسيبها (ممكن أكتر من واحدة)"
          : "دوس هنا أو اسحب الصورة وسيبها",
      }),
    ]);
    function run(files) {
      files = files.filter(function (f) {
        return (
          /^image\//.test(f.type) ||
          /\.(jpe?g|png|webp|gif|heic)$/i.test(f.name)
        );
      });
      if (!multiple) files = files.slice(0, 1);
      if (!files.length) {
        st.textContent = "ده مش ملف صورة.";
        st.className = "dxUpSt bad";
        return;
      }
      var p = Promise.resolve(),
        failed = [],
        done = 0;
      zone.disabled = true;
      files.forEach(function (f, i) {
        p = p
          .then(function () {
            st.className = "dxUpSt";
            st.textContent =
              "بيرفع " +
              arDigits(i + 1) +
              " من " +
              arDigits(files.length) +
              "…";
            return uploadMedia(f)
              .then(onUrl)
              .then(function () {
                done++;
              });
          })
          .catch(function () {
            failed.push(f.name);
          });
      });
      p.then(function () {
        zone.disabled = false;
        fi.value = "";
        if (failed.length) {
          st.className = "dxUpSt bad";
          st.textContent =
            "اترفع " +
            arDigits(done) +
            " من " +
            arDigits(files.length) +
            ". ماترفعش: " +
            failed.join("، ") +
            " (جرّب تاني، أو حوّل الصورة لـ JPG)";
        } else {
          st.className = "dxUpSt good";
          st.textContent = done ? "اترفعت ✅ ما تنساش تدوس حفظ" : "";
        }
      });
    }
    fi.addEventListener("change", function () {
      run(Array.prototype.slice.call(fi.files || []));
    });
    zone.addEventListener("click", function () {
      fi.click();
    });
    ["dragenter", "dragover"].forEach(function (ev) {
      zone.addEventListener(ev, function (e) {
        e.preventDefault();
        zone.classList.add("over");
      });
    });
    ["dragleave", "drop"].forEach(function (ev) {
      zone.addEventListener(ev, function (e) {
        e.preventDefault();
        zone.classList.remove("over");
      });
    });
    zone.addEventListener("drop", function (e) {
      run(
        Array.prototype.slice.call(
          (e.dataTransfer && e.dataTransfer.files) || [],
        ),
      );
    });
    parent.appendChild(zone);
    parent.appendChild(fi);
    parent.appendChild(st);
  }

  /* ============ 1) about the recipient ============ */
  var g0 = group("🎁", "عن صاحب الهدية (لمين وتاريخ الميلاد)", true);

  // who is it for: radio cards
  g0.appendChild(
    h("div", { class: "dxLbl", id: "dxWho", text: "الهدية دي لمين؟" }),
  );
  var who = h("div", {
    class: "dxRadios",
    role: "radiogroup",
    "aria-labelledby": "dxWho",
  });
  [
    ["female", "👧", "بنت", 'الكلام الجاهز هيبقى موجّه لبنت: "افتحي" و"كمّلي"'],
    ["male", "👦", "ولد", 'الكلام الجاهز هيبقى موجّه لولد: "افتح" و"كمّل"'],
  ].forEach(function (o) {
    var id = fid();
    var r = h("input", {
      type: "radio",
      name: "dxGender",
      id: id,
      value: o[0],
    });
    if ((cfg.gender || "female") === o[0]) r.checked = true;
    r.addEventListener("change", function () {
      if (r.checked) {
        cfg.gender = o[0];
        markDirty();
      }
    });
    who.appendChild(
      h("label", { class: "dxRadio", for: id }, [
        r,
        h("span", { class: "dxRadioIn" }, [
          h("span", { class: "dxRadioEmo", "aria-hidden": "true", text: o[1] }),
          h("strong", { text: o[2] }),
          h("small", { text: o[3] }),
        ]),
      ]),
    );
  });
  g0.appendChild(who);
  note(
    g0,
    "ده بيغيّر الكلمات الجاهزة بس. النصوص اللي بتكتبها بنفسك (زي الرسالة) لازم تظبط صيغتها بإيدك.",
  );

  // birth date with live explanation
  var bdInfo = h("div", {
    class: "dxInfo",
    role: "status",
    "aria-live": "polite",
  });
  field(
    g0,
    "تاريخ ميلاد صاحب الهدية",
    cfg.birthDate,
    function (v) {
      cfg.birthDate = v;
      updBirth();
    },
    false,
    "date",
  );
  g0.appendChild(bdInfo);
  function updBirth() {
    var b = parseBirth(cfg.birthDate);
    if (!b) {
      bdInfo.className = "dxInfo warn";
      bdInfo.textContent =
        "لسه مفيش تاريخ. التورتة هتطلع بـ ٥ شموع، والعداد مش هيظهر.";
      return;
    }
    var now = new Date(),
      nb = nextBirthday(b, now),
      age = nb.getFullYear() - b.y;
    var shown = Math.max(1, Math.min(7, age));
    var days = Math.round(
      (nb.getTime() -
        new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) /
        86400000,
    );
    var when =
      days === 0
        ? "النهاردة 🎉"
        : "بعد " +
          arDigits(days) +
          " يوم (" +
          nb.toLocaleDateString("ar-EG", {
            day: "numeric",
            month: "long",
            year: "numeric",
          }) +
          ")";
    bdInfo.className = "dxInfo";
    bdInfo.innerHTML = "";
    bdInfo.appendChild(
      h("div", {}, [
        "🎂 عيد الميلاد الجاي: ",
        h("b", { text: when }),
        " — هيبقى " + gt(cfg, "عندها", "عنده") + " ",
        h("b", { text: arDigits(age) + " سنة" }),
      ]),
    );
    bdInfo.appendChild(
      h("div", {}, [
        "🕯️ الشموع على التورتة: ",
        h("b", { text: arDigits(shown) }),
        age > 7 ? " (الحد الأقصى ٧ عشان الشكل يفضل حلو)" : "",
      ]),
    );
    bdInfo.appendChild(
      h("div", {}, [
        "⏳ العداد بيعدّ لحد: ",
        h("b", {
          text: nb.toLocaleDateString("ar-EG", {
            day: "numeric",
            month: "long",
          }),
        }),
        " كل سنة، وفي اليوم نفسه بيظهر الجملة الخاصة بيه.",
      ]),
    );
  }
  updBirth();


  /* ============ 2) lock screen (first thing on the site) ============ */
  var g1 = group("🔒", "شاشة القفل (أول حاجة بتظهر)");

  // hero photo
  g1.appendChild(
    h("div", {
      class: "dxLbl",
      text: "الصورة الدايرية فوق شاشة القفل (اختياري)",
    }),
  );
  var heroPrev = h("div", { class: "dxHero" });
  g1.appendChild(heroPrev);
  function updPrev() {
    heroPrev.innerHTML = "";
    var disc = cfg.heroPhoto
      ? h("img", {
          class: "dxDisc",
          src: cfg.heroPhoto,
          alt: "الصورة الدايرية",
        })
      : h("div", { class: "dxDisc empty", "aria-hidden": "true", text: "🎈" });
    heroPrev.appendChild(disc);
    heroPrev.appendChild(
      h("div", { class: "dxHeroTxt" }, [
        h("div", { class: "dxHeroT", text: cfg.heroTitle || "—" }),
        h("div", { class: "dxHeroN", text: cfg.name || "—" }),
        h("div", { class: "dxHeroS", text: cfg.heroSub || "" }),
      ]),
    );
  }
  updPrev();
  note(
    g1,
    "الوضع الافتراضي: مفيش صورة، وبتظهر ٣ بالونات ملونة على شاشة القفل. لو ضفت صورة بتظهر مكان البالونات على شاشة القفل، وكمان فوق الرسالة بعد ما تتفتح الهدية. الصورة اللي في المعاينة فوق هي اللي هتشوفها. دوس «حفظ التعديلات» عشان تظهر في الموقع.",
  );
  var heroBtns = h("div", { class: "dxRow" });
  var rmHero = h("button", {
    class: "btn ghost",
    type: "button",
    text: "شيل الصورة (ارجع للبالونات)",
    onclick: function () {
      cfg.heroPhoto = "";
      markDirty();
      updPrev();
      syncHero();
    },
  });
  function syncHero() {
    rmHero.disabled = !cfg.heroPhoto;
  }
  dropzone(
    g1,
    "اختار الصورة الدايرية",
    function (u) {
      cfg.heroPhoto = u;
      markDirty();
      updPrev();
      syncHero();
    },
    false,
  );
  heroBtns.appendChild(rmHero);
  g1.appendChild(heroBtns);
  syncHero();

  field(g1, "العنوان (بالإنجليزي أحسن)", cfg.heroTitle, function (v) {
    cfg.heroTitle = v;
    updPrev();
  });
  field(g1, "الاسم", cfg.name, function (v) {
    cfg.name = v;
    updPrev();
  });
  field(g1, "السطر الصغير تحته", cfg.heroSub, function (v) {
    cfg.heroSub = v;
    updPrev();
  });

  field(g1, "السر (اللي هي هتكتبه عشان تفتح)", cfg.secret, function (v) {
    cfg.secret = v;
  });
  field(
    g1,
    "تلميحة السر",
    cfg.hint,
    function (v) {
      cfg.hint = v;
    },
    false,
    "text",
    "بتظهر لما تدوس على علامة ⓘ جنب خانة السر.",
  );

  /* ============ 3) letter ============ */
  var g2 = group("💌", "الرسالة");
  field(g2, "عنوان الرسالة", cfg.letterTitle, function (v) {
    cfg.letterTitle = v;
  });
  field(
    g2,
    "نص الرسالة",
    cfg.letter.join("\n"),
    function (v) {
      cfg.letter = v.split("\n");
    },
    true,
    null,
    "كل سطر بيطلع فقرة لوحدها.",
  );

  /* ============ 3) cake ============ */
  var g3 = group("🎂", "التورتة");
  field(g3, "عنوان القسم", cfg.cakeTitle, function (v) {
    cfg.cakeTitle = v;
  });
  field(g3, "السطر تحت العنوان", cfg.cakeHint, function (v) {
    cfg.cakeHint = v;
  });
  field(g3, "الجملة اللي تظهر لما كل الشموع تتطفي", cfg.wishLine, function (v) {
    cfg.wishLine = v;
  });
  note(g3, "عدد الشموع بييجي من تاريخ الميلاد في أول قسم.");

  /* ============ 4) photos ============ */
  var g4 = group("📸", "الصور");
  field(g4, "عنوان القسم", cfg.photosTitle, function (v) {
    cfg.photosTitle = v;
  });
  var photoList = h("div", { class: "dxList" });
  g4.appendChild(
    h("div", { class: "dxLbl", text: "الصور بالترتيب اللي هتظهر بيه" }),
  );
  g4.appendChild(photoList);
  function drawPh() {
    photoList.innerHTML = "";
    g4.setSummary(
      cfg.photos.length ? arDigits(cfg.photos.length) + " صورة" : "فاضي",
    );
    if (!cfg.photos.length) {
      photoList.appendChild(
        h("div", {
          class: "dxEmpty",
          text: "لسه مفيش صور. ضيف من تحت، ولو سيبتها فاضية القسم كله هيختفي من الهدية.",
        }),
      );
      return;
    }
    cfg.photos.forEach(function (ph, i) {
      var cap = h("input", {
        type: "text",
        placeholder: "الكلام تحت الصورة (اختياري)",
        "aria-label": "تعليق الصورة رقم " + arDigits(i + 1),
      });
      cap.value = ph.caption || "";
      cap.addEventListener("input", function () {
        ph.caption = cap.value;
        markDirty();
      });
      photoList.appendChild(
        h("div", { class: "dxRowItem" }, [
          h("span", {
            class: "dxNum",
            "aria-hidden": "true",
            text: arDigits(i + 1),
          }),
          h("img", {
            class: "dxThumb",
            src: ph.src,
            alt: "صورة رقم " + arDigits(i + 1),
          }),
          h("div", { class: "dxCols" }, [cap]),
          actions(cfg.photos, i, drawPh, "حذف الصورة رقم " + arDigits(i + 1)),
        ]),
      );
    });
  }
  drawPh();
  dropzone(
    g4,
    "ضيف صور",
    function (u) {
      cfg.photos.push({ id: uid(), src: u, caption: "" });
      markDirty();
      drawPh();
    },
    true,
  );
  note(g4, "الصور بتتصغّر لوحدها قبل الرفع. استخدم الأسهم عشان تغيّر الترتيب.");

  /* ============ 5) wishes / balloons ============ */
  var g5 = group("🎈", "البالونات (الأمنيات)");
  field(g5, "عنوان القسم", cfg.wishesTitle, function (v) {
    cfg.wishesTitle = v;
  });
  field(g5, "السطر تحت العنوان", cfg.wishesSub, function (v) {
    cfg.wishesSub = v;
  });
  g5.appendChild(
    h("div", {
      class: "dxLbl",
      text: "الأمنيات بالترتيب (كل واحدة هي بالونة)",
    }),
  );
  var wishList = h("div", { class: "dxList" });
  g5.appendChild(wishList);
  function drawW() {
    wishList.innerHTML = "";
    g5.setSummary(
      cfg.wishes.length ? arDigits(cfg.wishes.length) + " بالونة" : "فاضي",
    );
    if (!cfg.wishes.length) {
      wishList.appendChild(
        h("div", {
          class: "dxEmpty",
          text: "مفيش بالونات. ضيف واحدة، ولو سيبتها فاضية القسم هيختفي.",
        }),
      );
      return;
    }
    cfg.wishes.forEach(function (w, i) {
      var t = h("input", {
        type: "text",
        placeholder: "الأمنية اللي هتطلع من البالونة",
        "aria-label": "أمنية رقم " + arDigits(i + 1),
      });
      t.value = w;
      t.addEventListener("input", function () {
        cfg.wishes[i] = t.value;
        markDirty();
      });
      wishList.appendChild(
        h("div", { class: "dxRowItem" }, [
          h("span", {
            class: "dxBal",
            style: "background:" + COLORS[i % COLORS.length],
            "aria-hidden": "true",
            text: arDigits(i + 1),
          }),
          h("div", { class: "dxCols" }, [t]),
          actions(cfg.wishes, i, drawW, "حذف الأمنية رقم " + arDigits(i + 1)),
        ]),
      );
    });
  }
  drawW();
  g5.appendChild(
    h("button", {
      class: "btn dxAdd",
      type: "button",
      text: "+ ضيف بالونة",
      onclick: function () {
        cfg.wishes.push("");
        markDirty();
        drawW();
        var ins = wishList.querySelectorAll("input");
        if (ins.length) ins[ins.length - 1].focus();
      },
    }),
  );

  /* ============ 6) countdown ============ */
  var g6 = group("⏳", "العداد (لحد عيد الميلاد الجاي)");
  field(g6, "العنوان", cfg.countTitle, function (v) {
    cfg.countTitle = v;
  });
  field(g6, "الجملة يوم عيد الميلاد نفسه", cfg.todayLine, function (v) {
    cfg.todayLine = v;
  });
  note(g6, "العداد بيشتغل لوحده من تاريخ الميلاد.");

  /* ============ 7) ending & replies ============ */
  var g7 = group("💬", "الختام والردود");
  field(g7, "الجملة الأخيرة", cfg.finalLine, function (v) {
    cfg.finalLine = v;
  });
  var chkId = fid();
  var chk = h("input", { type: "checkbox", id: chkId });
  chk.checked = !!cfg.replyEnabled;
  chk.addEventListener("change", function () {
    cfg.replyEnabled = chk.checked;
    markDirty();
  });
  g7.appendChild(
    h("label", { class: "dxCheck", for: chkId }, [
      chk,
      h("span", { text: "إظهار مكان الرد في الهدية" }),
    ]),
  );
  field(g7, "عنوان مكان الرد", cfg.replyTitle, function (v) {
    cfg.replyTitle = v;
  });
  var repliesBox = h("div");
  g7.appendChild(repliesBox);
  var repliesNewestFirst = true,
    repliesData = [];
  function drawReplies() {
    repliesBox.innerHTML = "";
    var head = h("div", { class: "dxRepHead" }, [
      h("div", { class: "dxLbl", text: "الردود اللي جتلك" }),
    ]);
    if (repliesData.length > 1) {
      head.appendChild(
        h("button", {
          class: "dxMini wide",
          type: "button",
          text: repliesNewestFirst ? "الأحدث أولًا ↓" : "الأقدم أولًا ↑",
          "aria-label": "ترتيب الردود",
          onclick: function () {
            repliesNewestFirst = !repliesNewestFirst;
            drawReplies();
          },
        }),
      );
    }
    repliesBox.appendChild(head);
    g7.setSummary(
      repliesData.length ? arDigits(repliesData.length) + " رد" : "",
    );
    if (!repliesData.length) {
      repliesBox.appendChild(
        h("div", { class: "dxEmpty", text: "لسه مفيش ردود." }),
      );
      return;
    }
    var list = repliesData.slice().sort(function (a, b) {
      var d = new Date(a.at).getTime() - new Date(b.at).getTime();
      return repliesNewestFirst ? -d : d;
    });
    list.forEach(function (rp) {
      repliesBox.appendChild(
        h("div", { class: "dxReply" }, [
          h("div", { class: "dxReplyIn" }, [
            h("div", { class: "dxReplyTxt", text: rp.text }),
            h("small", { text: new Date(rp.at).toLocaleString("ar-EG") }),
          ]),
          h("button", {
            class: "dxMini del",
            type: "button",
            text: "✕",
            "aria-label": "حذف الرد",
            title: "حذف الرد",
            onclick: function () {
              if (!confirm("تمسح الرد ده؟")) return;
              fetch("/api/replies?id=" + encodeURIComponent(rp.id), {
                method: "DELETE",
                headers: { "x-password": savedPw() },
              }).then(loadReplies);
            },
          }),
        ]),
      );
    });
  }
  function loadReplies() {
    fetch("/api/replies", { headers: { "x-password": savedPw() } })
      .then(function (r) {
        return r.json();
      })
      .then(function (j) {
        repliesData = j.replies || [];
        drawReplies();
      })
      .catch(function () {});
  }
  loadReplies();

  /* ============ 8) dashboard password ============ */
  var g8 = group("🔑", "كلمة مرور اللوحة");
  var p1id = fid();
  var p1 = h("input", {
    type: "password",
    id: p1id,
    placeholder: "كلمة مرور جديدة (٦ حروف على الأقل)",
    autocomplete: "new-password",
  });
  var pmsg = h("div", {
    class: "dxUpSt",
    role: "status",
    "aria-live": "polite",
  });
  g8.appendChild(
    h("label", { for: p1id, text: "كلمة مرور جديدة للوحة التحكم" }),
  );
  g8.appendChild(p1);
  g8.appendChild(
    h("button", {
      class: "btn dxAdd",
      type: "button",
      text: "تغيير كلمة المرور",
      onclick: function () {
        fetch("/api/password", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-password": savedPw(),
          },
          body: JSON.stringify({ password: p1.value }),
        })
          .then(function (r) {
            return r.json();
          })
          .then(function (j) {
            if (j.ok) {
              setSavedPw(p1.value);
              pmsg.className = "dxUpSt good";
              pmsg.textContent = "اتغيرت ✅";
              p1.value = "";
            } else {
              pmsg.className = "dxUpSt bad";
              pmsg.textContent =
                j.error === "fixed_password"
                  ? "الباسورد ثابت من إعدادات Netlify"
                  : j.error === "password too long"
                    ? "طويلة أوي (الحد ١٢٨ حرف)"
                    : "لازم ٦ حروف على الأقل";
            }
          })
          .catch(function () {
            pmsg.className = "dxUpSt bad";
            pmsg.textContent = "في مشكلة، جرب تاني";
          });
      },
    }),
  );
  g8.appendChild(pmsg);

  /* ---------- sticky save bar ---------- */
  var pvOverlay = null;
  function doSave() {
    saveSt.className = "dxSt";
    saveSt.textContent = "بيحفظ…";
    saveBtn.disabled = true;
    cfg.letter = cfg.letter.length ? cfg.letter : [""];
    cfg.wishes = cfg.wishes.filter(function (w) {
      return (w || "").trim();
    });
    drawW();
    return saveCfg(cfg)
      .then(function () {
        dirty = false;
        saveSt.className = "dxSt good";
        saveSt.textContent = "اتحفظ ✅ دوس «معاينة الهدية» وشوف";
        var fr = pvOverlay && pvOverlay.querySelector("iframe");
        if (fr) fr.src = pvSrc();
        return true;
      })
      .catch(function (e) {
        saveSt.className = "dxSt bad";
        saveSt.textContent = "ماتحفظش: " + ((e && e.message) || "حاول تاني");
        return false;
      })
      .then(function (ok) {
        saveBtn.disabled = false;
        return ok;
      });
  }
  saveBtn.addEventListener("click", doSave);
  function pvSrc() {
    return giftUrl + (giftUrl.indexOf("?") < 0 ? "?" : "&") + "pv=" + Date.now();
  }
  function closePreview() {
    if (pvOverlay) {
      document.removeEventListener("keydown", pvKey);
      pvOverlay.remove();
      pvOverlay = null;
    }
  }
  function pvKey(e) {
    if (e.key === "Escape") closePreview();
  }
  function showPreview() {
    closePreview();
    pvOverlay = h("div", { class: "dxPv", role: "dialog", "aria-modal": "true", "aria-label": "معاينة الهدية" }, [
      h("div", { class: "dxPvBox" }, [
        h("div", { class: "dxPvHead" }, [
          h("strong", { text: "معاينة الهدية (آخر نسخة محفوظة)" }),
          h("button", { class: "dxMini wide", type: "button", text: "إغلاق ✕", onclick: closePreview }),
        ]),
        h("iframe", { class: "dxPvFrame", title: "معاينة الهدية", src: pvSrc() }),
      ]),
    ]);
    document.body.appendChild(pvOverlay);
    document.addEventListener("keydown", pvKey);
    pvOverlay.querySelector("button").focus();
  }
  function openPreview() {
    function go() {
      if (window.KHATWA_DEMO) {
        window.onbeforeunload = null;
        location.hash = "";
        return;
      }
      showPreview();
    }
    if (dirty) {
      doSave().then(function (ok) {
        if (ok) go();
      });
    } else go();
  }
  dash.appendChild(h("div", { class: "dxBar" }, [saveSt, saveBtn]));
  drawPh();
  drawW();
}
/* ================= AUTH ================= */
function mountAuth(root, onOk){
  root.innerHTML = '';
  fetch('/api/status').then(function(r){ return r.json(); }).then(function(st){
    var pw = h('input', { type: 'password', placeholder: 'كلمة المرور', 'aria-label': 'كلمة المرور' });
    var err = h('div', { class: 'msg' });
    function enter(){
      fetch(st.setup ? '/api/login' : '/api/setup', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: pw.value }) })
        .then(function(r){ return r.json().then(function(j){ return { ok: r.ok, j: j }; }); })
        .then(function(res){
          if (!res.ok){ err.textContent = /short/.test(res.j.error || '') ? 'لازم ٦ حروف على الأقل' : 'كلمة المرور غلط'; return; }
          setSavedPw(pw.value);
          loadCfg().then(onOk).catch(function(){ err.textContent = 'تعذر تحميل الإعدادات'; });
        }).catch(function(){ err.textContent = 'في مشكلة، جرب تاني'; });
    }
    pw.addEventListener('keydown', function(ev){ if (ev.key === 'Enter') enter(); });
    root.appendChild(h('div', { class: 'card authCard dash' }, [
      h('h1', { text: st.setup ? 'دخول لوحة التحكم' : 'اعمل كلمة مرور للوحة التحكم' }),
      pw,
      h('button', { class: 'btn red save', type: 'button', text: st.setup ? 'دخول' : 'إنشاء', onclick: enter }),
      err
    ]));
  }).catch(function(){ root.appendChild(h('div', { class: 'msg', text: 'مفيش اتصال. حدّث الصفحة.' })); });
}

/* ================= ROUTER ================= */
function route(){
  var root = document.getElementById('app');
  if (isDashPath() || location.hash === '#dashboard'){
    if (savedPw()) loadCfg().then(function(cfg){ mountDash(root, cfg); }).catch(function(){ mountAuth(root, function(cfg){ mountDash(root, cfg); }); });
    else mountAuth(root, function(cfg){ mountDash(root, cfg); });
  } else {
    loadCfg().then(function(cfg){ mountGift(root, cfg); });
  }
}
addEventListener('hashchange', route);
route();
})();
