import { el } from './ui.js';

const TOKEN_KEY = 'eventicket_token';
const USER_KEY = 'eventicket_user';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function getUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveSession({ token, user }) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function renderNav(headerEl) {
  const user = getUser();
  const nav = el('nav', { style: 'display:flex; gap:1rem; align-items:center; flex-wrap:wrap;' }, [
    el('a', { href: './index.html', textContent: 'Browse' }),
    user ? el('a', { href: './tickets.html', textContent: 'My Tickets' }) : null,
    user && (user.role === 'organizer' || user.role === 'staff')
      ? el('a', { href: './organizer.html', textContent: 'Organizer' })
      : null,
    user && user.role === 'staff'
      ? el('a', { href: './checkin.html', textContent: 'Check-in' })
      : null,
    user
      ? el('span', { className: 'meta', textContent: `${user.email} (${user.role})` })
      : el('a', { className: 'btn', href: './login.html', textContent: 'Log in / Sign up' }),
    user
      ? el('button', {
          type: 'button',
          className: 'btn',
          textContent: 'Log out',
          onClick: () => {
            clearSession();
            window.location.href = './login.html';
          },
        })
      : null,
  ]);
  headerEl.style.display = 'flex';
  headerEl.style.justifyContent = 'space-between';
  headerEl.style.alignItems = 'center';
  headerEl.append(nav);
}
