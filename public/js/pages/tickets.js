import { cancelBooking, listMyBookings } from '../api.js';
import { getUser, renderNav } from '../session.js';
import { el, formatPrice } from '../ui.js';

renderNav(document.getElementById('siteHeader'));
const container = document.getElementById('ticketsContainer');

if (!getUser()) {
  window.location.href = './login.html';
}

async function loadTickets() {
  container.replaceChildren(el('p', { className: 'meta', textContent: 'Loading tickets...' }));
  try {
    const bookings = await listMyBookings();
    if (bookings.length === 0) {
      container.replaceChildren(el('p', { textContent: 'You have no bookings yet.' }));
      return;
    }
    const list = el(
      'div',
      { className: 'tier-list' },
      bookings.map((b) =>
        el('div', { className: 'tier-row' }, [
          el('div', {}, [
            el('strong', { textContent: `${b.eventTitle} — ${b.tierName} (x${b.quantity})` }),
            el('p', { className: 'meta', textContent: `Ref: ${b.reference} • Status: ${b.status.toUpperCase()}` }),
            el('p', { className: 'price', textContent: formatPrice(b.amountCents) }),
          ]),
          b.status === 'pending'
            ? el('button', {
                type: 'button',
                className: 'btn',
                textContent: 'Cancel unpaid',
                onClick: async () => {
                  await cancelBooking(b.reference);
                  await loadTickets();
                },
              })
            : null,
        ]),
      ),
    );
    container.replaceChildren(list);
  } catch (err) {
    container.replaceChildren(el('p', { className: 'alert-error', textContent: err.message }));
  }
}

await loadTickets();
