import { addTier, createEvent, listOrganizerEvents, publishEvent, unpublishEvent } from '../api.js';
import { getUser, renderNav } from '../session.js';
import { el, formatDate, formatPrice } from '../ui.js';

renderNav(document.getElementById('siteHeader'));
const user = getUser();
if (!user || (user.role !== 'organizer' && user.role !== 'staff')) {
  window.location.href = './login.html';
}

const feedback = document.getElementById('orgFeedback');
const eventsEl = document.getElementById('orgEvents');

document.getElementById('createEventForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  feedback.replaceChildren();
  try {
    await createEvent({
      title: document.getElementById('evTitle').value,
      city: document.getElementById('evCity').value,
      venue: document.getElementById('evVenue').value,
      startsAt: new Date(document.getElementById('evDate').value).toISOString(),
    });
    e.target.reset();
    await loadEvents();
  } catch (err) {
    feedback.replaceChildren(el('p', { className: 'alert-error', textContent: err.message }));
  }
});

async function loadEvents() {
  try {
    const events = await listOrganizerEvents();
    if (events.length === 0) {
      eventsEl.replaceChildren(el('p', { textContent: 'No events yet. Create your first event above!' }));
      return;
    }
    eventsEl.replaceChildren(
      ...events.map((ev) => {
        const nameInput = el('input', { placeholder: 'Tier name (e.g. General)', required: true });
        const priceInput = el('input', { type: 'number', min: 0, placeholder: 'Price (₦)', required: true });
        const capInput = el('input', { type: 'number', min: 1, placeholder: 'Capacity', required: true });

        const tierForm = el(
          'form',
          {
            style: 'display:flex; gap:0.5rem; flex-wrap:wrap; margin-top:0.75rem;',
            onSubmit: async (e) => {
              e.preventDefault();
              feedback.replaceChildren();
              try {
                await addTier(ev.id, {
                  name: nameInput.value,
                  priceCents: Math.round(Number(priceInput.value) * 100),
                  capacity: Number(capInput.value),
                });
                await loadEvents();
              } catch (err) {
                feedback.replaceChildren(el('p', { className: 'alert-error', textContent: err.message }));
              }
            },
          },
          [nameInput, priceInput, capInput, el('button', { type: 'submit', className: 'btn', textContent: 'Add tier' })],
        );

        return el('article', { className: 'card', style: 'margin-bottom:1rem;' }, [
          el('div', { style: 'display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem;' }, [
            el('div', {}, [
              el('h2', { textContent: `${ev.title} (${ev.status.toUpperCase()})` }),
              el('p', { className: 'meta', textContent: `${ev.venue}, ${ev.city} • ${formatDate(ev.startsAt)}` }),
            ]),
            el('button', {
              type: 'button',
              className: 'btn',
              textContent: ev.status === 'published' ? 'Unpublish' : 'Publish',
              onClick: async () => {
                feedback.replaceChildren();
                try {
                  if (ev.status === 'published') await unpublishEvent(ev.id);
                  else await publishEvent(ev.id);
                  await loadEvents();
                } catch (err) {
                  feedback.replaceChildren(el('p', { className: 'alert-error', textContent: err.message }));
                }
              },
            }),
          ]),
          el('ul', {}, ev.tiers.map((t) => el('li', { textContent: `${t.name}: ${formatPrice(t.priceCents)} (${t.seatsLeft}/${t.capacity} left)` }))),
          tierForm,
        ]);
      }),
    );
  } catch (err) {
    eventsEl.replaceChildren(el('p', { className: 'alert-error', textContent: err.message }));
  }
}

await loadEvents();
