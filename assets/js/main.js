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
      '#from=epoxy-amine-calculator': 'Epoxy–amine mix ratio: ',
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
      '#from=materials-unit-converter': 'Test results: '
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
    if (/(?:^|; )gcx_member=1(?:;|$)/.test(document.cookie)) {
      // A member needs the tool itself, not the page that invites visitors to join.
      if (isTool) return location.replace(url.origin + url.searchParams.get('next') + location.hash);
      link.href = url.origin + '/account';
      link.lastChild.textContent = 'Account';
    } else if (!isTool) {
      url.searchParams.set('next', location.origin + location.pathname);
      link.href = url.href;
    }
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

    var yearEl = document.querySelectorAll('[data-year]');
    yearEl.forEach(function (el) {
      el.textContent = String(new Date().getFullYear());
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
