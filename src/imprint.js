// The operator details are only on the server (/imprint.json), not in the repository.
const box = document.querySelector('#operator');
const line = (text) => {
  const element = document.createElement('div');
  element.textContent = text;
  return element;
};
try {
  const response = await fetch('/imprint.json');
  if (!response.ok) throw new Error(String(response.status));
  const { name, address, email } = await response.json();
  const mail = line(`${box.dataset.email}: `);
  const link = document.createElement('a');
  link.href = `mailto:${email}`;
  link.textContent = email;
  mail.append(link);
  box.replaceChildren(line(name), ...address.map(line), mail);
} catch {
  box.replaceChildren(line(box.dataset.missing));
}
