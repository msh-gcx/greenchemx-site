/* Solvent selector. Runs in the browser; sends nothing. Data: solvents.js. */
(function () {
  'use strict';

  var CAS = 1, BP = 5, FLASH = 6, HEALTH = 7, PEROXIDES = 8;
  var WATER = '7732-18-5';
  // shortcut: a fixed distance stands in for miscibility data; replace it if such data is added.
  var MAX_PAIR_DISTANCE = 12;
  var SHOWN = 5;

  function hansen(s) { return s.slice(2, 5); }

  function distance(a, b) {
    return Math.sqrt(4 * Math.pow(a[0] - b[0], 2) + Math.pow(a[1] - b[1], 2) + Math.pow(a[2] - b[2], 2));
  }

  function mix(parts) {
    var total = parts.reduce(function (t, p) { return t + p.parts; }, 0);
    return [2, 3, 4].map(function (i) {
      return parts.reduce(function (t, p) { return t + p.solvent[i] * p.parts; }, 0) / total;
    });
  }

  // Share of a (percent, to the nearest 5) that brings a blend of a and b closest to the target.
  function bestShare(t, a, b) {
    var weight = [4, 1, 1], top = 0, bottom = 0;
    weight.forEach(function (w, i) {
      top += w * (t[i] - b[i]) * (a[i] - b[i]);
      bottom += w * Math.pow(a[i] - b[i], 2);
    });
    return bottom ? Math.round(20 * top / bottom) * 5 : 0;
  }

  function byDistance(x, y) { return x.ra - y.ra; }

  function select(data, target, limits) {
    var t = mix(target);
    var replaced = target.map(function (p) { return p.solvent[CAS]; });
    var pool = data.filter(function (s) {
      return s[CAS] !== WATER && replaced.indexOf(s[CAS]) < 0 &&
        s[HEALTH] <= (limits.suspected ? 1 : 0) &&
        (limits.flash === null || (s[FLASH] !== null && s[FLASH] >= limits.flash)) &&
        (limits.low === null || (s[BP] !== null && s[BP] >= limits.low)) &&
        (limits.high === null || (s[BP] !== null && s[BP] <= limits.high));
    });
    var singles = pool.map(function (s) { return { solvent: s, ra: distance(t, hansen(s)) }; }).sort(byDistance);

    var pairs = [];
    singles.forEach(function (x, i) {
      singles.slice(i + 1).forEach(function (y) {
        var a = hansen(x.solvent), b = hansen(y.solvent);
        if (distance(a, b) > MAX_PAIR_DISTANCE) return;
        var share = bestShare(t, a, b);
        if (share < 10 || share > 90) return;
        var ra = distance(t, mix([{ solvent: x.solvent, parts: share }, { solvent: y.solvent, parts: 100 - share }]));
        if (ra < x.ra) pairs.push({ a: x.solvent, b: y.solvent, share: share, ra: ra });
      });
    });

    // No solvent appears in more than two blends, so the list offers real alternatives.
    var uses = {};
    var blends = pairs.sort(byDistance).filter(function (p) {
      var a = uses[p.a[CAS]] || 0, b = uses[p.b[CAS]] || 0;
      if (a > 1 || b > 1) return false;
      uses[p.a[CAS]] = a + 1;
      uses[p.b[CAS]] = b + 1;
      return true;
    });
    return { count: pool.length, singles: singles.slice(0, SHOWN), blends: blends.slice(0, SHOWN) };
  }

  function number(v) { return v === null || v === '' || !isFinite(v) ? null : Number(v); }

  // Shared links: #t=cas:parts,cas:parts&fp=min flash&lo=min boiling&hi=max boiling&s=1
  function encode(s) {
    return 't=' + s.target.map(function (r) { return r.join(':'); }).join(',') +
      '&fp=' + s.flash + '&lo=' + s.low + '&hi=' + s.high + (s.suspected ? '&s=1' : '');
  }

  function decode(hash) {
    var q = new URLSearchParams(hash.replace(/^#/, ''));
    if (!q.get('t')) return null;
    function clean(v) { return number(v) === null ? '' : v; }
    return {
      target: q.get('t').split(',').slice(0, 3).map(function (r) {
        var v = r.split(':');
        return [v[0], clean(v[1] || '')];
      }),
      flash: clean(q.get('fp')), low: clean(q.get('lo')), high: clean(q.get('hi')), suspected: q.get('s') === '1'
    };
  }

  if (typeof module !== 'undefined') {
    module.exports = { distance: distance, mix: mix, select: select, encode: encode, decode: decode, shown: shown };
    return;
  }

  var form = document.querySelector('[data-solvent-selector]');
  if (!form) return;

  var data = window.GCX_SOLVENTS;
  var out = document.querySelector('[data-results]');
  var message = document.querySelector('[data-message]');
  var copied = document.querySelector('[data-copied]');
  var rows = [1, 2, 3].map(function (n) {
    return { solvent: form.elements['solvent-' + n], parts: form.elements['parts-' + n] };
  });

  rows.forEach(function (r) {
    data.forEach(function (s) { r.solvent.add(new Option(s[0], s[CAS])); });
  });

  function state() {
    return {
      target: rows.filter(function (r) { return r.solvent.value; }).map(function (r) { return [r.solvent.value, r.parts.value]; }),
      flash: form.elements.flash.value, low: form.elements.low.value, high: form.elements.high.value,
      suspected: form.elements.suspected.checked
    };
  }

  function apply(s) {
    rows.forEach(function (r, i) {
      var v = s.target[i] || ['', '1'];
      r.solvent.value = v[0];
      if (r.solvent.selectedIndex < 0) r.solvent.value = '';
      r.parts.value = v[1];
    });
    form.elements.flash.value = s.flash;
    form.elements.low.value = s.low;
    form.elements.high.value = s.high;
    form.elements.suspected.checked = s.suspected;
    update();
  }

  // A close match is never shown as exact.
  function shown(ra) { return ra > 0 && ra < 0.05 ? '<0.1' : ra.toFixed(1); }

  function degrees(v) { return v === null ? 'not on file' : String(Math.round(v)); }
  function range(a, b) {
    if (a === null || b === null) return 'not on file';
    var lo = Math.round(Math.min(a, b)), hi = Math.round(Math.max(a, b));
    return lo === hi ? String(lo) : lo + '–' + hi;
  }
  function label(s) {
    var notes = [];
    if (s[HEALTH] === 1) notes.push('suspected health hazard');
    if (s[PEROXIDES]) notes.push('peroxide former');
    return s[0] + (notes.length ? ' (' + notes.join('; ') + ')' : '');
  }

  // Blend rows are long, so "Methyl ethyl ketone (MEK)" is shown as "Methyl ethyl ketone".
  function short(s) { return label([s[0].replace(/ \(.*\)$/, '')].concat(s.slice(1))); }

  // Knowde search words, checked on 2026-12-27: the name, or the CAS number where the name finds unrelated products.
  // null: neither finds the solvent, so it gets no link.
  var FIND = {
    '96-22-0': 1, '98-56-6': 1, '142-92-7': 1, '108-21-4': 1, '122-99-6': 1, '108-65-6': 1, '628-63-7': 1,
    '78-92-2': null, '53716-82-8': null, '108-83-8': null, '110-12-3': null, '111-84-2': null, '111-65-9': null, '78-59-1': null, '100-41-4': null, '7732-18-5': null
  };
  function suppliers(solvents) {
    var box = out.querySelector('[data-suppliers]'), list = box.querySelector('ul');
    list.textContent = '';
    solvents.forEach(function (s, i) {
      if (solvents.indexOf(s) < i || FIND[s[CAS]] === null) return;
      var name = s[0].replace(/ \(.*\)$/, ''), a = document.createElement('a'), hint = document.createElement('span');
      a.className = 'link'; a.target = '_blank'; a.rel = 'noopener'; a.textContent = name;
      a.href = 'https://www.knowde.com/f/k_' + encodeURIComponent(FIND[s[CAS]] ? s[CAS] : name.toLowerCase()) + '/products';
      hint.className = 'sr-only'; hint.textContent = ' (opens in a new tab)';
      a.appendChild(hint);
      list.appendChild(document.createElement('li')).appendChild(a);
    });
    box.hidden = !list.firstChild;
  }

  function fill(name, lines) {
    var section = out.querySelector('[data-list="' + name + '"]');
    var body = section.querySelector('tbody');
    section.hidden = !lines.length;
    body.textContent = '';
    lines.forEach(function (cells) {
      var tr = body.insertRow(), th = document.createElement('th');
      th.scope = 'row';
      th.textContent = cells[0];
      tr.appendChild(th);
      cells.slice(1).forEach(function (c) { tr.insertCell().textContent = c; });
    });
  }

  function update() {
    var s = state();
    var target = s.target.map(function (r) {
      return { solvent: data.find(function (d) { return d[CAS] === r[0]; }), parts: s.target.length === 1 ? 1 : Number(r[1]) };
    });
    var low = number(s.low), high = number(s.high);
    var problem = !target.length ? 'Choose the solvent to replace.'
      : !target.every(function (p) { return p.parts > 0 && isFinite(p.parts); }) ? 'Give each solvent a share above zero.'
      : low !== null && high !== null && low > high ? 'The lowest boiling point is above the highest.' : '';

    copied.textContent = '';
    out.hidden = !!problem;
    if (problem) {
      message.textContent = problem;
      return;
    }

    var r = select(data, target, { flash: number(s.flash), low: low, high: high, suspected: s.suspected });
    message.textContent = r.count ? r.count + (r.count === 1 ? ' solvent meets' : ' solvents meet') + ' these limits. The closest are listed first.'
      : 'No solvent on file meets these limits. Try a wider boiling range or a lower flash point.';
    var h = mix(target).map(function (v) { return v.toFixed(1); });
    out.querySelector('[data-target]').textContent = 'δD ' + h[0] + ', δP ' + h[1] + ', δH ' + h[2];
    fill('singles', r.singles.map(function (x) {
      return [label(x.solvent), shown(x.ra), degrees(x.solvent[BP]), degrees(x.solvent[FLASH])];
    }));
    fill('blends', r.blends.map(function (x) {
      var f = x.a[FLASH] === null || x.b[FLASH] === null ? null : Math.min(x.a[FLASH], x.b[FLASH]);
      return [x.share + '% ' + short(x.a) + ' + ' + (100 - x.share) + '% ' + short(x.b), shown(x.ra), range(x.a[BP], x.b[BP]), degrees(f)];
    }));
    suppliers(r.singles.map(function (x) { return x.solvent; }).concat(...r.blends.map(function (x) { return [x.a, x.b]; })));
  }

  form.addEventListener('input', update);
  form.addEventListener('submit', function (e) { e.preventDefault(); });

  form.querySelector('[data-example]').addEventListener('click', function () {
    apply({ target: [['108-88-3', '1']], flash: '', low: '90', high: '160', suspected: false });
  });
  form.querySelector('[data-clear]').addEventListener('click', function () {
    apply({ target: [], flash: '', low: '', high: '', suspected: false });
  });
  document.querySelector('[data-copy]').addEventListener('click', function () {
    history.replaceState(null, '', '#' + encode(state()));
    function say(text) { copied.textContent = text; }
    var inBar = 'The link is now in the address bar.';
    if (!navigator.clipboard) return say(inBar);
    navigator.clipboard.writeText(location.href).then(function () { say('Link copied.'); }, function () { say(inBar); });
  });

  function openLink() {
    var s = decode(location.hash);
    if (s) apply(s);
    return s;
  }
  window.addEventListener('hashchange', openLink);
  if (!openLink()) update();
})();
