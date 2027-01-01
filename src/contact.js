// Sends the contact form to contact/contact.mjs on the server
const form = document.querySelector('#contact');
const status = document.querySelector('#contact-status');
const button = form.querySelector('button');
button.disabled = false;

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (button.disabled) return;
  button.disabled = true;
  status.textContent = form.dataset.sending;
  let result = 'failed';
  try {
    const response = await fetch('/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...Object.fromEntries(new FormData(form)), language: document.documentElement.lang }),
    });
    if (response.ok) result = 'sent';
    else if (response.status === 429) result = 'limit';
    else if (response.status === 400) result = 'invalid';
  } catch {
    // No connection: the text stays in the form
  }
  status.textContent = form.dataset[result];
  button.disabled = false;
  if (result === 'sent') {
    form.hidden = true;
    status.focus();
  }
});
