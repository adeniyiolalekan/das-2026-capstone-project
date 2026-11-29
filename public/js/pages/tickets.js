import { acceptWaitlistOffer, cancelBooking, listMyBookings, listMyWaitlist } from '../api.js';
import { getUser, renderNav } from '../session.js';
import { renderQrDataUrl } from '../qr.js';
import { el, formatPrice } from '../ui.js';

renderNav(document.getElementById('siteHeader'));
const container = document.getElementById('ticketsContainer');
if (!getUser()) window.location.href = './login.html';

async function loadTickets() {
  container.replaceChildren(el('p', { className: 'meta', textContent: 'Loading tickets...' }));
  try {
    const [bookings, waitlist] = await Promise.all([listMyBookings(), listMyWaitlist()]);
    const sections = [];

    if (waitlist.length > 0) {
      sections.push(el('h2', { textContent: 'Waitlist & Offers' }));
      sections.push(
        el(
          'div',
          { className: 'tier-list', style: 'margin-bottom:1.5rem;' },
          waitlist.map((w) => {
            const countdown = el('span', { className: 'countdown', style: 'display:inline-block; margin-bottom:0;' });
            if (w.status === 'offered' && w.expiresAt) {
              const tick = () => {
                const rem = new Date(w.expiresAt).getTime() - Date.now();
                countdown.textContent =
                  rem > 0
                    ? `Offer expires in ${Math.floor(rem / 60000)}:${String(Math.floor((rem % 60000) / 1000)).padStart(2, '0')}`
                    : 'Offer expired';
              };
              tick();
              setInterval(tick, 1000);
            }
            return el('div', { className: 'tier-row' }, [
              el('div', {}, [
                el('strong', { textContent: `${w.eventTitle} — ${w.tierName}` }),
                el('p', { className: 'meta', textContent: `Status: ${w.status.toUpperCase()} • ${formatPrice(w.priceCents)}` }),
                w.status === 'offered' ? countdown : null,
              ]),
              w.status === 'offered'
                ? el('button', {
                    type: 'button',
                    className: 'btn',
                    textContent: 'Accept offer',
                    onClick: async () => {
                      try {
                        const booking = await acceptWaitlistOffer(w.id);
                        window.location.href = `./event.html?id=${encodeURIComponent(booking.eventId)}`;
                      } catch (err) {
                        alert(err.message);
                        await loadTickets();
                      }
                    },
                  })
                : null,
            ]);
          }),
        ),
      );
    }

    sections.push(el('h2', { textContent: 'My Bookings' }));
    if (bookings.length === 0) {
      sections.push(el('p', { textContent: 'You have no bookings yet.' }));
    } else {
      sections.push(
        el(
          'div',
          { className: 'tier-list' },
          bookings.map((b) => {
            const confirmBox = el('div', { style: 'margin-top:0.5rem;' });
            const canCancel = b.status === 'pending' || (b.status === 'paid' && !b.refundPreview?.started);
            return el('div', { className: 'tier-row' }, [
              el('div', {}, [
                el('strong', { textContent: `${b.eventTitle} — ${b.tierName} (x${b.quantity})` }),
                el('p', { className: 'meta', textContent: `Ref: ${b.reference} • Status: ${b.status.toUpperCase()}` }),
                el('p', { className: 'price', textContent: formatPrice(b.amountCents) }),
                b.refundCents != null ? el('p', { className: 'meta', textContent: `Refunded: ${formatPrice(b.refundCents)}` }) : null,
                b.qrToken ? el('div', { style: 'margin-top:0.5rem;' }, [
                  el('img', { src: renderQrDataUrl(b.qrToken), alt: `QR code for ${b.reference}`, width: 120, height: 120 }),
                  el('p', { className: 'meta', style: 'word-break:break-all; font-size:0.75rem;', textContent: `Ticket Code: ${b.qrToken}` })
                ]) : null,
                confirmBox,
              ]),
              canCancel
                ? el('button', {
                    type: 'button',
                    className: 'btn',
                    textContent: 'Cancel booking',
                    onClick: () => {
                      const refundAmount = b.status === 'paid' ? b.refundPreview?.refundCents ?? 0 : 0;
                      confirmBox.replaceChildren(
                        el('p', {
                          className: 'alert-error',
                          textContent:
                            b.status === 'paid'
                              ? `Confirm cancel? Refund amount: ${formatPrice(refundAmount)} (${b.refundPreview?.percent ?? 0}%).`
                              : 'Confirm cancelling this unpaid booking?',
                        }),
                        el('button', {
                          type: 'button',
                          className: 'btn',
                          textContent: 'Confirm cancel',
                          onClick: async () => {
                            await cancelBooking(b.reference);
                            await loadTickets();
                          },
                        }),
                      );
                    },
                  })
                : null,
            ]);
          }),
        ),
      );
    }
    container.replaceChildren(...sections);
  } catch (err) {
    container.replaceChildren(el('p', { className: 'alert-error', textContent: err.message }));
  }
}

await loadTickets();
