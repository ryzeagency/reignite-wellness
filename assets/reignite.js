/**
 * Reignite Wellness — behaviour for the rw- sections.
 *
 * - rw-quick-add forms: add a variant without leaving the page and hand the result to
 *   Horizon's cart drawer/cart icon through the standard CartLinesUpdateEvent.
 *   Without JS (or if the event module fails to load) the form posts to /cart/add as normal.
 * - rw-tabs: the Build / Fuel / Balance / Burn switcher on the home page.
 * - rw-carousel: prev/next buttons for horizontally scrolling rows.
 * - rw-filter: pill filters for the community review grid.
 * - rw-video: swaps a poster for an embedded player on click.
 */

let CartLinesUpdateEvent = null;
try {
  ({ CartLinesUpdateEvent } = await import('@shopify/events'));
} catch (error) {
  CartLinesUpdateEvent = null;
}

const cartAddUrl = () => window.Theme?.routes?.cart_add_url || '/cart/add.js';
const cartUrl = () => (window.Theme?.routes?.cart_url || '/cart') + '.js';

async function addToCart(form) {
  const button = form.querySelector('[type="submit"]');
  const formData = new FormData(form);
  const variantId = formData.get('id');
  const quantity = Number(formData.get('quantity') || 1);
  const sellingPlan = formData.get('selling_plan');

  const sectionIds = [...document.querySelectorAll('cart-items-component')]
    .map((el) => el instanceof HTMLElement && el.dataset.sectionId)
    .filter(Boolean);

  const item = { id: Number(variantId), quantity };
  if (sellingPlan) item.selling_plan = Number(sellingPlan);

  const deferred = CartLinesUpdateEvent.createPromise();
  form.dispatchEvent(
    new CartLinesUpdateEvent({
      action: 'add',
      context: 'product',
      lines: [{ merchandiseId: String(variantId), quantity }],
      promise: deferred.promise,
    })
  );

  button?.setAttribute('aria-busy', 'true');
  form.classList.add('is-loading');

  try {
    const response = await fetch(cartAddUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ items: [item], sections: sectionIds.join(',') }),
    }).then((r) => r.json());

    const ajaxCart = await fetch(cartUrl()).then((r) => r.json());
    const didError = Boolean(response.status);

    deferred.resolve({
      cart: CartLinesUpdateEvent.createCartFromAjaxResponse(ajaxCart),
      detail: {
        items: ajaxCart.items,
        source: 'rw-quick-add',
        sourceId: form.id || 'rw-quick-add',
        itemCount: quantity,
        productId: form.dataset.productId,
        sections: response.sections,
        didError,
      },
    });

    if (didError) {
      form.classList.add('is-error');
      form.setAttribute('data-error', response.description || response.message || '');
    } else {
      form.classList.add('is-added');
      setTimeout(() => form.classList.remove('is-added'), 2000);
    }
  } catch (error) {
    deferred.reject(error);
    form.submit();
  } finally {
    button?.removeAttribute('aria-busy');
    form.classList.remove('is-loading');
  }
}

document.addEventListener('submit', (event) => {
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || !form.matches('[data-rw-quick-add]')) return;
  if (!CartLinesUpdateEvent) return; // fall back to the native POST
  event.preventDefault();
  addToCart(form);
});

/* PDP purchase options (rw-purchase-options block) ----------------------- */
document.addEventListener('change', (event) => {
  const input = event.target;
  if (!(input instanceof HTMLInputElement) || input.type !== 'radio') return;
  const fieldset = input.closest('[data-rw-purchase]');
  const hidden = fieldset?.querySelector('[data-rw-selling-plan]');
  if (hidden) hidden.disabled = input.value !== 'subscribe';
});

/* Tabs ------------------------------------------------------------------ */
document.addEventListener('click', (event) => {
  const tab = event.target instanceof Element && event.target.closest('[data-rw-tab]');
  if (!tab) return;
  const root = tab.closest('[data-rw-tabs]');
  if (!root) return;
  const target = tab.getAttribute('aria-controls');

  root.querySelectorAll('[data-rw-tab]').forEach((el) => {
    const selected = el === tab;
    el.setAttribute('aria-selected', String(selected));
    el.tabIndex = selected ? 0 : -1;
  });
  root.querySelectorAll('[data-rw-panel]').forEach((panel) => {
    panel.hidden = panel.id !== target;
  });
});

document.addEventListener('keydown', (event) => {
  const tab = event.target instanceof Element && event.target.closest('[data-rw-tab]');
  if (!tab || !['ArrowRight', 'ArrowLeft'].includes(event.key)) return;
  const tabs = [...tab.closest('[role="tablist"]').querySelectorAll('[data-rw-tab]')];
  const index = tabs.indexOf(tab) + (event.key === 'ArrowRight' ? 1 : -1);
  const next = tabs[(index + tabs.length) % tabs.length];
  next.focus();
  next.click();
});

/* Carousel -------------------------------------------------------------- */
document.addEventListener('click', (event) => {
  const button = event.target instanceof Element && event.target.closest('[data-rw-scroll]');
  if (!button) return;
  const track = button.closest('[data-rw-carousel]')?.querySelector('[data-rw-track]');
  if (!track) return;
  const card = track.firstElementChild;
  const step = card ? card.getBoundingClientRect().width + 16 : track.clientWidth * 0.8;
  track.scrollBy({ left: button.dataset.rwScroll === 'prev' ? -step : step, behavior: 'smooth' });
});

/* Filters --------------------------------------------------------------- */
document.addEventListener('click', (event) => {
  const pill = event.target instanceof Element && event.target.closest('[data-rw-filter]');
  if (!pill) return;
  const root = pill.closest('[data-rw-filter-root]');
  if (!root) return;
  const value = pill.dataset.rwFilter;
  root.querySelectorAll('[data-rw-filter]').forEach((el) => el.setAttribute('aria-pressed', String(el === pill)));
  root.querySelectorAll('[data-rw-filter-item]').forEach((item) => {
    item.hidden = value !== 'all' && item.dataset.rwFilterItem !== value;
  });
});

/* Video ----------------------------------------------------------------- */
document.addEventListener('click', (event) => {
  const trigger = event.target instanceof Element && event.target.closest('[data-rw-video]');
  if (!trigger) return;
  const template = trigger.querySelector('template');
  if (!template) return;
  event.preventDefault();
  const frame = trigger.closest('.rw-video');
  frame.classList.add('is-playing');
  frame.replaceChildren(template.content.cloneNode(true));
});
