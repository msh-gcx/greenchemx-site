/* =============================================================================
   GreenChemX — site behavior
   No dependencies. Every animation is opt-out via prefers-reduced-motion.
   ============================================================================= */

(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------------------------------------------------------------------------
     Theme
     The initial theme is applied by a blocking snippet in <head> to avoid a
     flash; this only wires up the toggle and keeps the label truthful.
     ------------------------------------------------------------------------- */
  function initTheme() {
    var toggles = document.querySelectorAll('[data-theme-toggle]');
    if (!toggles.length) return;

    function sync() {
      var isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      toggles.forEach(function (btn) {
        btn.setAttribute('aria-pressed', String(isDark));
        btn.setAttribute('aria-label', isDark ? 'Switch to light theme' : 'Switch to dark theme');
      });
    }

    toggles.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        try {
          localStorage.setItem('gcx-theme', next);
        } catch (e) {
          /* Private mode — the choice just won't persist. */
        }
        sync();
      });
    });

    sync();
  }

  /* ---------------------------------------------------------------------------
     Sticky header shadow
     ------------------------------------------------------------------------- */
  function initHeader() {
    var header = document.querySelector('.site-header');
    if (!header) return;

    var ticking = false;
    function update() {
      header.classList.toggle('is-stuck', window.scrollY > 8);
      ticking = false;
    }
    window.addEventListener(
      'scroll',
      function () {
        if (!ticking) {
          ticking = true;
          requestAnimationFrame(update);
        }
      },
      { passive: true }
    );
    update();
  }

  /* ---------------------------------------------------------------------------
     Mobile navigation
     ------------------------------------------------------------------------- */
  function initMobileNav() {
    var openBtn = document.querySelector('[data-nav-open]');
    var closeBtn = document.querySelector('[data-nav-close]');
    var drawer = document.getElementById('mobile-nav');
    if (!openBtn || !drawer) return;

    var lastFocused = null;

    function open() {
      lastFocused = document.activeElement;
      drawer.classList.add('is-open');
      document.body.classList.add('nav-open');
      openBtn.setAttribute('aria-expanded', 'true');
      drawer.removeAttribute('aria-hidden');
      drawer.inert = false;
      var first = drawer.querySelector('a, button');
      if (first) first.focus();
    }

    function close() {
      drawer.classList.remove('is-open');
      document.body.classList.remove('nav-open');
      openBtn.setAttribute('aria-expanded', 'false');
      drawer.setAttribute('aria-hidden', 'true');
      drawer.inert = true;
      if (lastFocused) lastFocused.focus();
    }

    drawer.inert = true;

    openBtn.addEventListener('click', open);
    if (closeBtn) closeBtn.addEventListener('click', close);

    drawer.addEventListener('click', function (e) {
      if (e.target.closest('a')) close();
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && drawer.classList.contains('is-open')) close();
    });

    // Leaving the mobile breakpoint with the drawer open would trap the page.
    window.matchMedia('(min-width: 80rem)').addEventListener('change', function (e) {
      if (e.matches && drawer.classList.contains('is-open')) close();
    });
  }

  /* ---------------------------------------------------------------------------
     Mega menu
     Click is the primary interaction; hover is an accelerator on fine pointers
     only. Escape, focus-out and outside-click all close. Disabled below the
     nav breakpoint, where the drawer carries the same content.
     ------------------------------------------------------------------------- */
  function initMegaMenu() {
    var header = document.querySelector('[data-nav-root]');
    if (!header) return;

    var triggers = Array.prototype.slice.call(header.querySelectorAll('[data-menu-trigger]'));
    if (!triggers.length) return;

    var desktop = window.matchMedia('(min-width: 80rem)');
    var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    var openKey = null;
    var hoverTimer = null;
    var closeTimer = null;

    function panelFor(key) {
      return header.querySelector('[data-menu-panel="' + key + '"]');
    }

    function triggerFor(key) {
      return header.querySelector('[data-menu-trigger="' + key + '"]');
    }

    function open(key) {
      // Below the breakpoint the panels are display:none and the drawer owns
      // this content — opening would only leave a lying aria-expanded behind.
      if (!desktop.matches) return;
      if (openKey === key) return;
      if (openKey) close(openKey);

      var panel = panelFor(key);
      var trigger = triggerFor(key);
      if (!panel || !trigger) return;

      panel.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      header.classList.add('is-menu-open');
      openKey = key;
    }

    function close(key) {
      var k = key || openKey;
      if (!k) return;
      var panel = panelFor(k);
      var trigger = triggerFor(k);
      if (panel) panel.hidden = true;
      if (trigger) trigger.setAttribute('aria-expanded', 'false');
      if (openKey === k) openKey = null;
      if (!openKey) header.classList.remove('is-menu-open');
    }

    function closeAll() {
      triggers.forEach(function (t) {
        close(t.dataset.menuTrigger);
      });
    }

    function clearTimers() {
      clearTimeout(hoverTimer);
      clearTimeout(closeTimer);
    }

    triggers.forEach(function (trigger) {
      var key = trigger.dataset.menuTrigger;

      trigger.addEventListener('click', function () {
        clearTimers();
        if (openKey === key) close(key);
        else open(key);
      });

      trigger.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          open(key);
          var first = panelFor(key).querySelector('a');
          if (first) first.focus();
        }
      });

      if (finePointer.matches) {
        trigger.addEventListener('mouseenter', function () {
          if (!desktop.matches) return;
          clearTimers();
          // Small delay so sweeping the cursor across the bar doesn't flash panels.
          hoverTimer = setTimeout(function () {
            open(key);
          }, 90);
        });
      }
    });

    if (finePointer.matches) {
      header.addEventListener('mouseleave', function () {
        clearTimers();
        closeTimer = setTimeout(closeAll, 180);
      });
      header.addEventListener('mouseenter', function () {
        clearTimeout(closeTimer);
      });
    }

    // On document, not the header: a hover-opened panel leaves focus outside
    // the header, and a keydown there would never bubble to it.
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || !openKey) return;
      var trigger = triggerFor(openKey);
      var focusWasInside = header.contains(document.activeElement);
      close(openKey);
      if (trigger && focusWasInside) trigger.focus();
    });

    // Tabbing out of the header closes whatever is open.
    header.addEventListener('focusout', function (e) {
      if (!openKey) return;
      if (e.relatedTarget && header.contains(e.relatedTarget)) return;
      closeAll();
    });

    document.addEventListener('pointerdown', function (e) {
      if (openKey && !header.contains(e.target)) closeAll();
    });

    desktop.addEventListener('change', function (e) {
      if (!e.matches) closeAll();
    });
  }

  /* ---------------------------------------------------------------------------
     Scroll reveal
     ------------------------------------------------------------------------- */
  function initReveal() {
    var items = document.querySelectorAll('[data-reveal]');
    if (!items.length) return;

    if (reduceMotion.matches || !('IntersectionObserver' in window)) {
      items.forEach(function (el) {
        el.classList.add('is-visible');
      });
      return;
    }

    // Hide only once this script is here to un-hide.
    document.documentElement.classList.add('has-reveal');

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 }
    );

    items.forEach(function (el) {
      // Stagger within a group, not across the whole page.
      var group = el.closest('[data-reveal-group]');
      if (group) {
        var siblings = Array.prototype.slice.call(group.querySelectorAll('[data-reveal]'));
        el.style.setProperty('--reveal-delay', Math.min(siblings.indexOf(el), 7) * 90 + 'ms');
      }
      observer.observe(el);
    });

    // Safety net: if the observer never fired (background tab, prerender, an
    // embedded webview that isn't compositing), nothing above the fold would
    // ever become visible. Sweep once the page has settled.
    window.addEventListener('load', function () {
      setTimeout(function () {
        document.querySelectorAll('[data-reveal]:not(.is-visible)').forEach(function (el) {
          if (el.getBoundingClientRect().top < window.innerHeight * 1.2) {
            el.classList.add('is-visible');
          }
        });
      }, 900);
    });
  }

  /* ---------------------------------------------------------------------------
     Process timeline rules
     ------------------------------------------------------------------------- */
  function initProcess() {
    var steps = document.querySelectorAll('.process__step');
    if (!steps.length) return;

    if (reduceMotion.matches || !('IntersectionObserver' in window)) {
      steps.forEach(function (s) {
        s.classList.add('is-visible');
      });
      return;
    }

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var el = entry.target;
          var delay = parseInt(el.dataset.stepDelay || '0', 10);
          setTimeout(function () {
            el.classList.add('is-visible');
          }, delay);
          observer.unobserve(el);
        });
      },
      { threshold: 0.3 }
    );

    steps.forEach(function (el, i) {
      el.dataset.stepDelay = String(i * 140);
      observer.observe(el);
    });
  }

  /* ---------------------------------------------------------------------------
     Engagement brief form
     Validates on blur (never per keystroke), reports errors beside the field,
     announces them, and moves focus to the first problem.
     ------------------------------------------------------------------------- */
  function initForm() {
    var form = document.querySelector('[data-validate]');
    if (!form) return;

    var sentEl = form.querySelector('[data-status="sent"]');
    var failedEl = form.querySelector('[data-status="failed"]');
    var submitBtn = form.querySelector('[type="submit"]');

    // A tool page can name its topic. Its figures stay behind: the form asks for a general description.
    var question = form.querySelector('#problem');
    var topic = {
      '#from=epoxy-amine-calculator': 'Epoxy mix ratio: ',
      '#from=solvent-selector': 'Solvent change: ',
      '#from=resin-selector': 'Resin choice: ',
      '#from=epoxy-resin-selector': 'Epoxy resin choice: ',
      '#from=polyol-isocyanate-selector': 'Polyol and isocyanate choice: ',
      '#from=curing-agent-selector': 'Curing agent choice: ',
      '#from=cure-glass-transition-calculator': 'Cure and glass transition: ',
      '#from=epoxy-exotherm-calculator': 'Heat build-up during cure: ',
      '#from=resin-solvent-match': 'Resin and solvent match: ',
      '#from=coating-coverage-voc-calculator': 'Coating coverage and VOC: ',
      '#from=surface-energy-calculator': 'Surface energy and wetting: ',
      '#from=xps-peak-finder': 'XPS analysis: ',
      '#from=composite-laminate-calculator': 'Composite laminate: ',
      '#from=battery-electrode-calculator': 'Battery electrode: ',
      '#from=impurity-mass-difference-finder': 'Unknown impurity: ',
      '#from=molecular-weight-calculator': 'Composition: ',
      '#from=accelerated-aging-calculator': 'Accelerated aging: ',
      '#from=service-life-estimator': 'Service life: ',
      '#from=moisture-diffusion-calculator': 'Moisture uptake and drying: ',
      '#from=dew-point-coating-calculator': 'Coating conditions: ',
      '#from=polyurethane-mix-ratio-calculator': 'Polyurethane mix ratio: ',
      '#from=pigment-volume-concentration-calculator': 'Pigment volume concentration: ',
      '#from=crystallization-yield-calculator': 'Crystallization: ',
      '#from=xps-composition-thickness-calculator': 'XPS composition and film thickness: ',
      '#from=thermal-mismatch-stress-calculator': 'Thermal mismatch: ',
      '#from=lap-joint-stress-calculator': 'Lap joint stress: ',
      '#from=bond-strength-estimator': 'Bond strength: ',
      '#from=materials-unit-converter': 'Test results: ',
      '#from=tool-advisor': 'Tool Advisor: '
    }[location.hash];
    if (question && !question.value && topic) {
      question.value = topic;
    }

    function fieldOf(input) {
      return input.closest('.field');
    }

    function messageFor(input) {
      if (input.validity.valueMissing) {
        return input.dataset.errorRequired || 'This field is required.';
      }
      if (input.validity.typeMismatch && input.type === 'email') {
        return 'Enter a valid email address, e.g. name@company.com';
      }
      if (input.validity.tooShort) {
        return 'Please add a little more detail: at least ' + input.minLength + ' characters.';
      }
      return input.validationMessage || 'Please check this field.';
    }

    function validate(input) {
      var field = fieldOf(input);
      if (!field) return true;
      var errorEl = field.querySelector('.field__error');
      var ok = input.checkValidity();

      // tooShort only applies once the value is user-dirty, so a pasted or
      // programmatically set value would slip past checkValidity alone.
      var min = input.minLength;
      if (ok && min > 0 && input.value.length > 0 && input.value.length < min) {
        ok = false;
        field.classList.add('has-error');
        input.setAttribute('aria-invalid', 'true');
        if (errorEl) {
          errorEl.textContent =
            'Please add a little more detail: at least ' + min + ' characters.';
        }
        return false;
      }

      field.classList.toggle('has-error', !ok);
      input.setAttribute('aria-invalid', ok ? 'false' : 'true');
      if (errorEl) errorEl.textContent = ok ? '' : messageFor(input);
      return ok;
    }

    var inputs = form.querySelectorAll('input[required], textarea[required], select[required], input[type="email"]');

    inputs.forEach(function (input) {
      input.addEventListener('blur', function () {
        validate(input);
      });
      // Once a field is marked bad, correct it live so the error clears promptly.
      input.addEventListener('input', function () {
        if (fieldOf(input) && fieldOf(input).classList.contains('has-error')) validate(input);
      });
    });

    form.addEventListener('submit', function (e) {
      e.preventDefault();

      var firstBad = null;
      inputs.forEach(function (input) {
        if (!validate(input) && !firstBad) firstBad = input;
      });

      if (firstBad) {
        firstBad.focus();
        firstBad.scrollIntoView({
          behavior: reduceMotion.matches ? 'auto' : 'smooth',
          block: 'center'
        });
        return;
      }

      // Deliver through Web3Forms (form action). Multiple "need" boxes are joined into one field.
      var data = new FormData(form);
      var needs = data.getAll('need');
      data.delete('need');
      if (needs.length) data.append('need', needs.join(', '));

      function show(el) {
        [sentEl, failedEl].forEach(function (s) { if (s) s.classList.remove('is-visible'); });
        if (el) { el.classList.add('is-visible'); el.focus(); }
      }

      if (submitBtn) { submitBtn.disabled = true; submitBtn.setAttribute('aria-busy', 'true'); }

      fetch(form.action, { method: 'POST', body: data, headers: { Accept: 'application/json' } })
        .then(function (res) { return res.json().then(function (j) { return res.ok && j.success; }); })
        .catch(function () { return false; })
        .then(function (ok) {
          if (submitBtn) submitBtn.removeAttribute('aria-busy');
          if (ok) {
            show(sentEl);
            form.querySelectorAll('input, textarea, select, button').forEach(function (el) {
              el.disabled = true;
            });
          } else {
            show(failedEl);
            if (submitBtn) submitBtn.disabled = false;
          }
        });
    });
  }

  /* ---------------------------------------------------------------------------
     Account
     One account serves both sites. The database sets the cookie gcx_member=1
     while someone is signed in; it holds nothing else.
     ------------------------------------------------------------------------- */
  function initAccount() {
    var link = document.querySelector('.nav__account');
    if (!link) return;
    var url = new URL(link.href), isTool = link.hasAttribute('data-join');
    var here = (location.origin === url.origin ? '' : location.origin) + location.pathname;
    var signIn = isTool ? link.href : url.origin + '/account/sign-in?next=' + encodeURIComponent(here);

    function show(returned) {
      var member = /(?:^|; )gcx_member=1(?:;|$)/.test(document.cookie);
      // A member needs the tool itself, not the page that invites visitors to join.
      if (member && isTool) {
        var tool = url.origin + url.searchParams.get('next') + location.hash;
        if (tool !== location.href) location.replace(tool);
        else if (returned === true) location.reload();
        return;
      }
      link.href = member ? url.origin + '/account' : signIn;
      link.lastChild.textContent = member ? 'Account' : 'Sign In';
      var inMenu = document.querySelector('.mobile-nav__account');
      if (inMenu) {
        inMenu.href = link.href;
        inMenu.textContent = link.lastChild.textContent;
      }
    }

    show();
    // Someone may have signed in or out in another tab, or come back with the Back button.
    window.addEventListener('pageshow', function (e) {
      if (e.persisted) show(true);
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') show(true);
    });
  }

  /* ---------------------------------------------------------------------------
     Tool Advisor
     advisor.html holds every route as plain text. This turns them into questions
     and shows one route at a time. The address after # holds the route and the
     answer, so Back works and a result can be shared.
     ------------------------------------------------------------------------- */
  function advisorState(hash, routes) {
    var parts = hash.slice(1).split('/');
    var known = Object.prototype.hasOwnProperty.call(routes, parts[0]);
    var answers = known ? routes[parts[0]] : [];
    var fits = answers.indexOf(parts[1]) > -1 || (answers.length > 0 && parts[1] === 'not-sure');
    return { route: known ? parts[0] : null, answer: fits ? parts[1] : null };
  }

  function advisorSearch(tools, query) {
    // Titles use typographic dashes and apostrophes, keyboards do not.
    function plain(text) { return text.toLowerCase().replace(/[-\u2010-\u2015]/g, ' ').replace(/[\u2018\u2019]/g, "'"); }
    var words = plain(query).split(/\s+/).filter(Boolean);
    function has(text) {
      return words.every(function (word) { return plain(text).indexOf(word) > -1; });
    }
    if (!words.length) return [];
    var named = tools.filter(function (tool) { return has(tool.name); });
    return named.concat(tools.filter(function (tool) {
      return named.indexOf(tool) < 0 && has([tool.name, tool.label, tool.text, tool.category].join(' '));
    }));
  }

  // The toolbox pages are the only list of tools. They are read when the box is first used.
  function initAdvisorSearch(root) {
    var box = root.querySelector('[data-advisor-search]');
    var input = box.querySelector('input');
    var status = box.querySelector('[role="status"]');
    var list = box.querySelector('ol');
    var tools = [];
    var missing = false;
    var loading;

    function load() {
      loading = loading || Promise.all(Array.prototype.map.call(document.querySelectorAll('#menu-tools a[href^="tools-"]'), function (link) {
        return fetch(link.href).then(function (reply) {
          if (!reply.ok) throw new Error(link.href);
          return reply.text();
        }).then(function (html) {
          var page = new DOMParser().parseFromString(html, 'text/html');
          return Array.prototype.map.call(page.querySelectorAll('.tool-group .article'), function (article) {
            var name = article.querySelector('h3 a');
            return {
              name: name.textContent,
              label: article.querySelector('.article__meta').textContent,
              text: article.querySelector('p').textContent,
              category: article.closest('.tool-group').querySelector('h2').textContent,
              href: name.href
            };
          });
        }).catch(function () { missing = true; return []; });
      })).then(function (pages) { tools = [].concat.apply([], pages); });
      return loading;
    }

    function add(to, text, href) {
      var link = document.createElement('a');
      link.className = 'link';
      link.href = href;
      link.textContent = text;
      to.append(link);
    }

    function show() {
      var hits = advisorSearch(tools, input.value);
      list.textContent = '';
      status.textContent = '';
      if (!input.value.trim()) return;
      hits.slice(0, 20).forEach(function (tool) {
        var item = document.createElement('li');
        var text = document.createElement('p');
        add(item, tool.name, tool.href);
        text.textContent = tool.text;
        item.append(text);
        list.append(item);
      });
      if (hits.length) {
        status.append(hits.length === 1 ? '1 tool matches.' : hits.length + ' tools match.', hits.length > 20 ? ' Showing the first 20.' : '');
      } else {
        status.append('No tool matches. See ');
        add(status, 'all tools', 'tools.html');
        status.append(', or ');
        add(status, 'describe the question', 'contact.html#from=tool-advisor');
        status.append('.');
      }
      if (missing) {
        status.append(' Search is not complete because some pages did not load. See ');
        add(status, 'all tools', 'tools.html');
        status.append('.');
      }
    }

    input.addEventListener('focus', load);
    input.addEventListener('input', function () { load().then(show); });
    box.hidden = false;
    if (input.value) load().then(show); // the browser can restore the words after Back
  }

  function initAdvisor() {
    var root = document.querySelector('[data-advisor]');
    if (!root) return;

    var routes = {};
    var goals = Array.prototype.map.call(root.querySelectorAll('[data-goal]'), function (section) {
      section.querySelector('h2').hidden = true;
      return {
        section: section,
        name: section.querySelector('h2').textContent,
        routes: Array.prototype.map.call(section.querySelectorAll('[data-route]'), function (route) {
          routes[route.id] = Array.prototype.map.call(route.querySelectorAll('[data-answer]'), function (item) {
            return item.dataset.answer;
          });
          route.querySelectorAll('[data-ask], [data-answers]').forEach(function (el) { el.hidden = true; });
          return route;
        })
      };
    });

    var form = document.createElement('form');
    form.className = 'form';
    form.innerHTML = '<fieldset></fieldset><fieldset hidden></fieldset><fieldset hidden></fieldset>';
    var sets = form.querySelectorAll('fieldset');
    var status = document.createElement('p');
    status.className = 'advisor__status';
    status.setAttribute('role', 'status');
    var actions = document.createElement('div');
    actions.className = 'advisor__actions';
    actions.innerHTML =
      '<div class="btn-row"><a class="btn btn--primary" href="contact.html#from=tool-advisor">Start an Inquiry</a>' +
      '<button class="btn btn--secondary" type="button" data-copy>Copy a Link</button>' +
      '<button class="btn btn--secondary" type="button" data-restart>Start Over</button></div>' +
      '<p class="field__hint" role="status" data-copied></p>';
    var copied = actions.querySelector('[data-copied]');
    root.querySelector('[data-advisor-search]').after(form, status);
    initAdvisorSearch(root);
    root.append(actions);

    // Rebuilding a set would drop the keyboard focus, so each one is rebuilt only when its question changes.
    function ask(set, key, question, choices, chosen) {
      set.hidden = key === null;
      if (set.dataset.key !== String(key)) {
        set.dataset.key = String(key);
        set.innerHTML = '<legend></legend><div class="checks"></div>';
        set.firstChild.textContent = question;
        choices.forEach(function (choice) {
          var label = document.createElement('label');
          label.className = 'check';
          label.innerHTML = '<input type="radio">';
          label.firstChild.name = 'advisor-' + Array.prototype.indexOf.call(sets, set);
          label.firstChild.value = choice[0];
          label.append(choice[1]);
          set.lastChild.append(label);
        });
      }
      set.querySelectorAll('input').forEach(function (input) { input.checked = input.value === chosen; });
    }

    function draw() {
      var state = advisorState(location.hash, routes);
      var goal = goals.findIndex(function (g) {
        return g.routes.some(function (route) { return route.id === state.route; });
      });
      if (goal < 0 && history.state && goals[history.state.goal]) goal = history.state.goal;
      var route = state.route && document.getElementById(state.route);
      var asks = route && routes[route.id].length > 0;
      var done = Boolean(route && (!asks || state.answer));

      ask(sets[0], 'goals', 'What do you need to do?', goals.map(function (g, i) { return [String(i), g.name]; }), String(goal));
      ask(sets[1], goal < 0 ? null : goal, 'Which is closest?', goal < 0 ? [] : goals[goal].routes.map(function (r) {
        return [r.id, r.querySelector('h3').textContent];
      }), state.route);
      ask(sets[2], asks ? route.id : null, asks ? route.querySelector('[data-ask]').textContent : '', asks ? Array.prototype.map.call(route.querySelectorAll('[data-answer]'), function (item) {
        return [item.dataset.answer, item.textContent];
      }).concat([['not-sure', 'Not sure']]) : [], state.answer);

      goals.forEach(function (g, i) {
        g.section.hidden = !done || i !== goal;
        g.routes.forEach(function (r) { r.hidden = r !== route; });
      });
      var shown = 0;
      if (done) {
        route.querySelectorAll('.advisor__steps li').forEach(function (step) {
          var answers = step.dataset.for ? step.dataset.for.split(' ') : [];
          step.hidden = answers.length > 0 && state.answer !== 'not-sure' && answers.indexOf(state.answer) < 0;
          var tag = step.querySelector('[data-if]');
          if (tag) tag.hidden = state.answer !== 'not-sure';
          if (!step.hidden) shown += 1;
        });
      }
      actions.hidden = !done;
      copied.textContent = '';
      status.textContent = done ? shown + (shown === 1 ? ' tool' : ' tools') + ' for: ' + route.querySelector('h3').textContent : '';
      root.classList.add('is-ready');
    }

    function go(hash, goal) {
      history.pushState({ goal: goal }, '', location.pathname + location.search + hash);
      draw();
    }

    form.addEventListener('submit', function (e) { e.preventDefault(); });
    form.addEventListener('change', function (e) {
      var value = e.target.value;
      if (sets[0].contains(e.target)) go('', Number(value));
      else if (sets[1].contains(e.target)) go('#' + value);
      else go('#' + advisorState(location.hash, routes).route + '/' + value);
      // On a phone the next question or the tools can be below the screen.
      var next = status.textContent ? status : sets[2].hidden ? sets[1] : sets[2];
      next.scrollIntoView({ block: 'nearest', behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    });
    actions.querySelector('[data-restart]').addEventListener('click', function () {
      go('');
      sets[0].querySelector('input').focus();
    });
    actions.querySelector('[data-copy]').addEventListener('click', function () {
      var link = location.href;
      function failed() { copied.textContent = 'Copy this address: ' + link; }
      if (!navigator.clipboard) return failed();
      navigator.clipboard.writeText(link).then(function () { copied.textContent = 'Link copied.'; }, failed);
    });
    window.addEventListener('popstate', draw);
    draw();
  }

  /* ---------------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------------- */
  function boot() {
    initTheme();
    initHeader();
    initMegaMenu();
    initMobileNav();
    initReveal();
    initProcess();
    initForm();
    initAccount();
    initAdvisor();
    // The same search box on the Tools page (the advisor starts its own).
    if (!document.querySelector('[data-advisor]') && document.querySelector('[data-advisor-search]')) initAdvisorSearch(document);

    var yearEl = document.querySelectorAll('[data-year]');
    yearEl.forEach(function (el) {
      el.textContent = String(new Date().getFullYear());
    });
  }

  // Cloudflare Web Analytics for the tool pages, which use this same file. Cloudflare adds it to the website's own pages.
  if (location.hostname === 'data.greenchemx.com') {
    var counter = document.createElement('script');
    counter.type = 'module';
    counter.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    counter.setAttribute('data-cf-beacon', '{"token": "ecac540808054a0b8aeb24b4be35c067", "send": {"to": "/cdn-cgi/rum"}}');
    document.body.appendChild(counter);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
