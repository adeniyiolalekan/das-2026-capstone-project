import { getEvent, createBooking, pay, joinWaitlist } from '../api.js';
import { getUser, renderNav } from '../session.js';
import { el, formatPrice, formatDate } from '../ui.js';

renderNav(document.querySelector('.site-header'));

const container = document.getElementById('eventDetails');
const params = new URLSearchParams(window.location.search);
const eventId = params.get('id');
let countdownTimer = null;

function startCountdown(expiresAt, targetEl) {
  if (countdownTimer) clearInterval(countdownTimer);
  function tick() {
    const remainingMs = new Date(expiresAt).getTime() - Date.now();
    if (remainingMs <= 0) {
      targetEl.textContent = 'Seat hold expired.';
      clearInterval(countdownTimer);
      return;
    }
    const mins = Math.floor(remainingMs / 60000);
    const secs = Math.floor((remainingMs % 60000) / 1000);
    targetEl.textContent = `Seats held for ${mins}:${String(secs).padStart(2, '0')}`;
  }
  tick();
  countdownTimer = setInterval(tick, 1000);
}

function renderCheckout(booking, tierName) {
  const existing = document.getElementById('checkoutSection');
  if (existing) existing.remove();

  const expiresAt = booking.expiresAt || new Date(Date.now() + 10 * 60 * 1000).toISOString();
  const countdownEl = el('p', { className: 'countdown' });
  const feedbackEl = el('div');
  const cardInput = el('input', {
    id: 'cardNumber',
    name: 'cardNumber',
    type: 'text',
    placeholder: '4242 4242 4242 4242 (end in 0002 to decline)',
    required: true,
  });
  const payBtn = el('button', { type: 'submit', className: 'btn', textContent: `Pay ${formatPrice(booking.amountCents)}` });

  const form = el(
    'form',
    {
      onSubmit: async (e) => {
        e.preventDefault();
        feedbackEl.replaceChildren();
        payBtn.disabled = true;
        try {
          const confirmed = await pay(booking.reference, { cardNumber: cardInput.value });
          clearInterval(countdownTimer);
          countdownEl.remove();
          form.remove();
          feedbackEl.append(
            el('p', {
              className: 'alert-success',
              textContent: `Payment confirmed! Ref: ${confirmed.reference} (${confirmed.quantity}x ${tierName})`,
            }),
          );
          await loadEvent(false);
        } catch (err) {
          payBtn.disabled = false;
          feedbackEl.append(el('p', { className: 'alert-error', textContent: err.message }));
        }
      },
    },
    [
      el('div', { className: 'field' }, [el('label', { htmlFor: 'cardNumber', textContent: 'Mock card number' }), cardInput]),
      el('div', { style: 'margin-top:0.75rem;' }, [payBtn]),
    ],
  );

  container.append(
    el('section', { id: 'checkoutSection', className: 'checkout-box' }, [
      el('h2', { textContent: 'Checkout' }),
      el('p', { textContent: `${booking.quantity} × ${tierName} — Total: ${formatPrice(booking.amountCents)}` }),
      countdownEl,
      feedbackEl,
      form,
    ]),
  );
  startCountdown(expiresAt, countdownEl);
}

async function loadEvent(clearCheckout = true) {
  if (!eventId) {
    container.replaceChildren(el('p', { className: 'alert-error', textContent: 'Missing event ID.' }));
    return;
  }
  container.replaceChildren(el('p', { className: 'meta', textContent: 'Loading event...' }));
  try {
    const event = await getEvent(eventId);
    const preservedCheckout = !clearCheckout ? document.getElementById('checkoutSection') : null;
    const statusArea = el('div');

    const tierNodes = event.tiers.map((tier) => {
      const isSoldOut = tier.seatsLeft <= 0;
      const maxQty = Math.min(10, tier.seatsLeft);
      const inputId = `qty-${tier.id}`;
      const qtyInput = el('input', { id: inputId, type: 'number', min: 1, max: maxQty || 1, value: 1, disabled: isSoldOut });

      const actionBtn = isSoldOut
        ? el('button', {
            type: 'button',
            className: 'btn',
            textContent: 'Join waitlist',
            onClick: async () => {
              if (!getUser()) {
                window.location.href = './login.html';
                return;
              }
              statusArea.replaceChildren();
              try {
                await joinWaitlist(tier.id);
                statusArea.append(
                  el('p', { className: 'alert-success', textContent: `Joined waitlist for ${tier.name}! Check My Tickets for offers.` }),
                );
              } catch (err) {
                statusArea.append(el('p', { className: 'alert-error', textContent: err.message }));
              }
            },
          })
        : el('button', {
            type: 'button',
            className: 'btn',
            textContent: 'Book tickets',
            onClick: async () => {
              if (!getUser()) {
                window.location.href = './login.html';
                return;
              }
              statusArea.replaceChildren();
              try {
                const booking = await createBooking({ tierId: tier.id, quantity: Number(qtyInput.value) });
                await loadEvent(false);
                renderCheckout(booking, tier.name);
              } catch (err) {
                statusArea.append(el('p', { className: 'alert-error', textContent: err.message }));
              }
            },
          });

      return el('div', { className: 'tier-row' }, [
        el('div', {}, [
          el('strong', { textContent: tier.name }),
          el('p', { className: 'price', textContent: formatPrice(tier.priceCents) }),
          isSoldOut
            ? el('span', { className: 'badge-soldout', textContent: 'Sold out' })
            : el('p', { className: 'meta', textContent: `${tier.seatsLeft} seats left (max ${maxQty})` }),
        ]),
        el('div', { className: 'tier-controls' }, [
          !isSoldOut ? el('div', { className: 'field' }, [el('label', { htmlFor: inputId, textContent: 'Quantity' }), qtyInput]) : null,
          actionBtn,
        ]),
      ]);
    });

    container.replaceChildren(
      el('h1', { textContent: event.title }),
      el('p', { className: 'meta', textContent: `${event.venue}, ${event.city} • ${formatDate(event.startsAt)}` }),
      statusArea,
      el('h2', { textContent: 'Ticket tiers' }),
      el('section', { className: 'tier-list', attributes: { 'aria-label': 'Ticket tiers' } }, tierNodes),
    );
    if (preservedCheckout) container.append(preservedCheckout);
  } catch (err) {
    container.replaceChildren(el('p', { className: 'alert-error', textContent: err.message }));
  }
}

await loadEvent();
