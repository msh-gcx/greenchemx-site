/* Formulator tools: one calculation per page, sharing one form handler. Runs in the browser; sends nothing.
   The sources for every formula and table are listed on the page of each tool. */
(function () {
  'use strict';

  function fmt(n) {
    var a = Math.abs(n), d = a >= 9.995 || a < 0.0005 ? 1 : a >= 0.0995 ? 2 : 3;
    var s = n.toLocaleString('en-GB', { minimumFractionDigits: d, maximumFractionDigits: d });
    return s.replace(/^-(?=[0.,]*$)/, '').replace('-', '−');
  }
  function has() { return Array.prototype.every.call(arguments, function (x) { return x !== null && x !== undefined; }); }
  function rad(deg) { return deg * Math.PI / 180; }

  // ------------------------------------------------------------ surface energy (OWRK)
  function surfaceEnergy(v) {
    var liquids = ['a', 'b', 'c'].filter(function (k) { return has(v[k + 'd'], v[k + 'p'], v[k + 'angle']); })
      .map(function (k) {
        var d = v[k + 'd'], p = v[k + 'p'];
        return { x: Math.sqrt(p / d), y: (d + p) * (1 + Math.cos(rad(v[k + 'angle']))) / (2 * Math.sqrt(d)) };
      });
    var n = liquids.length, mx = 0, my = 0, sxx = 0, sxy = 0;
    liquids.forEach(function (q) { mx += q.x / n; my += q.y / n; });
    liquids.forEach(function (q) { sxx += (q.x - mx) * (q.x - mx); sxy += (q.x - mx) * (q.y - my); });
    if (sxx < 1e-4) return { error: 'The liquids are too alike in polarity. Use one polar and one non-polar liquid.' };
    var slope = sxy / sxx, cut = my - slope * mx;
    if (slope < -1e-9 || cut < 0) {
      return { error: 'These angles do not fit the method: one component comes out below zero. Check the angles and the liquid values.' };
    }
    var p = Math.pow(Math.max(slope, 0), 2), d = cut * cut, s = d + p;
    var r = {
      total: s, d: d, p: p,
      main: ['Surface energy (mN/m)', fmt(s)],
      rows: [['Dispersive part', fmt(d)], ['Polar part', fmt(p)]], notes: []
    };
    if (has(v.gd, v.gp)) {
      var liquid = v.gd + v.gp, w = 2 * (Math.sqrt(d * v.gd) + Math.sqrt(p * v.gp)), cos = w / liquid - 1;
      r.work = w;
      r.angle = cos >= 1 ? 0 : Math.acos(cos) * 180 / Math.PI;
      r.spreading = w - 2 * liquid;
      r.rows.push(['Work of adhesion (mJ/m²)', fmt(w)], ['Interfacial tension (mN/m)', fmt(s + liquid - w)],
        ['Spreading coefficient (mN/m)', fmt(r.spreading)],
        ['Estimated contact angle', cos >= 1 ? 'Spreads fully' : fmt(r.angle) + '°']);
      r.notes.push(cos >= 1
        ? 'The model predicts that the liquid spreads by itself. Check coverage with the intended application method.'
        : 'The model predicts a finite contact angle. Check coverage with the intended application method.');
    }
    return r;
  }

  // ------------------------------------------------------------ degree of cure (DSC) and DiBenedetto
  function tgAt(x, t0, t1, l) { return t0 + l * x * (t1 - t0) / (1 - (1 - l) * x); }

  function cure(v) {
    if (v.residual > v.total) return { error: 'The residual heat is larger than the total heat. Check that both are per gram of the same material.' };
    var x = 1 - v.residual / v.total;
    var r = { x: x, main: ['Degree of cure from DSC', fmt(100 * x) + '%'], rows: [], notes: [] };
    if (has(v.tg0, v.tg1, v.lambda)) {
      if (v.tg1 <= v.tg0) return { error: 'The fully cured glass transition must be above the uncured one.' };
      r.tg = tgAt(x, v.tg0, v.tg1, v.lambda);
      r.rows.push(['Estimated glass transition at this cure', fmt(r.tg) + ' °C'],
        ['Still to gain at full cure', fmt(v.tg1 - r.tg) + ' °C']);
      if (has(v.tg)) {
        if (v.tg < v.tg0 || v.tg > v.tg1) {
          r.notes.push('The measured glass transition is outside the range between the uncured and fully cured values, so no cure is estimated from it.');
        } else {
          var q = (v.tg - v.tg0) / (v.tg1 - v.tg0);
          r.xTg = q / (v.lambda + q * (1 - v.lambda));
          r.rows.push(['Degree of cure from the measured glass transition', fmt(100 * r.xTg) + '%']);
          if (Math.abs(r.xTg - x) > 0.05) {
            r.notes.push('The two estimates differ by more than 5 percentage points. Check the total heat, the filler content and the fitted constants.');
          }
        }
      }
    }
    return r;
  }

  // ------------------------------------------------------------ battery electrode
  function electrode(v) {
    var sum = v.active + v.carbon + v.binder;
    if (Math.abs(sum - 100) > 0.11) return { error: 'The three weight percentages add up to ' + fmt(sum) + '. They need to add up to 100.' };
    if (v.carbon > 0 && !has(v.rhoc)) return { error: 'Still needed: the density of the conductive additive.' };
    if (v.binder > 0 && !has(v.rhob)) return { error: 'Still needed: the density of the binder.' };
    var solid = 100 / (v.active / v.rhoa + (v.carbon ? v.carbon / v.rhoc : 0) + (v.binder ? v.binder / v.rhob : 0));
    var density = 10 * v.loading / v.thickness;
    if (density > solid) {
      return { error: 'The coating comes out denser (' + fmt(density) + ' g/cm³) than its solids (' + fmt(solid) + ' g/cm³). Check that the foil is excluded and that the weight is for one side.' };
    }
    var area = v.loading * v.active / 100 * v.capacity / 1000;
    var r = {
      porosity: 1 - density / solid, density: density, solid: solid, area: area,
      main: ['Porosity', fmt(100 * (1 - density / solid)) + '%'],
      rows: [['Coating density (g/cm³)', fmt(density)], ['Density of the solids (g/cm³)', fmt(solid)],
        ['Areal capacity, one side (mAh/cm²)', fmt(area)], ['Capacity per coating volume (mAh/cm³)', fmt(area / v.thickness * 1e4)]],
      notes: []
    };
    if (has(v.other)) {
      r.np = v.role === 'negative' ? area / v.other : v.other / area;
      r.rows.push(['Negative to positive capacity ratio (N/P)', fmt(r.np)]);
      if (r.np <= 1) r.notes.push('An N/P ratio at or below 1 leaves no spare capacity in the negative electrode. With graphite, this raises the risk of lithium plating.');
    }
    return r;
  }

  // ------------------------------------------------------------ composite laminate
  function laminate(v) {
    var vf = v.plies * v.faw / (1000 * v.rhof * v.thickness);
    if (vf >= 1) return { error: 'The fibre alone would fill more than the measured thickness. Check the fibre areal weight, the number of plies and the thickness.' };
    var r = {
      vf: vf, main: ['Fibre volume fraction from thickness', fmt(100 * vf) + '%'],
      rows: [['Cured ply thickness (mm)', fmt(v.thickness / v.plies)]], notes: []
    };
    if (vf > 0.785) r.notes.push('That is a very high fibre content. Parallel round fibres in a square pattern touch at 78.5%, so check the inputs.');
    if (has(v.target)) {
      r.need = v.plies * v.faw / (1000 * v.rhof * v.target / 100);
      r.rows.push(['Laminate thickness for the target fibre content (mm)', fmt(r.need)]);
    }
    if (has(v.wf, v.rhom, v.density)) {
      var w = v.wf / 100;
      r.voids = 1 - v.density * (w / v.rhof + (1 - w) / v.rhom);
      r.vfd = v.density * w / v.rhof;
      r.rows.push(['Fibre volume fraction from density', fmt(100 * r.vfd) + '%'], ['Void content', fmt(100 * r.voids) + '%']);
      if (r.voids < 0) r.notes.push('The void content is below zero, which is not physical. A small error in a density or in the fibre weight content is enough to cause this.');
      else r.notes.push('Void content is a small difference between large numbers. An error of 0.01 g/cm³ in the laminate density changes it by about ' + fmt(1 / (v.density / (1 - r.voids))) + ' percentage points.');
    }
    return r;
  }

  // ------------------------------------------------------------ adiabatic exotherm
  function exotherm(v) {
    var rise = v.heat * v.reactive / 100 * (1 - v.cured / 100) / v.cp;
    var r = {
      rise: rise, peak: v.start + rise,
      main: ['Temperature with no heat loss', fmt(v.start + rise) + ' °C'],
      rows: [['Temperature rise', fmt(rise) + ' °C'], ['Heat released per gram of mix', fmt(rise * v.cp) + ' J/g']],
      notes: ['This is the full-cure, no-heat-loss case. Thin sections usually lose heat more readily. The centre of a thick section can approach this temperature.',
        'Heat from decomposition is not counted. Check the thermal stability of the formulation and the supplier’s processing limits before mixing.']
    };
    return r;
  }

  // ------------------------------------------------------------ coating coverage and VOC
  function coating(v) {
    var solids = v.solids / (1 + v.thinner / 100);
    var r = {
      wet: 100 * v.dry / solids, spread: 10 * v.solids / v.dry,
      litres: v.area * v.dry / (10 * v.solids) / (1 - v.loss / 100), notes: []
    };
    r.main = ['Wet film thickness (µm)', fmt(r.wet)];
    r.rows = [['Theoretical coverage (m² per litre of paint)', fmt(r.spread)], ['Paint needed, with losses (litres)', fmt(r.litres)]];
    if (v.thinner) r.rows.push(['Thinner needed (litres)', fmt(r.litres * v.thinner / 100)]);
    if (has(v.density, v.weight)) {
      var water = v.water || 0, voc = 10 * v.density * (100 - v.weight - water);
      var rest = 1 - v.density * water / 100;
      if (v.weight + water > 100) return { error: 'Solids and water add up to more than 100% by weight.' };
      if (rest <= 0) return { error: 'The water would fill the whole litre of paint. Check the density and the water content.' };
      r.voc = voc;
      r.vocLess = voc / rest;
      r.rows.push(['VOC of the paint as supplied (g/L)', fmt(voc)]);
      if (water) r.rows.push(['VOC less water (g/L)', fmt(r.vocLess)]);
      r.notes.push('The VOC figures leave out added thinner and assume no exempt solvents.');
    }
    return r;
  }

  // ------------------------------------------------------------ resin and solvent match (Hansen RED)
  function resinMatch(v, solvents) {
    var list = solvents.filter(function (s) {
      return s[1] !== '7732-18-5' && s[7] < 1 && (!has(v.flash) || (s[6] !== null && s[6] >= v.flash));
    }).map(function (s) {
      return { s: s, red: Math.sqrt(4 * Math.pow(s[2] - v.d, 2) + Math.pow(s[3] - v.p, 2) + Math.pow(s[4] - v.h, 2)) / v.r };
    }).sort(function (a, b) { return a.red - b.red; });
    var inside = list.filter(function (q) { return q.red < 1; }).length;
    return {
      list: list, inside: inside,
      main: ['Solvents inside the radius', inside + ' of ' + list.length], rows: [],
      table: {
        caption: 'Closest solvents', head: ['Solvent', 'RED', 'Boils, °C', 'Flash, °C'],
        rows: list.slice(0, 15).map(function (q) {
          return [q.s[0] + (q.s[8] ? ' (can form peroxides)' : ''), fmt(q.red), q.s[5] === null ? 'Not on file' : String(q.s[5]), q.s[6] === null ? 'Not on file' : String(q.s[6])];
        })
      },
      notes: ['Below 1 suggests the solvent dissolves the resin, near 1 is uncertain, and above 1 suggests it does not.']
    };
  }

  // ------------------------------------------------------------ XPS peaks. Last column: source number on the page.
  var PEAKS = [
    ['C 1s', 'Carbide', 282, 283.5, 1], ['C 1s', 'Graphitic carbon (sp²)', 284, 284.5, 1],
    ['C 1s', 'C–C and C–H, including surface contamination', 284.8, 285, 1], ['C 1s', 'C–O', 286, 286, 1],
    ['C 1s', 'C–N or C–S', 286.1, 287, 2], ['C 1s', 'C=O, including carboxyl and ester', 287.5, 289, '1, 9'], ['C 1s', 'Carbonate', 288, 290, 1],
    ['C 1s', 'CF₂', 292, 292, 1], ['C 1s', 'CF₃', 293, 293, 1],
    ['O 1s', 'Aluminium oxide', 531.1, 531.1, 1], ['O 1s', 'Metal carbonate', 531, 532, 1],
    ['O 1s', 'Organic oxygen (C–O and C=O overlap)', 531.5, 533, 1], ['O 1s', 'Silica', 532.9, 532.9, 1],
    ['N 1s', 'Amine', 399.5, 400, '2, 3'], ['N 1s', 'Protonated amine', 400.9, 401.9, '2, 3'], ['N 1s', 'Nitrate', 407.1, 409.1, 2],
    ['F 1s', 'Organic fluorine (C–F)', 687.2, 689, '4, 7'],
    ['Si 2p', 'Silicone (Si–C)', 102.6, 102.6, 5], ['Si 2p', 'Silica (Si–O)', 103.2, 103.5, '2, 5'],
    ['S 2p', 'Thiol, thioether or disulfide', 163.1, 163.7, '2, 6'], ['S 2p', 'Oxidised sulfur, such as sulfite or sulfate', 167.5, 168.9, '2, 6'],
    ['Ti 2p₃/₂', 'Titanium metal', 454.1, 454.1, 1], ['Ti 2p₃/₂', 'Titanium nitride', 454.9, 454.9, 1], ['Ti 2p₃/₂', 'Titanium dioxide', 458.2, 458.5, 1]
  ];

  function xps(v) {
    var shift = has(v.carbon) ? v.reference - v.carbon : 0, e = v.energy + shift;
    var hits = PEAKS.map(function (p) { return { p: p, off: Math.max(p[2] - e, e - p[3], 0) }; })
      .filter(function (q) { return q.off <= v.window + 1e-9; }).sort(function (a, b) { return a.off - b.off; });
    var r = {
      energy: e, hits: hits, main: ['Binding energy used (eV)', fmt(e)],
      rows: has(v.carbon) ? [['Correction applied (eV)', (shift > 0 ? '+' : '') + fmt(shift)]] : [], notes: []
    };
    if (!hits.length) r.notes.push('Nothing in this short table lies within the window. That does not mean the peak is unusual; use a full reference database.');
    else {
      r.table = {
        caption: 'Possible assignments', text: 1, head: ['Line', 'State', 'Reported, eV', 'Source'],
        rows: hits.map(function (q) {
          var p = q.p; return [p[0], p[1], p[2] === p[3] ? p[2].toFixed(1) : p[2].toFixed(1) + '–' + p[3].toFixed(1), '[' + p[4] + ']'];
        })
      };
      r.notes.push('An assignment needs support from the other peaks of the same compound and their areas.');
    }
    if (Math.abs(shift) > 10) r.notes.push('That is a large charge correction. Check that the measured carbon peak is the right one.');
    return r;
  }

  // ------------------------------------------------------------ curing agent selector
  // temp and time: conditions the chemistry normally meets. good and poor: scored against priorities and limits.
  var AGENTS = [
    { name: 'Aliphatic amine', app: 'coating adhesive composite flooring casting', temp: 'room warm', time: 'minutes', good: 'chemical viscosity', poor: 'flexible odour damp',
      why: 'cures quickly at room temperature, with low viscosity', trade: 'short working time, high heat release, odour, and surface blush in humid air', test: 'heat build-up in small monitored trials, and surface appearance in humid air' },
    { name: 'Polyetheramine', app: 'adhesive composite flooring casting', temp: 'room warm', time: 'hours', good: 'flexible colour viscosity odour', poor: 'heat',
      why: 'long working time, low viscosity, very low colour and good flexibility', trade: 'slow cure and a moderate glass transition (about 25–100 °C)', test: 'time to handling strength at the lowest cure temperature, and glass transition' },
    { name: 'Cycloaliphatic amine', app: 'coating adhesive composite flooring casting', temp: 'room warm hot', time: 'hour', good: 'heat colour chemical viscosity', poor: 'flexible',
      why: 'very low colour, with a high glass transition after a baked cure', trade: 'somewhat brittle, and full properties need heat', test: 'glass transition and impact after the real cure schedule' },
    { name: 'Polyamide', app: 'coating adhesive', temp: 'room', time: 'hour hours', good: 'flexible', poor: 'viscosity colour heat',
      why: 'flexible, with very good corrosion resistance and a forgiving mix ratio', trade: 'higher viscosity, colour, and sluggish cure in the cold', test: 'cure at the lowest site temperature, and corrosion resistance' },
    { name: 'Amidoamine', app: 'coating adhesive flooring', temp: 'room', time: 'hour', good: '', poor: 'colour heat',
      why: 'properties between those of amines and polyamides', trade: 'coloured, with a moderate glass transition', test: 'adhesion to the real substrate, and chemical resistance' },
    { name: 'Phenalkamine', app: 'coating flooring', temp: 'cold room', time: 'hour', good: 'damp chemical', poor: 'colour viscosity heat flexible',
      why: 'cures at temperatures down to about freezing, with chemical resistance', trade: 'dark colour and high viscosity', test: 'through-cure and surface tack at the lowest site temperature and highest humidity' },
    { name: 'Aromatic amine', app: 'coating adhesive composite casting', temp: 'hot', time: 'hours', good: 'heat chemical', poor: 'viscosity colour flexible',
      why: 'high glass transition (about 160–220 °C in some formulations) and strength after a heated cure', trade: 'needs a hot cure, is often solid, and some types carry serious health classifications', test: 'glass transition after the full cure schedule; check the safety data sheet and local rules first' },
    { name: 'Anhydride', app: 'composite casting', temp: 'hot', time: 'hours', good: 'heat viscosity', poor: 'damp flexible',
      why: 'long working time and low heat release, which suit large castings and electrical insulation', trade: 'usually needs a heated cure, often with an accelerator, and must be kept dry', test: 'heat build-up in small monitored trials, and electrical properties' },
    { name: 'Dicyandiamide', app: 'coating adhesive composite', temp: 'hot', time: 'onepart', good: 'heat', poor: 'flexible',
      why: 'one-part systems with a storage life of months', trade: 'cures at about 160–180 °C unless accelerated, and releases much heat, so it suits thin sections', test: 'storage stability with the chosen accelerator, and heat release in small monitored trials' },
    { name: 'Mercaptan', app: 'adhesive', temp: 'cold room', time: 'minutes', good: '', poor: 'odour heat chemical',
      why: 'sets in minutes and cures below 0 °C with an amine accelerator', trade: 'very short working time and odour', test: 'strength development at the lowest use temperature, and long-term heat and water exposure' }
  ];
  var WORDS = {
    app: { coating: 'coating', adhesive: 'adhesive', composite: 'composite', flooring: 'flooring', casting: 'casting' },
    temp: { cold: '0–10 °C', room: 'room temperature', warm: '60–100 °C', hot: 'above 120 °C' },
    time: { minutes: 'minutes', hour: 'about an hour', hours: 'several hours', onepart: 'one-part storage' },
    want: { chemical: 'chemical resistance', flexible: 'flexibility', heat: 'heat resistance', damp: 'damp conditions', colour: 'low colour' },
    limit: { odour: 'low odour', viscosity: 'low viscosity' }
  };

  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function fits(a, key, value) { return a[key].split(' ').indexOf(value) >= 0; }

  // Search on Knowde by chemistry, so no single supplier is favoured. Knowde lists mercaptan hardeners as thiols.
  function knowde(name) {
    var term = (name === 'Mercaptan' ? 'thiol' : name.toLowerCase()) + ' curing agent';
    return 'https://www.knowde.com/f/k_' + encodeURIComponent(term) + '/products';
  }

  function curing(v) {
    var wants = Object.keys(WORDS.want).filter(function (k) { return v[k]; });
    if (wants.length > 2) return { error: 'Choose up to two priorities.' };
    if (v.limit && v.limit !== 'none') wants = wants.concat(v.limit);
    function matches(app, temp, time) {
      return AGENTS.filter(function (a) { return fits(a, 'app', app) && fits(a, 'temp', temp) && fits(a, 'time', time); });
    }
    function label(k) { return WORDS.want[k] || WORDS.limit[k]; }

    var found = matches(v.app, v.temp, v.time).map(function (a, i) {
      var good = wants.filter(function (k) { return fits(a, 'good', k); });
      var poor = wants.filter(function (k) { return fits(a, 'poor', k); });
      return { a: a, good: good, poor: poor, score: good.length - poor.length - i / 100 };
    }).sort(function (x, y) { return y.score - x.score; }).slice(0, 3);

    if (found.length) {
      return {
        names: found.map(function (f) { return f.a.name; }), main: ['Consider first', found[0].a.name], rows: [],
        notes: ['Temperature and working time are broad ranges. Confirm both for the chosen grade at the real mixing temperature and batch size.',
          'Knowde is an independent marketplace. Its listings are search results, not recommendations.'],
        cards: found.map(function (f) {
          return {
            title: f.a.name, good: f.good.map(label), poor: f.poor.map(label), find: knowde(f.a.name),
            rows: [['Why it fits', cap(f.a.why)], ['Trade-off', cap(f.a.trade)], ['Test first', cap(f.a.test)]]
          };
        })
      };
    }

    // No match: show which temperature or working time to change, and what that would give.
    var changes = [];
    ['time', 'temp'].forEach(function (key) {
      Object.keys(WORDS[key]).forEach(function (alt) {
        if (alt === v[key]) return;
        var m = key === 'time' ? matches(v.app, v.temp, alt) : matches(v.app, alt, v.time);
        if (m.length) changes.push([(key === 'time' ? 'Working time: ' : 'Cure temperature: ') + WORDS[key][alt], m.map(function (a) { return a.name; }).join(', ')]);
      });
    });
    return {
      names: [], changes: changes, main: ['No common chemistry fits all three', 'Change temperature or time'], rows: [], notes: [],
      cards: [{ title: 'What one change gives', rows: changes.length ? changes : [['Next step', 'Change both the cure temperature and the working time.']] }]
    };
  }

  var TOOLS = {
    'surface-energy': surfaceEnergy, 'cure': cure, 'electrode': electrode, 'laminate': laminate, 'exotherm': exotherm,
    'coating': coating, 'resin-match': function (v) { return resinMatch(v, window.GCX_SOLVENTS); }, 'xps': xps, 'curing': curing
  };

  if (typeof module !== 'undefined') {
    module.exports = {
      surfaceEnergy: surfaceEnergy, cure: cure, tgAt: tgAt, electrode: electrode, laminate: laminate, exotherm: exotherm, coating: coating,
      resinMatch: resinMatch, xps: xps, curing: curing, AGENTS: AGENTS, WORDS: WORDS, PEAKS: PEAKS, fmt: fmt
    };
    return;
  }

  // ------------------------------------------------------------ form handling, shared by every tool above
  var form = document.querySelector('[data-tool]');
  if (!form) return;
  var out = document.querySelector('[data-results]'), body = document.querySelector('[data-body]');
  var message = document.querySelector('[data-message]'), copied = document.querySelector('[data-copied]');
  var fields = Array.prototype.filter.call(form.elements, function (x) { return x.name; });
  var start = fields.map(function (x) { return x.type === 'checkbox' ? x.checked : x.value; });

  function bad(x) {
    if (x.type !== 'number') return false;
    return x.validity.badInput || x.validity.rangeUnderflow || x.validity.rangeOverflow || (x.value !== '' && 'above' in x.dataset && !(Number(x.value) > Number(x.dataset.above)));
  }
  function empty(x) { return x.type !== 'checkbox' && x.value === '' && !('optional' in x.dataset); }
  function setError(x, on) {
    var p = document.getElementById(x.id + '-error');
    if (!p) return;
    x.closest('.field').classList.toggle('has-error', on);
    x.setAttribute('aria-invalid', String(on));
    p.textContent = on ? x.dataset.rule : '';
  }
  function el(tag, text, cls) {
    var e = document.createElement(tag);
    if (text) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  }
  function list(rows, main) {
    var dl = el('dl');
    (main ? [main] : []).concat(rows).forEach(function (r, i) {
      var d = el('div', '', main && !i ? 'calc__main' : '');
      d.appendChild(el('dt', r[0]));
      d.appendChild(el('dd', r[1]));
      dl.appendChild(d);
    });
    return dl;
  }
  function agentCard(c, first) {
    var card = el('article', '', 'agent' + (first ? ' agent--first' : '')), tags = el('ul', '', 'agent__tags'), a = el('a', 'Find suppliers on Knowde', 'agent__find');
    if (first) card.appendChild(el('p', 'Consider first', 'agent__flag'));
    card.appendChild(el('h3', c.title));
    c.good.forEach(function (t) { tags.appendChild(el('li', 'Meets: ' + t, 'is-good')); });
    c.poor.forEach(function (t) { tags.appendChild(el('li', 'Weak on: ' + t)); });
    if (tags.firstChild) card.appendChild(tags);
    card.appendChild(list(c.rows));
    a.href = c.find; a.target = '_blank'; a.rel = 'noopener';
    a.appendChild(el('span', ' for ' + c.title.toLowerCase() + ' curing agents (opens in a new tab)', 'sr-only'));
    card.appendChild(a);
    return card;
  }
  function table(t) {
    var e = el('table'), head = e.createTHead().insertRow(), tb;
    e.insertBefore(el('caption', t.caption), e.firstChild);
    t.head.forEach(function (h, i) { var th = el('th', h, t.text === i ? 'is-text' : ''); th.scope = 'col'; head.appendChild(th); });
    tb = e.createTBody();
    t.rows.forEach(function (r) {
      var tr = tb.insertRow();
      r.forEach(function (c, i) {
        if (i) { var td = tr.insertCell(); td.textContent = c; if (t.text === i) td.className = 'is-text'; return; }
        var th = el('th', c); th.scope = 'row'; tr.appendChild(th);
      });
    });
    return e;
  }

  function update() {
    copied.textContent = '';
    var wrong = fields.filter(bad)[0], missing = fields.filter(empty)[0], v = {}, r;
    fields.forEach(function (x) { v[x.name] = x.type === 'checkbox' ? x.checked : x.type === 'number' ? (x.value === '' ? null : Number(x.value)) : x.value; });
    if (wrong) r = { error: 'Check ' + wrong.dataset.name + '.' };
    else if (missing) r = { error: 'Still needed: ' + missing.dataset.name + '.' };
    else r = TOOLS[form.dataset.tool](v);
    out.hidden = !!r.error;
    message.classList.toggle('sr-only', !r.error);
    message.textContent = r.error || r.main[0] + ': ' + r.main[1];
    if (r.error) return;
    body.textContent = '';
    var agents = r.cards && r.cards[0].find;
    if (!agents) body.appendChild(list(r.rows, r.main));
    if (r.table) body.appendChild(table(r.table));
    (r.cards || []).forEach(function (c, i) {
      if (agents) return body.appendChild(agentCard(c, !i));
      body.appendChild(el('h3', c.title));
      var dl = list(c.rows); dl.className = 'calc__card'; body.appendChild(dl);
    });
    r.notes.forEach(function (n) { body.appendChild(el('p', n, 'field__hint')); });
  }

  function fill(get) {
    fields.forEach(function (x, i) {
      var value = get(x, i);
      if (x.type === 'checkbox') x.checked = value === true || value === '1';
      else {
        x.value = value;
        if (x.tagName === 'SELECT' && x.selectedIndex < 0) x.selectedIndex = 0;
      }
      setError(x, bad(x));
    });
    update();
  }

  form.addEventListener('input', function (e) { setError(e.target, false); update(); });
  form.addEventListener('change', function (e) { setError(e.target, bad(e.target)); });
  form.addEventListener('submit', function (e) { e.preventDefault(); });
  form.querySelector('[data-example]').addEventListener('click', function () { fill(function (x) { return x.dataset.example || ''; }); });
  form.querySelector('[data-clear]').addEventListener('click', function () { fill(function (x, i) { return start[i]; }); });
  document.querySelector('[data-copy]').addEventListener('click', function () {
    var q = new URLSearchParams();
    fields.forEach(function (x) {
      if (x.type === 'checkbox') { if (x.checked) q.set(x.name, '1'); } else q.set(x.name, x.value);
    });
    history.replaceState(null, '', '#' + q);
    function say(text) { copied.textContent = text; }
    var inBar = 'The link is now in the address bar.';
    if (!navigator.clipboard) return say(inBar);
    navigator.clipboard.writeText(location.href).then(function () { say('Link copied.'); }, function () { say(inBar); });
  });

  // Shared links hold one value per field, after the #.
  function openLink() {
    var q = new URLSearchParams(location.hash.slice(1));
    if (!fields.some(function (x) { return q.has(x.name); })) return false;
    fill(function (x) { return q.get(x.name) || ''; });
    return true;
  }
  window.addEventListener('hashchange', openLink);
  if (!openLink()) update();
})();
