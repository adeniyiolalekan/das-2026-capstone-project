import { login, signup } from '../api.js';
import { renderNav, saveSession } from '../session.js';
import { el } from '../ui.js';

renderNav(document.getElementById('siteHeader'));
const feedback = document.getElementById('authFeedback');

function showError(msg) {
  feedback.replaceChildren(el('p', { className: 'alert-error', textContent: msg }));
}

function redirectAfterAuth(user) {
  window.location.href = user.role === 'staff' ? './checkin.html' : user.role === 'organizer' ? './organizer.html' : './index.html';
}

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  feedback.replaceChildren();
  try {
    const res = await login({
      email: document.getElementById('loginEmail').value,
      password: document.getElementById('loginPassword').value,
    });
    saveSession(res);
    redirectAfterAuth(res.user);
  } catch (err) {
    showError(err.message);
  }
});

document.getElementById('signupForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  feedback.replaceChildren();
  try {
    const res = await signup({
      name: document.getElementById('signupName').value,
      email: document.getElementById('signupEmail').value,
      password: document.getElementById('signupPassword').value,
      role: document.getElementById('signupRole').value,
    });
    saveSession(res);
    redirectAfterAuth(res.user);
  } catch (err) {
    showError(err.message);
  }
});
