import { listEvents } from '../api.js';
import { renderNav } from '../session.js';
import { el, formatPrice, formatDate } from '../ui.js';

renderNav(document.querySelector('.site-header'));

const searchInput = document.getElementById('search');
const citySelect = document.getElementById('city');
const maxPriceInput = document.getElementById('maxPrice');
const sortSelect = document.getElementById('sort');
const eventsContainer = document.getElementById('events');
const statusText = document.getElementById('resultsStatus');

async function populateCities() {
  const all = await listEvents();
  const cities = [...new Set(all.map((ev) => ev.city))].sort();
  for (const city of cities) {
    citySelect.append(el('option', { value: city, textContent: city }));
  }
}

async function renderEvents() {
  statusText.textContent = 'Loading events...';
  try {
    const maxNaira = maxPriceInput.value.trim();
    const maxPriceCents = maxNaira !== '' ? Number(maxNaira) * 100 : null;
    const events = await listEvents({
      search: searchInput.value,
      city: citySelect.value,
      maxPriceCents,
      sort: sortSelect.value,
    });

    eventsContainer.replaceChildren();
    statusText.textContent = `${events.length} event${events.length === 1 ? '' : 's'} found`;

    if (events.length === 0) {
      eventsContainer.append(el('p', { textContent: 'No events match your filters.' }));
      return;
    }

    for (const ev of events) {
      eventsContainer.append(
        el('article', { className: 'card' }, [
          el('div', {}, [
            el('h2', { textContent: ev.title }),
            el('p', { className: 'meta', textContent: `${ev.venue}, ${ev.city}` }),
            el('p', { className: 'meta', textContent: formatDate(ev.startsAt) }),
          ]),
          el('div', {}, [
            el('p', { className: 'price', textContent: `From ${formatPrice(ev.minPriceCents)}` }),
            el('p', { className: 'meta', textContent: `${ev.seatsLeft} seats left` }),
          ]),
          el('a', { className: 'btn', href: `./event.html?id=${encodeURIComponent(ev.id)}`, textContent: 'View tickets' }),
        ]),
      );
    }
  } catch (err) {
    statusText.textContent = '';
    eventsContainer.replaceChildren(el('p', { className: 'alert-error', textContent: err.message }));
  }
}

for (const control of [searchInput, citySelect, maxPriceInput, sortSelect]) {
  control.addEventListener('input', renderEvents);
}

await populateCities();
await renderEvents();
