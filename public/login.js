async function login() {
  const username = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value;
  const btn      = document.getElementById('loginBtn');
  const errorEl  = document.getElementById('error');

  if (!username || !password) {
    errorEl.textContent = 'Please enter username and password.';
    return;
  }

  btn.disabled    = true;
  btn.textContent = 'Logging in…';
  errorEl.textContent = '';

  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();
    if (res.ok) {
      window.location.href = '/dashboard';
    } else {
      errorEl.textContent = data.message || 'Login failed.';
    }
  } catch (err) {
    errorEl.textContent = 'Network error. Please try again.';
  } finally {
    btn.disabled    = false;
    btn.textContent = 'Login';
  }
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('loginBtn').addEventListener('click', login);
  document.addEventListener('keydown', e => { if (e.key === 'Enter') login(); });
});
