/* Hub BMData : sans dépendance. Chaque lien fonctionne aussi sans ce script. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  var el = function (tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  };

  /* Mesure d'audience GoatCounter, sans cookie. ?s=nfc ou ?s=qr indique d'où vient le scan. */
  var gc = document.body.dataset.gc;
  if (gc && location.hostname === 'hub.bmdata.fr') {
    var src = (new URLSearchParams(location.search).get('s') || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 20);
    window.goatcounter = { path: '/hub' + (src ? '/' + src : '') };
    var tag = el('script');
    tag.async = true;
    tag.dataset.goatcounter = gc;
    tag.src = 'https://gc.zgo.at/count.js';
    document.head.appendChild(tag);
  }
  function track(name) {
    if (window.goatcounter && window.goatcounter.count) {
      window.goatcounter.count({ path: 'event/hub-' + name, title: 'hub-' + name, event: true });
    }
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest('[data-track]');
    if (a) track(a.dataset.track);
  });

  /* Partage */
  var toast = $('.toast'), timer;
  function say(msg) {
    toast.textContent = msg;
    toast.classList.add('on');
    clearTimeout(timer);
    timer = setTimeout(function () { toast.classList.remove('on'); }, 2600);
  }
  $('[data-share]').addEventListener('click', function () {
    var url = $('link[rel=canonical]').href;
    track('partage');
    if (navigator.share) { navigator.share({ title: document.title, url: url }).catch(function () {}); return; }
    if (!navigator.clipboard) { say(url); return; }
    navigator.clipboard.writeText(url).then(function () { say('Lien copié'); }, function () { say(url); });
  });

  /* Rendez-vous : fenêtre intégrée, sinon simple lien */
  var dlg = $('#booking');
  if (dlg && dlg.showModal) {
    $$('[data-booking]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        if (e.ctrlKey || e.metaKey || e.shiftKey) return;
        e.preventDefault();
        if (!$('iframe', dlg)) {
          var f = el('iframe');
          f.title = 'Calendrier de rendez-vous';
          f.src = a.href;
          $('.frame', dlg).appendChild(f);
        }
        dlg.showModal();
        document.documentElement.classList.add('lock');
      });
    });
    $('[data-close]', dlg).addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener('close', function () { document.documentElement.classList.remove('lock'); });
  }

  /* Nouveautés : retire les annonces expirées */
  var now = new Date();
  var today = now.getFullYear() + '-' + ('0' + (now.getMonth() + 1)).slice(-2) + '-' + ('0' + now.getDate()).slice(-2);
  $$('[data-until]').forEach(function (n) { if (n.dataset.until < today) n.remove(); });

  /* Dernier article : lit seulement le début du flux, puis coupe le téléchargement */
  var post = $('[data-feed]');
  function label(date) {
    var d = new Date(date + 'T12:00:00'), days = (now - d) / 864e5, fmt = { day: 'numeric', month: 'long' };
    if (d.getFullYear() !== now.getFullYear()) fmt.year = 'numeric';
    $('small', post).textContent = (days < 45 ? 'Nouvel article · ' : 'Dernier article · ') + d.toLocaleDateString('fr-FR', fmt);
  }
  function readEntry(xml) {
    var m = xml.match(/<entry[\s\S]*?<published>([^<]+)<\/published>/);
    if (!m) return null;
    var doc = new DOMParser().parseFromString(m[0].replace(/<entry[^>]*>/, '<entry>') + '</entry>', 'text/xml');
    var t = doc.querySelector('title'), l = doc.querySelector('link');
    if (!t || !l) return null;
    /* Le titre du flux est du HTML échappé : on n'en garde que le texte */
    var title = new DOMParser().parseFromString(t.textContent, 'text/html').body.textContent.trim();
    var url = l.getAttribute('href') || '';
    return title && /^https:\/\/bmdata\.fr\//.test(url) ? { title: title, url: url, date: m[1].slice(0, 10) } : null;
  }
  function loadPost() {
    var ctrl = new AbortController(), stop = setTimeout(function () { ctrl.abort(); }, 8000);
    fetch(post.dataset.feed, { signal: ctrl.signal }).then(function (r) {
      if (!r.ok || !r.body) return null;
      var rd = r.body.getReader(), dec = new TextDecoder(), buf = '';
      return (function next() {
        return rd.read().then(function (c) {
          buf += c.value ? dec.decode(c.value, { stream: true }) : '';
          var a = readEntry(buf);
          if (!a) return c.done ? null : next();
          rd.cancel();
          if (a.date < post.dataset.date) return null;
          post.href = a.url;
          $('b', post).textContent = a.title;
          label(a.date);
        });
      })();
    }).catch(function () {}).then(function () { clearTimeout(stop); });
  }
  if (post) {
    label(post.dataset.date);
    if (window.fetch && window.AbortController) {
      if (document.readyState === 'complete') loadPost(); else window.addEventListener('load', loadPost);
    }
  }

  /* Avis Google via n8n : sans réponse, le bloc garde ses deux boutons */
  var box = $('[data-reviews]');
  function stars(n) {
    var s = el('span', 'stars');
    s.setAttribute('role', 'img');
    s.setAttribute('aria-label', String(n).replace('.', ',') + ' sur 5');
    s.style.setProperty('--n', n);
    return s;
  }
  function showReviews(d) {
    if (!d || !d.rating || !d.total) return;
    var sum = $('.sum', box), list = $('.quotes', box);
    sum.textContent = '';
    sum.appendChild(el('strong', '', Number(d.rating).toFixed(1).replace('.', ',')));
    sum.appendChild(stars(d.rating));
    sum.appendChild(el('span', '', d.total + ' avis'));
    (d.reviews || []).forEach(function (r) {
      if (!r.text || !r.author) return;
      var li = el('li'), ok = /^https:\/\//.test(r.author_url || ''), who = el('b'), a = who;
      if (ok) { a = el('a'); a.href = r.author_url; a.target = '_blank'; a.rel = 'noopener nofollow'; who.appendChild(a); }
      a.textContent = r.author;
      if (r.rating) li.appendChild(stars(r.rating));
      li.appendChild(el('p', '', r.text));
      li.appendChild(who);
      if (r.when) li.appendChild(el('small', '', r.when));
      list.appendChild(li);
    });
    list.hidden = !list.children.length;
  }
  if (box && box.dataset.reviews && 'IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (en) {
      if (!en.some(function (x) { return x.isIntersecting; })) return;
      io.disconnect();
      fetch(box.dataset.reviews).then(function (r) { return r.ok ? r.json() : null; }).then(showReviews).catch(function () {});
    }, { rootMargin: '300px' });
    io.observe(box);
  }
})();
