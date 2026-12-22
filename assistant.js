/* ===== مساعد نبراس الفوري (داخل الموقع) =====
   يجيب فورًا من محتوى الدروس المنشورة في lessons.js فقط.
   لا روابط خارجية ولا تسجيل دخول ولا انتظار. */
(function () {
  'use strict';

  /* ---------- منطق البحث (نقي، قابل للاختبار) ---------- */
  var STOP = ['ما','ماذا','كيف','لماذا','هل','في','من','إلى','الى','على','عن','أن','ان','إن','هو','هي','أو','او','ثم','عند','بين','كل','أي','اي','هذا','هذه','ذلك','التي','الذي','مع','بعد','قبل','لدى','غير','أكثر','اكثر','يكون','تكون','كان','لي','له','لها','به','بها','فيه','فيها','عليه','عليها','أريد','اريد','اشرح','عرّف','عرف','اذكر','احسب','أحسب','جد','أوجد','اوجد','قارن','فسّر','فسر','علّل','علل','وضّح','وضح','بيّن','بين'];

  function normalize(s) {
    return String(s == null ? '' : s)
      .replace(/[ً-ٰٟـ]/g, '')
      .replace(/[إأآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); })
      .toLowerCase();
  }

  function terms(q) {
    var raw = normalize(q).replace(/[^\u0600-\u06FFa-z0-9\s]/g, ' ').split(/\s+/);
    var out = [];
    raw.forEach(function (w) {
      if (!w || w.length < 2) return;
      if (STOP.indexOf(w) !== -1) return;
      var bare = w.replace(/^ال/, '');
      if (bare.length >= 2 && out.indexOf(bare) === -1) out.push(bare);
      if (out.indexOf(w) === -1) out.push(w);
    });
    return out;
  }

  function stripHtml(html) {
    return String(html || '')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '. ')
      .replace(/<\/(p|li|tr|h\d|div|summary)>/gi, '. ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
      .replace(/اضغط لتعرف الحل/g, ' ')
      .replace(/🎨 افتح ملخص الدرس الملون/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/(\.\s*){2,}/g, '. ')
      .trim();
  }

  function buildIndex(content) {
    var docs = [];
    Object.keys(content || {}).forEach(function (key) {
      var parts = key.split('|');
      var grade = parts[0], title = parts.slice(2).join('|');
      var lesson = content[key] || {};
      var summaryHref = '';
      (lesson.sections || []).forEach(function (sec) {
        var m = String(sec.html || '').match(/href="([^"]*-summary\.html)"/);
        if (m) summaryHref = m[1];
      });
      (lesson.sections || []).forEach(function (sec) {
        if (sec.tab && sec.tab !== 'learn') return;
        var text = stripHtml(sec.html);
        if (text.length < 15) return;
        docs.push({
          grade: grade, lesson: title, section: sec.t || '',
          text: text, norm: normalize(text),
          normTitle: normalize(title), normSection: normalize(sec.t || ''),
          labHref: lesson.lab && lesson.lab.href ? lesson.lab.href : '',
          labTitle: lesson.lab && lesson.lab.title ? lesson.lab.title : '',
          summaryHref: summaryHref
        });
      });
    });
    return docs;
  }

  function excerpt(doc, ts) {
    var sentences = doc.text.split(/(?<=[.؟!])\s+/).filter(function (s) { return s.trim().length > 8; });
    var best = '', bestScore = -1, bestIdx = -1;
    sentences.forEach(function (s, i) {
      var n = normalize(s), sc = 0;
      ts.forEach(function (t) { if (n.indexOf(t) !== -1) sc += t.length; });
      if (/[؟?]\s*$/.test(s.trim())) sc -= 8;              /* لا نعرض سؤالاً كإجابة */
      if (/ثم أجب|تأمل|ادرس|نتفحص|لاحظ/.test(s)) sc -= 5;
      if (/=|يعني|يسمى|تسمى|ينص|نصه/.test(s)) sc += 4;  /* نفضّل التعريف والقانون */
      if (sc > bestScore) { bestScore = sc; best = s.trim(); bestIdx = i; }
    });
    /* إن انتهت الجملة بنقطتين أو كانت قصيرة، ألحق الجملة التالية لإتمام الفكرة */
    if (best && bestIdx >= 0 && bestIdx + 1 < sentences.length &&
        (best.length < 110 || /[:：]$/.test(best))) {
      best = best + ' ' + sentences[bestIdx + 1].trim();
    }
    if (!best) best = doc.text.slice(0, 260);
    if (best.length > 320) best = best.slice(0, 317).trim() + '…';
    return best;
  }

  function search(docs, query, limit) {
    var ts = terms(query);
    if (!ts.length) return [];
    var phrase = normalize(query).replace(/[؟?!.،,]/g, '').trim();
    var scored = [];
    docs.forEach(function (doc) {
      var score = 0, hits = 0;
      ts.forEach(function (t) {
        var inText = doc.norm.split(t).length - 1;
        if (inText) { hits++; score += Math.min(inText, 4) * (2 + t.length / 3); }
        if (doc.normTitle.indexOf(t) !== -1) score += 14;
        if (doc.normSection.indexOf(t) !== -1) score += 9;
      });
      if (phrase.length > 6 && doc.norm.indexOf(phrase) !== -1) score += 25;
      if (hits) score += hits * 6;
      /* نفضّل الأقسام الشرحية على أسئلة الأنشطة عند التعادل */
      if (/أسئلة|نشاط|ورقة عمل/.test(doc.section)) score -= 4;
      if (/ملخص/.test(doc.section)) score += 3;
      if (hits > 0 && score > 0) scored.push({ doc: doc, score: score, hits: hits });
    });
    scored.sort(function (a, b) { return b.score - a.score; });
    /* نتيجة واحدة لكل درس حتى لا تتكرر الإجابة */
    var seen = {}, out = [];
    scored.forEach(function (r) {
      if (seen[r.doc.lesson]) return;
      seen[r.doc.lesson] = 1;
      out.push({ grade: r.doc.grade, lesson: r.doc.lesson, section: r.doc.section,
        excerpt: excerpt(r.doc, ts), labHref: r.doc.labHref, labTitle: r.doc.labTitle,
        summaryHref: r.doc.summaryHref, score: r.score });
    });
    return out.slice(0, limit || 2);
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { normalize: normalize, terms: terms, stripHtml: stripHtml, buildIndex: buildIndex, search: search };
  }
  if (typeof document === 'undefined') return;

  /* ---------- واجهة المحادثة ---------- */
  var css = [
    '.nb-fab{position:fixed;left:14px;right:auto;bottom:calc(14px + env(safe-area-inset-bottom,0px));z-index:9999;display:flex;align-items:center;gap:10px;padding:6px 16px 6px 8px;border-radius:20px;border:2px solid #ffd43a;border-bottom-width:5px;background:linear-gradient(180deg,#05325b,#043158);color:#fff;cursor:pointer;box-shadow:0 8px 22px #142d7366;font-family:"IBM Plex Sans Arabic",Tahoma,sans-serif;direction:rtl;text-align:right;transition:transform .15s;min-height:56px}',
    '.nb-fab:hover{transform:translateY(-2px)}',
    '.nb-fab img{width:52px;height:52px;object-fit:contain;flex-shrink:0;filter:drop-shadow(0 2px 4px #0000004d)}',
    '.nb-fab .nb-txt{display:flex;flex-direction:column;line-height:1.25}',
    '.nb-fab .nb-txt b{font-size:1.05rem}.nb-fab .nb-txt small{font-size:.75rem;color:#ffd43a}',
    '.nb-panel{position:fixed;left:16px;right:auto;bottom:calc(92px + env(safe-area-inset-bottom,0px));z-index:9999;width:min(400px,calc(100vw - 24px));height:min(580px,calc(100dvh - 120px));background:#f4f9fc;border-radius:20px;border:2px solid #09a5ae;box-shadow:0 18px 50px #142d7355;display:none;flex-direction:column;overflow:hidden;font-family:"IBM Plex Sans Arabic",Tahoma,sans-serif;direction:rtl}',
    '.nb-panel.open{display:flex}',
    '.nb-head{background:linear-gradient(180deg,#05325b,#043158);color:#fff;padding:10px 14px;display:flex;align-items:center;gap:10px;border-bottom:4px solid #ffd43a}',
    '.nb-head img{width:38px;height:38px}.nb-head .nb-h{flex:1;line-height:1.3}.nb-head b{display:block;font-size:1rem}.nb-head small{color:#ffd43a;font-size:.75rem}',
    '.nb-x{background:#ffffff26;border:0;color:#fff;width:44px;height:44px;border-radius:50%;font-size:20px;cursor:pointer;flex-shrink:0}',
    '.nb-msgs{flex:1;overflow-y:auto;padding:14px 12px;display:flex;flex-direction:column;gap:10px}',
    '.nb-b{max-width:88%;padding:10px 14px;border-radius:16px;line-height:1.85;font-size:.98rem;word-wrap:break-word}',
    '.nb-bot{background:#fff;color:#1c2f5e;border:1.5px solid #cfe6ef;border-bottom-right-radius:4px;align-self:flex-start;box-shadow:0 2px 8px #142d7314}',
    '.nb-me{background:linear-gradient(135deg,#0788c6,#0e9aa7);color:#fff;border-bottom-left-radius:4px;align-self:flex-end}',
    '.nb-src{margin-top:8px;padding-top:8px;border-top:1px dashed #cfe6ef;font-size:.85rem;color:#47617d}',
    '.nb-links{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}',
    '.nb-links a{display:inline-flex;align-items:center;min-height:44px;padding:6px 14px;border-radius:22px;background:#e8f6f8;color:#075a80;font-weight:700;text-decoration:none;border:1.5px solid #09a5ae;font-size:.88rem}',
    '.nb-chips{display:flex;flex-wrap:wrap;gap:8px;padding:0 12px 10px}',
    '.nb-chip{min-height:44px;padding:6px 14px;border-radius:22px;border:1.5px solid #ffd43a;background:#fff8dd;color:#6b5200;font-family:inherit;font-size:.88rem;font-weight:700;cursor:pointer}',
    '.nb-form{display:flex;gap:8px;padding:10px 12px calc(10px + env(safe-area-inset-bottom,0px));background:#fff;border-top:1.5px solid #cfe6ef}',
    '.nb-in{flex:1;min-height:48px;border:2px solid #09a5ae;border-radius:14px;padding:8px 14px;font-family:inherit;font-size:1rem;direction:rtl;color:#1c2f5e;background:#f4f9fc;min-width:0}',
    '.nb-in:focus{outline:3px solid #ffd43a;outline-offset:1px}',
    '.nb-send{min-height:48px;min-width:64px;border:0;border-radius:14px;background:linear-gradient(135deg,#0788c6,#0e9aa7);color:#fff;font-family:inherit;font-weight:800;font-size:1rem;cursor:pointer;border-bottom:4px solid #ffd43a;padding:0 16px}',
    '@media (max-width:480px){.nb-panel{left:8px;width:calc(100vw - 16px);height:min(620px,calc(100dvh - 104px))}}',
    '@media print{.nb-fab,.nb-panel{display:none!important}}'
  ].join('\n');
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  var name = ''; try { name = localStorage.getItem('nb_name') || ''; } catch (e) {}
  var docs = null, loading = false;

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  var fab = document.createElement('button');
  fab.className = 'nb-fab'; fab.type = 'button';
  fab.setAttribute('aria-label', 'افتح المساعد نبراس');
  fab.setAttribute('aria-haspopup', 'dialog');
  fab.innerHTML = '<img src="logo.png" alt=""><span class="nb-txt"><b>اسألني</b><small>مساعدك نبراس ⚡ فوري</small></span>';

  var panel = document.createElement('div');
  panel.className = 'nb-panel'; panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'المساعد نبراس');
  panel.innerHTML =
    '<div class="nb-head"><img src="favicon.png" alt=""><div class="nb-h"><b>نبراس — مساعدك العلمي</b><small>أجيب فورًا من دروسك المنشورة ⚡</small></div>' +
    '<button class="nb-x" type="button" aria-label="إغلاق المساعد">×</button></div>' +
    '<div class="nb-msgs" aria-live="polite"></div>' +
    '<div class="nb-chips" aria-label="أسئلة سريعة"></div>' +
    '<form class="nb-form"><input class="nb-in" type="text" placeholder="اكتب سؤالك عن الدرس…" aria-label="سؤالك" autocomplete="off">' +
    '<button class="nb-send" type="submit">اسأل</button></form>';

  var msgs = panel.querySelector('.nb-msgs');
  var chipsBox = panel.querySelector('.nb-chips');
  var form = panel.querySelector('.nb-form');
  var input = panel.querySelector('.nb-in');

  var CHIPS = ['لماذا يوصل الجرافيت الكهرباء؟', 'ما قانون نيوتن الثاني؟', 'كيف أحسب الرطوبة النسبية؟', 'صدأ الحديد تغيّر فيزيائي أم كيميائي؟', 'ما متوسط السرعة؟'];

  function bubble(html, mine) {
    var d = document.createElement('div');
    d.className = 'nb-b ' + (mine ? 'nb-me' : 'nb-bot');
    d.innerHTML = html;
    msgs.appendChild(d);
    msgs.scrollTop = msgs.scrollHeight;
    return d;
  }

  function ensureDocs(cb) {
    if (docs) return cb();
    if (typeof lessonContent !== 'undefined') { docs = buildIndex(lessonContent); return cb(); }
    if (loading) return;
    loading = true;
    var s = document.createElement('script');
    s.src = 'lessons.js';
    s.onload = function () {
      loading = false;
      if (typeof lessonContent !== 'undefined') docs = buildIndex(lessonContent);
      cb();
    };
    s.onerror = function () { loading = false; cb(); };
    document.head.appendChild(s);
  }

  function topics() {
    var seen = {}, list = [];
    (docs || []).forEach(function (d) {
      if (!seen[d.lesson]) { seen[d.lesson] = 1; list.push(d.lesson); }
    });
    return list;
  }

  function answer(q) {
    ensureDocs(function () {
      if (!docs || !docs.length) {
        bubble('عذرًا، لم أستطع تحميل الدروس الآن. حدّث الصفحة وحاول مجددًا 🌿');
        return;
      }
      var res = search(docs, q, 2);
      if (!res.length) {
        bubble('لم أجد إجابة عن هذا في الدروس المنشورة بعد 🔍<br>جرّب كلمات من الدرس نفسه، مثل: <b>الجرافيت، التسارع، الرطوبة، القوة</b>.<br><br>موضوعاتي الحالية: ' + esc(topics().join('، ')) + '.');
        return;
      }
      res.forEach(function (r, i) {
        var links = '';
        if (r.summaryHref) links += '<a href="' + esc(r.summaryHref) + '">🎨 ملخص الدرس الملون</a>';
        if (r.labHref) links += '<a href="' + esc(r.labHref) + '">🧪 ' + esc(r.labTitle || 'مختبر الدرس') + '</a>';
        bubble(
          (i === 0 ? '💡 ' : 'وإليك أيضاً: ') + esc(r.excerpt) +
          '<div class="nb-src">من درس «' + esc(r.lesson) + '» — الصف ' + (r.grade === '6' ? 'السادس' : 'السابع') +
          (r.section ? '، قسم «' + esc(r.section) + '»' : '') +
          '. افتح الدرس من صفحته لشرحه كاملاً، أو جرّب:</div>' +
          (links ? '<div class="nb-links">' + links + '</div>' : '')
        );
      });
    });
  }

  function ask(q) {
    q = String(q || '').trim();
    if (!q) return;
    bubble(esc(q), true);
    answer(q);
  }

  var greeted = false;
  function greet() {
    if (greeted) return; greeted = true;
    bubble('أهلاً' + (name ? ' <b>' + esc(name) + '</b>' : ' بك') + ' 👋 أنا <b>نبراس</b>، مساعدك العلمي.<br>اسألني عن أي فكرة في دروس العلوم المنشورة، وسأجيبك فورًا من الدرس نفسه مع رابط ملخصه ومختبره.');
    CHIPS.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'nb-chip'; b.textContent = c;
      b.onclick = function () { ask(c); };
      chipsBox.appendChild(b);
    });
    ensureDocs(function () {});
  }

  var toggle = function () {
    var open = panel.classList.toggle('open');
    fab.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) { greet(); setTimeout(function () { input.focus(); }, 60); }
  };
  fab.onclick = toggle;
  panel.querySelector('.nb-x').onclick = function () {
    panel.classList.remove('open');
    fab.setAttribute('aria-expanded', 'false');
    fab.focus();
  };
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && panel.classList.contains('open')) {
      panel.classList.remove('open');
      fab.setAttribute('aria-expanded', 'false');
      fab.focus();
    }
  });
  form.onsubmit = function (e) {
    e.preventDefault();
    ask(input.value);
    input.value = '';
    input.focus();
  };

  var mount = function () { document.body.appendChild(panel); document.body.appendChild(fab); };
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
})();
