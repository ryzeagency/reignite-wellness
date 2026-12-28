/**
 * Reignite Wellness — storefront behaviour for the rw- sections (final design).
 * Cart drawer (rw-cart-drawer section via the Section Rendering API), quick-add forms,
 * product form, cycle tabs, review carousel and filters, video dialog,
 * subscription builder, points calculator and the Metabolism Check-In plan.
 */
(() => {
  const $ = (q, r = document) => r.querySelector(q);
  const $$ = (q, r = document) => [...r.querySelectorAll(q)];
  const cfg = window.theme || { currency: 'USD', root: '/' };
  const root = (cfg.root || '/').replace(/\/$/, '');
  const SECTION = 'rw-cart-drawer';
  const money = (cents) =>
    new Intl.NumberFormat(document.documentElement.lang || 'en', { style: 'currency', currency: cfg.currency }).format(cents / 100);
  let timer;
  const toast = (msg) => {
    const t = $('#toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(timer);
    timer = setTimeout(() => t.classList.remove('on'), 3500);
  };

  /* ---- cart ---- */
  const drawer = () => $('#cart');
  const post = async (path, data) => {
    const res = await fetch(`${root}/cart/${path}.js`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ ...data, sections: SECTION }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.description || json.message || 'Something went wrong. Please try again.');
    return json;
  };
  const paint = (json) => {
    const html = json.sections && json.sections[SECTION];
    const d = drawer();
    if (!html || !d) return;
    const fresh = $('[data-cart]', new DOMParser().parseFromString(html, 'text/html'));
    const now = $('[data-cart]', d);
    if (fresh && now) now.replaceWith(fresh);
    const n = fresh ? (/\((\d+)\)/.exec($('.ct-h span', fresh).textContent) || [0, 0])[1] : 0;
    $$('[data-count]').forEach((c) => {
      c.textContent = n;
      c.dataset.n = n;
    });
  };
  const add = async (items, btn) => {
    if (btn) btn.disabled = true;
    try {
      paint(await post('add', { items }));
      const d = drawer();
      if (d && !d.open) d.showModal();
    } catch (e) {
      toast(e.message);
    }
    if (btn) btn.disabled = false;
  };

  document.addEventListener('submit', (e) => {
    const f = e.target;
    if (f.matches('[data-add]')) {
      e.preventDefault();
      const d = new FormData(f);
      const item = { id: Number(d.get('id')), quantity: Number(d.get('quantity')) || 1 };
      if (d.get('selling_plan')) item.selling_plan = Number(d.get('selling_plan'));
      add([item], $('button[type=submit],.btn', f));
    } else if (f.matches('[data-discount]')) {
      e.preventDefault();
      const code = new FormData(f).get('discount').trim();
      if (!code) return;
      const page = !f.closest('dialog');
      post('update', { discount: code })
        .then((j) => {
          const ok = (j.discount_codes || []).some((c) => c.code.toLowerCase() === code.toLowerCase() && c.applicable);
          paint(j);
          toast(ok ? 'Discount applied.' : 'That code doesn’t work for this cart.');
          if (page) location.reload();
        })
        .catch((err) => toast(err.message));
    }
  });

  document.addEventListener('click', (e) => {
    const t = e.target;
    if (!(t instanceof Element)) return;
    const hit = (q) => t.closest(q);
    let el;
    if ((el = hit('[data-cart-open]')) && drawer() && !document.body.classList.contains('template-cart')) {
      e.preventDefault();
      drawer().showModal();
    } else if ((el = hit('[data-open]'))) {
      const target = document.getElementById(el.dataset.open);
      if (target) target.showModal();
    } else if (hit('[data-close]')) t.closest('dialog').close();
    else if (t.tagName === 'DIALOG') t.close();
    else if ((el = hit('[data-q],[data-rm]'))) {
      const li = el.closest('[data-key]');
      const qty = 'rm' in el.dataset ? 0 : Number($('input', li).value) + Number(el.dataset.q);
      const page = !el.closest('dialog');
      $$('button', li).forEach((b) => {
        b.disabled = true;
      });
      post('change', { id: li.dataset.key, quantity: qty })
        .then((j) => {
          paint(j);
          if (page) location.reload();
        })
        .catch((err) => {
          toast(err.message);
          $$('button', li).forEach((b) => {
            b.disabled = false;
          });
        });
    } else if ((el = hit('[data-step]'))) {
      const i = $('input', el.parentNode);
      i.value = Math.max(1, Number(i.value) + Number(el.dataset.step));
    } else if ((el = hit('[data-video]'))) {
      const v = $('#video');
      if (!v || !el.dataset.video) return;
      const f = document.createElement('iframe');
      f.src = el.dataset.video;
      f.allow = 'autoplay; fullscreen';
      f.title = 'Video';
      $('div', v).replaceChildren(f);
      v.showModal();
    } else if ((el = hit('[data-car]'))) {
      const c = $('.car', el.closest('.rev'));
      c.scrollBy({ left: Number(el.dataset.car) * (c.firstElementChild.offsetWidth + 27), behavior: 'smooth' });
    } else if ((el = hit('[data-f]'))) {
      const w = el.closest('[data-filter]');
      $$('[data-f]', w).forEach((b) => b.setAttribute('aria-pressed', b === el));
      $$('[data-c]', w).forEach((c) => {
        c.hidden = false;
        c.style.display = '';
        if (el.dataset.f && c.dataset.c !== el.dataset.f) c.style.display = 'none';
      });
    } else if ((el = hit('.rwx [role=tab]'))) pick(el);
    $$('details.shop[open]').forEach((d) => {
      if (!d.contains(t) || t.closest('.mm a')) d.open = false;
    });
  });

  document.addEventListener(
    'close',
    (e) => {
      if (e.target.id === 'video') $('div', e.target).replaceChildren();
    },
    true
  );

  /* ---- cycle tabs ---- */
  const pick = (tab) =>
    $$('[role=tab]', tab.parentNode).forEach((b) => {
      const on = b === tab;
      b.setAttribute('aria-selected', on);
      b.tabIndex = on ? 0 : -1;
      const panel = document.getElementById(b.getAttribute('aria-controls'));
      if (panel) panel.hidden = !on;
    });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') $$('details.shop[open]').forEach((d) => { d.open = false; });
    const t = e.target;
    if (t.closest && t.closest('.rwx') && t.getAttribute('role') === 'tab' && /Arrow(Left|Right)/.test(e.key)) {
      const all = $$('[role=tab]', t.parentNode);
      const n = all[(all.indexOf(t) + (e.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length];
      n.focus();
      pick(n);
    }
  });

  const boot = (scope) => {
    /* ---- product form ---- */
    $$('[data-product]', scope).forEach((f) => {
      const vs = JSON.parse($('[data-variants]', f).textContent);
      const sync = () => {
        const opts = $$('[data-opt]:checked', f).map((i) => i.value);
        const v = opts.length
          ? vs.find((x) => opts.every((o, i) => x.o[i] === o))
          : vs.find((x) => String(x.id) === f.elements.id.value);
        const btn = $('[data-atc]', f);
        if (!v) {
          btn.disabled = true;
          btn.textContent = 'Unavailable';
          return;
        }
        f.elements.id.value = v.id;
        let price = v.p;
        const sel = $('[data-plan-sel]', f);
        if (sel) {
          const sub = $('[name=po]:checked', f).value === 'sub';
          const prices = Object.values(v.s);
          $('[data-freq]', f).hidden = !sub;
          f.elements.selling_plan.value = sub ? sel.value : '';
          if (sub && v.s[sel.value] != null) price = v.s[sel.value];
          const lo = Math.min(...prices);
          const once = $('[data-once]', f);
          if (once) once.textContent = money(v.p);
          if (prices.length) $('[data-sub]', f).textContent = sub ? money(price) : (Math.max(...prices) > lo ? 'from ' : '') + money(lo);
        }
        $('[data-price]', f).textContent = money(price);
        btn.disabled = !v.a;
        btn.textContent = v.a ? `Add to cart · ${money(price)}` : 'Sold out';
      };
      f.addEventListener('change', sync);
      sync();
    });

    /* ---- subscription builder ---- */
    $$('[data-sb]', scope).forEach((s) => {
      const tabs = $$('.sbp button', s);
      const data = $$('.sbp script', s).map((x) => JSON.parse(x.textContent));
      if (!data.length) return;
      let i = 0;
      const plan = (r, n) => {
        const d = data[i];
        const m = Number(r.dataset.m);
        const real = d.plans[n];
        const mo = real ? real.price : Math.round((d.price * (100 - Number(r.dataset.pct))) / 100);
        return {
          m,
          mo,
          id: real && real.id,
          total: real ? mo * m : Math.round((d.price * m * (100 - Number(r.dataset.pct))) / 100),
          was: d.price * m,
        };
      };
      const draw = () => {
        const radios = $$('[name=sb]', s);
        radios.forEach((r, n) => {
          $('[data-p]', r.parentNode).textContent = money(plan(r, n).mo);
        });
        const n = radios.findIndex((r) => r.checked);
        const p = plan(radios[n], n);
        $('[data-l]', s).textContent = `${p.m}-month supply`;
        $('[data-sv]', s).textContent = `You save ${money(p.was - p.total)} every ${p.m > 1 ? p.m + ' months' : 'month'}`;
        $('[data-w]', s).textContent = money(p.was);
        $('[data-t]', s).textContent = money(p.total);
        $('[data-go]', s).textContent = `Subscribe · ${money(p.total)}`;
        return p;
      };
      tabs.forEach((b, n) =>
        b.addEventListener('click', () => {
          i = n;
          tabs.forEach((x) => x.setAttribute('aria-pressed', x === b));
          const from = $('img', b);
          const to = $('.pic img', s);
          if (from && to) {
            to.removeAttribute('srcset');
            to.src = from.currentSrc || from.src;
            to.alt = from.alt;
          }
          draw();
        })
      );
      s.addEventListener('change', draw);
      $('[data-go]', s).addEventListener('click', (e) => {
        const p = draw();
        const d = data[i];
        if (d.id && p.id) add([{ id: d.id, quantity: p.m, selling_plan: p.id }], e.currentTarget);
        else if (d.url) location.href = d.url;
      });
      draw();
    });

    /* ---- points calculator: 200 points = $5, up to $50 ---- */
    $$('[data-pts]', scope).forEach((s) => {
      const spend = $('[type=range]', s);
      const draw = () => {
        const sp = Number(spend.value) * Number(s.dataset.pts);
        const t = $$('[type=checkbox]:checked', s).reduce((a, c) => a + Number(c.value), sp);
        const steps = Math.min(10, Math.floor(t / 200));
        $('[data-d]', s).textContent = spend.value;
        $('[data-s]', s).textContent = '+' + sp;
        $('[data-t]', s).textContent = t.toLocaleString('en-US');
        $('[data-o]', s).textContent = `$${steps * 5} off`;
        $('[data-b]', s).style.width = steps === 10 ? '100%' : `${(t % 200) / 2}%`;
        $('[data-n]', s).textContent =
          steps === 10 ? 'That’s the most you can use at once' : `${200 - (t % 200)} more points gets you $${(steps + 1) * 5} off`;
        $('[data-fs]', s).textContent = t >= 400 ? 'Ready' : 'At 400';
        $('[data-fk]', s).textContent = t >= 2500 ? 'Ready' : 'At 2,500';
      };
      s.addEventListener('input', draw);
      draw();
    });

    /* ---- check-in: answers stay in this browser tab only ---- */
    $$('[data-checkin]', scope).forEach((f) =>
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        try {
          sessionStorage.setItem('checkin', JSON.stringify({ weight: Number(new FormData(f).get('weight')) }));
        } catch (err) {
          /* private mode */
        }
        if (f.dataset.checkin) location.href = f.dataset.checkin;
        document.dispatchEvent(new Event('checkin'));
      })
    );
    $$('[data-plan]', scope).forEach((s) => {
      const draw = () => {
        let a = null;
        try {
          a = JSON.parse(sessionStorage.getItem('checkin'));
        } catch (err) {
          /* private mode */
        }
        if (!a || !a.weight) return;
        const g = Math.min(Number(s.dataset.max), Math.max(Number(s.dataset.min), Math.round((a.weight * Number(s.dataset.mult)) / 5) * 5));
        const b = Math.max(30, Math.floor((g * 0.3) / 5) * 5);
        const l = Math.ceil((g - b) / 2 / 5) * 5;
        $('[data-g]', s).textContent = g;
        [b, l, g - b - l].forEach((x, i) => {
          $$('[data-m]', s)[i].textContent = `${x} g`;
        });
      };
      document.addEventListener('checkin', draw);
      draw();
    });
  };

  boot(document);
  document.addEventListener('shopify:section:load', (e) => boot(e.target));
  document.addEventListener('shopify:block:select', (e) => {
    if (e.target.matches && e.target.matches('[role=tab]')) pick(e.target);
  });
})();
