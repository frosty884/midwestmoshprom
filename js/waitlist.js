(() => {
  'use strict';
  if (!/^https?:$/.test(location.protocol)) return;

  const guest = document.querySelector('#waitlist-form');
  const login = document.querySelector('#host-login');
  const message = document.querySelector('#waitlist-status');
  const endpoint = new URL(guest ? 'api/waitlist' : '../api/waitlist', document.baseURI);
  const showMessage = (text) => { message.textContent = text; };

  async function request(path = '', body) {
    const response = await fetch(endpoint.href + path, {
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
      ...(body && {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    });
    if (!response.headers.get('Content-Type')?.includes('application/json')) {
      throw new Error('The online waitlist is unavailable.');
    }
    const data = await response.json();
    if (!response.ok) throw Object.assign(new Error(data.error), { status: response.status });
    return data;
  }

  function action(element, eventName, handler, submitButton = element) {
    element.addEventListener(eventName, async (event) => {
      event.preventDefault();
      submitButton.disabled = true;
      showMessage('');
      try {
        await handler();
      } catch (error) {
        if (error.status === 401 && login) showLogin();
        showMessage(error.name === 'TypeError' || error.name === 'TimeoutError'
          ? 'Couldn’t reach the waitlist. Try again.' : error.message);
      } finally {
        submitButton.disabled = false;
      }
    });
  }

  if (guest) {
    request().then(({ open }) => {
      guest.hidden = !open;
      if (!open) showMessage('The online waitlist is closed.');
    }).catch(() => showMessage('The online waitlist is unavailable.'));
    action(guest, 'submit', async () => {
      await request('', Object.fromEntries(new FormData(guest)));
      guest.reset();
      showMessage('You’re on the waitlist. Watch for a DM from a host if a spot opens.');
    }, guest.querySelector('button'));
    return;
  }

  const panel = document.querySelector('#host-panel');
  const queue = document.querySelector('#host-queue');
  const platforms = { telegram: 'Telegram', twitter: 'Twitter', instagram: 'Instagram' };
  const statuses = { waiting: 'Waiting', contacted: 'Contacted', admitted: 'Admitted', removed: 'Removed' };
  let queueVersion = 0;

  function showLogin() {
    queueVersion += 1;
    queue.replaceChildren();
    panel.hidden = true;
    login.hidden = false;
  }

  function node(tag, content) {
    const element = document.createElement(tag);
    element.textContent = content;
    return element;
  }

  async function loadQueue() {
    const version = ++queueVersion;
    const { entries } = await request('/hosts').catch((error) => {
      if (version === queueVersion) throw error;
      return {};
    });
    if (version !== queueVersion) return;
    queue.replaceChildren(...entries.map((entry) => {
      const row = node('li', '');
      row.className = 'host-guest';
      const select = node('select', '');
      select.setAttribute('aria-label', 'Status for ' + entry.name);
      for (const [value, label] of Object.entries(statuses)) select.add(new Option(label, value));
      select.value = entry.status;
      const update = node('form', '');
      const save = node('button', 'Save');
      save.className = 'btn btn-glass';
      update.append(select, save);
      action(update, 'submit', async () => {
        await request('/hosts/status', { id: entry.id, status: select.value });
        showMessage('Status saved.');
      }, save);
      row.append(node('strong', entry.name), node('span', `${platforms[entry.platform]} · @${entry.handle}`), update);
      return row;
    }));
    showMessage(entries.length ? `${entries.length} signup${entries.length === 1 ? '' : 's'}.` : 'The queue is empty.');
    login.hidden = true;
    panel.hidden = false;
  }

  action(login, 'submit', async () => {
    try {
      await request('/hosts/login', { password: login.elements.password.value });
    } finally {
      login.reset();
    }
    await loadQueue();
  }, login.querySelector('button'));
  action(document.querySelector('#host-refresh'), 'click', loadQueue);
  action(document.querySelector('#host-logout'), 'click', async () => {
    queueVersion += 1;
    await request('/hosts/logout', {});
    showLogin();
    showMessage('Signed out.');
  });
  loadQueue().catch((error) => {
    if (error.status === 401) {
      showLogin();
      showMessage('Sign in to manage the waitlist.');
    } else {
      showMessage('The host backend is unavailable.');
    }
  });
})();
