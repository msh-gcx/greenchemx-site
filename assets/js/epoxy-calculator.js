/* Epoxy–amine mix ratio calculator. Runs in the browser; sends nothing. */
(function () {
  'use strict';

  var MAX_ROWS = 3;

  function positive(v) {
    var n = v === null || v === '' ? NaN : Number(v);
    return isFinite(n) && n > 0;
  }

  // Equivalent weight of a blend: total weight / total equivalents.
  function blend(rows) {
    var weight = 0, equivalents = 0;
    rows.forEach(function (r) {
      weight += +r.parts;
      equivalents += r.parts / r.eq;
    });
    return { weight: weight, eq: weight / equivalents };
  }

  function calculate(input) {
    var resins = input.resins, hardeners = input.hardeners, all = resins.concat(hardeners);
    var valid = resins.length && hardeners.length && positive(input.index) && positive(input.batch) &&
      all.every(function (r) { return positive(r.eq) && positive(r.parts); });
    if (!valid) return null;

    var epoxy = blend(resins), amine = blend(hardeners);
    var phr = 100 * amine.eq / epoxy.eq * input.index;
    var resinMass = input.batch * 100 / (100 + phr);

    function grams(rows, mix, mass) {
      return rows.map(function (r) { return mass * r.parts / mix.weight; });
    }
    function volume(rows, masses) {
      return masses.reduce(function (sum, m, i) { return sum + m / rows[i].density; }, 0);
    }

    var r = grams(resins, epoxy, resinMass), h = grams(hardeners, amine, input.batch - resinMass);
    var dense = all.every(function (x) { return positive(x.density); });
    return {
      eew: epoxy.eq, ahew: amine.eq, phr: phr, resins: r, hardeners: h,
      volume: dense ? 100 * volume(hardeners, h) / volume(resins, r) : null
    };
  }

  function format(n) {
    if (n >= 9.995) return n.toLocaleString('en-GB', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    return n >= 0.005 ? n.toFixed(2) : String(Number(n.toPrecision(1)));
  }

  // Shared links: #r=eew,parts,density;…&h=ahew,parts,density;…&i=index&b=batch
  function encode(s) {
    function rows(list) { return list.map(function (r) { return r.join(','); }).join(';'); }
    return 'r=' + rows(s.resins) + '&h=' + rows(s.hardeners) + '&i=' + s.index + '&b=' + s.batch;
  }

  function decode(hash) {
    var q = new URLSearchParams(hash.replace(/^#/, ''));
    if (!q.get('r') || !q.get('h')) return null;
    function clean(v) { return positive(v) ? v : ''; }
    function rows(text) {
      return text.split(';').slice(0, MAX_ROWS).map(function (r) {
        var v = r.split(',');
        return [clean(v[0]), clean(v[1] || ''), clean(v[2] || '')];
      });
    }
    return { resins: rows(q.get('r')), hardeners: rows(q.get('h')), index: clean(q.get('i')), batch: clean(q.get('b')) };
  }

  if (typeof module !== 'undefined') {
    module.exports = { calculate: calculate, encode: encode, decode: decode, format: format };
    return;
  }

  var form = document.querySelector('[data-epoxy-calculator]');
  if (!form) return;

  var out = document.querySelector('[data-results]');
  var message = document.querySelector('[data-message]');
  var copied = document.querySelector('[data-copied]');
  var index = form.elements.index, batch = form.elements.batch;

  function group(kind) {
    var el = form.querySelector('[data-group="' + kind + '"]');
    var rows = Array.prototype.slice.call(el.querySelectorAll('[data-row]'));
    var add = el.querySelector('[data-add]'), remove = el.querySelector('[data-remove]');
    var g = {
      open: function () { return rows.filter(function (r) { return !r.hidden; }); },
      show: function (n) {
        rows.forEach(function (r, i) {
          r.hidden = i >= n;
          if (r.hidden) r.querySelectorAll('input').forEach(function (x) { x.value = ''; clearError(x); });
        });
        // One component is always the whole of its side, so its share is not asked for.
        rows[0].querySelector('[data-parts]').hidden = n === 1;
        add.hidden = n === MAX_ROWS;
        remove.hidden = n === 1;
      },
      values: function () {
        var open = g.open();
        return open.map(function (r) {
          var v = Array.prototype.map.call(r.querySelectorAll('input'), function (x) { return x.value; });
          if (open.length === 1) v[1] = '100';
          return v;
        });
      },
      fill: function (list) {
        g.show(list.length);
        list.forEach(function (v, i) {
          rows[i].querySelectorAll('input').forEach(function (x, j) { x.value = v[j]; clearError(x); });
        });
      }
    };
    add.addEventListener('click', function () {
      var n = g.open().length + 1;
      g.show(n);
      update();
      rows[n - 1].querySelector('input').focus();
    });
    remove.addEventListener('click', function () {
      g.show(g.open().length - 1);
      update();
      (add.hidden ? remove : add).focus();
    });
    return g;
  }

  var resins = group('resin'), hardeners = group('hardener');

  function state() {
    return { resins: resins.values(), hardeners: hardeners.values(), index: index.value, batch: batch.value };
  }

  function apply(s) {
    resins.fill(s.resins);
    hardeners.fill(s.hardeners);
    index.value = s.index;
    batch.value = s.batch;
    clearError(index);
    clearError(batch);
    update();
  }

  function setError(input, on) {
    input.closest('.field').classList.toggle('has-error', on);
    input.setAttribute('aria-invalid', String(on));
    document.getElementById(input.id + '-error').textContent = on ? 'Enter a number above zero.' : '';
  }
  function clearError(input) { setError(input, false); }

  function put(name, text) { out.querySelector('[data-out="' + name + '"]').textContent = text; }

  function firstMissing() {
    return Array.prototype.find.call(form.querySelectorAll('input'), function (x) {
      return !x.closest('[hidden]') && !('optional' in x.dataset) && !positive(x.value);
    });
  }

  function update() {
    var s = state();
    function rows(list) { return list.map(function (v) { return { eq: v[0], parts: v[1], density: v[2] }; }); }
    var r = calculate({ resins: rows(s.resins), hardeners: rows(s.hardeners), index: s.index, batch: s.batch });
    copied.textContent = '';
    out.hidden = !r;
    message.classList.remove('sr-only');
    if (!r) {
      message.textContent = 'Still needed: ' + firstMissing().dataset.name + '.';
      return;
    }

    put('phr', format(r.phr));
    put('weight', format(100 / r.phr) + ' : 1');
    put('volume', r.volume ? '100 : ' + format(r.volume) : 'Add every density');
    put('eew', format(r.eew));
    put('ahew', format(r.ahew));
    put('batch', Number(s.batch).toLocaleString('en-GB'));

    var body = out.querySelector('tbody');
    body.textContent = '';
    function line(name, grams) {
      var tr = body.insertRow(), th = document.createElement('th');
      th.scope = 'row';
      th.textContent = name;
      tr.appendChild(th);
      tr.insertCell().textContent = format(grams) + ' g';
    }
    r.resins.forEach(function (g, i) { line('Resin ' + 'ABC'[i], g); });
    r.hardeners.forEach(function (g, i) { line('Hardener ' + 'ABC'[i], g); });

    var low = s.resins.some(function (v) { return v[0] < 80; }) ? 'EEW' :
      s.hardeners.some(function (v) { return v[0] < 15; }) ? 'AHEW' : '';
    // The figure is already on screen in large type; this line is for screen readers.
    message.classList.toggle('sr-only', !low);
    message.textContent = low
      ? 'That ' + low + ' is unusually low. Check that it is in grams per equivalent.'
      : format(r.phr) + ' parts of hardener per 100 parts of resin.';
  }

  form.addEventListener('input', function (e) {
    clearError(e.target);
    update();
  });
  // Checked on leaving the field, so typing "0.9" is not flagged at "0".
  form.addEventListener('change', function (e) {
    var x = e.target;
    setError(x, x.validity.badInput || (x.value !== '' && !positive(x.value)));
  });
  form.addEventListener('submit', function (e) { e.preventDefault(); });

  form.querySelector('[data-example]').addEventListener('click', function () {
    apply({ resins: [['190', '100', '1.16']], hardeners: [['24.4', '100', '0.98']], index: '1', batch: '100' });
  });
  form.querySelector('[data-clear]').addEventListener('click', function () {
    apply({ resins: [['', '', '']], hardeners: [['', '', '']], index: '1', batch: '100' });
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
  if (!openLink()) apply(state());
})();
