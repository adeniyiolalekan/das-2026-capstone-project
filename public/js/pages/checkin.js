import { checkInTicket, listEvents } from '../api.js';
import { getUser, renderNav } from '../session.js';
import { el } from '../ui.js';

renderNav(document.getElementById('siteHeader'));
const user = getUser();
if (!user || user.role !== 'staff') {
  window.location.href = './login.html';
}

const eventSelect = document.getElementById('eventFilter');
const resultEl = document.getElementById('checkinResult');
const tokenInput = document.getElementById('ticketToken');

const events = await listEvents();
for (const ev of events) {
  eventSelect.append(el('option', { value: ev.id, textContent: `${ev.title} (${ev.city})` }));
}

document.getElementById('checkinForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  resultEl.replaceChildren(el('p', { className: 'meta', textContent: 'Verifying ticket...' }));
  try {
    const admitted = await checkInTicket({ token: tokenInput.value, eventId: eventSelect.value });
    resultEl.replaceChildren(
      el('div', { className: 'alert-success' }, [
        el('strong', { textContent: `ADMITTED — ${admitted.eventTitle}` }),
        el('p', { textContent: `${admitted.tierName} (x${admitted.quantity}) • Ref: ${admitted.reference}` }),
        el('p', { textContent: `Checked in at: ${new Date(admitted.checkedInAt).toLocaleString()}` }),
      ]),
    );
    tokenInput.value = '';
  } catch (err) {
    resultEl.replaceChildren(el('p', { className: 'alert-error', textContent: `REJECTED: ${err.message}` }));
  }
});
