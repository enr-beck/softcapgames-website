// Sends the messages of the contact form by email. Runs on the server behind Caddy, set up by deploy/setup.sh.
//
//   node contact.mjs        waits for messages on 127.0.0.1:$CONTACT_PORT
//   node contact.mjs test   sends a test message
//
// The mail account is in contact.json in $CREDENTIALS_DIRECTORY, never in the repository:
//   { "host": "…", "port": 587, "user": "…", "password": "…", "from": "…", "to": "…" }
// Messages are not stored. The log gets only errors of the mail server, never what somebody wrote.
import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOUR = 3_600_000;
const PER_SENDER = 5; // messages in an hour
const IN_TOTAL = 40; // so that nobody can flood the mailbox from many addresses
const MAX_BODY = 40_000;
export const LIMITS = { name: 100, email: 200, message: 5000 };
// One plain address: no spaces, brackets, commas or line breaks, which could add recipients or headers
const EMAIL = /^[\w.!#$%&'*+/=?^`{|}~-]+@[a-z\d](?:[a-z\d.-]*[a-z\d])?$/i;

// What the form sent, or null if something is wrong with it
export function check(data) {
  const { name = '', email = '', message, language } = data ?? {};
  if (![name, email, message].every((text) => typeof text === 'string')) return null;
  const clean = { name: name.trim().replace(/\s+/g, ' '), email: email.trim(), message: message.trim(), language: language === 'de' ? 'de' : 'en' };
  if (!clean.message || Object.entries(LIMITS).some(([key, limit]) => clean[key].length > limit)) return null;
  return clean.email && !EMAIL.test(clean.email) ? null : clean;
}

const base64 = (text) => Buffer.from(text).toString('base64');
// Encoded in pieces, because one of them may only have 75 characters
const header = (text) => [...text].reduce((parts, char) => (Buffer.byteLength(parts.at(-1) + char) > 42 ? [...parts, char] : [...parts.slice(0, -1), parts.at(-1) + char]), ['']).map((part) => `=?UTF-8?B?${base64(part)}?=`).join('\r\n ');

export function compose({ name, email, message, language }, { from, to }) {
  const text = `${message}\n\n-- \nName: ${name || '–'}\nE-Mail: ${email || '– (keine Antwort möglich)'}\nSprache der Seite: ${language}\n`;
  return [
    `From: ${header('Kontaktformular Soft Cap Games')} <${from}>`,
    `To: <${to}>`,
    ...(email ? [`Reply-To: <${email}>`] : []),
    `Subject: ${header(`Kontaktformular: ${name || email || 'Nachricht ohne Namen'}`)}`,
    `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${randomUUID()}@${from.split('@').at(-1)}>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    ...base64(text.replace(/\r?\n/g, '\r\n')).match(/.{1,76}/g),
    '',
  ].join('\r\n');
}

// curl talks to the mail server. It gets the password in a file, the list of processes would show it.
export async function send(mail, { host, port = 587, user, password, from, to, insecure }) {
  const folder = await mkdtemp(join(tmpdir(), 'contact-'));
  try {
    const quote = (text) => `"${String(text).replace(/[\\"]/g, '\\$&')}"`;
    const options = [`url = ${quote(`${port === 465 ? 'smtps' : 'smtp'}://${host}:${port}`)}`, `user = ${quote(`${user}:${password}`)}`, `mail-from = ${quote(from)}`, `mail-rcpt = ${quote(to)}`];
    if (!insecure) options.push('ssl-reqd'); // insecure: only for test/contact.test.mjs
    await writeFile(join(folder, 'curl'), options.join('\n'), { mode: 0o600 });
    await new Promise((resolve, reject) => {
      const curl = spawn('curl', ['-q', '--silent', '--show-error', '--max-time', '30', '--config', join(folder, 'curl'), '--upload-file', '-'], { stdio: ['pipe', 'ignore', 'pipe'] });
      let error = '';
      curl.stderr.on('data', (chunk) => (error += chunk));
      curl.on('error', reject).on('close', (code) => (code === 0 ? resolve() : reject(new Error(error.trim() || `curl ended with ${code}`))));
      curl.stdin.on('error', () => {}).end(mail);
    });
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}

// Counts the messages of the last hour, only in memory
export function limiter(now = Date.now) {
  let sent = [];
  return (sender) => {
    sent = sent.filter(({ time }) => now() - time < HOUR);
    if (sent.length >= IN_TOTAL || sent.filter((one) => one.sender === sender).length >= PER_SENDER) return false;
    sent.push({ sender, time: now() });
    return true;
  };
}

// Caddy sets the header itself. With IPv6, one connection has many addresses, but the first half stays the same.
export function senderOf(request) {
  const address = (request.headers['x-forwarded-for'] ?? '').split(',').at(-1).trim() || request.socket.remoteAddress;
  if (!address.includes(':') || address.includes('.')) return address;
  const [start, end] = address.split('::');
  const groups = start.split(':');
  if (end !== undefined) groups.push(...Array(Math.max(0, 8 - groups.length - end.split(':').length)).fill('0'), ...end.split(':'));
  return groups.slice(0, 4).join(':');
}

async function read(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY) return null;
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString());
  } catch {
    return null;
  }
}

export function server(deliver) {
  const allowed = limiter();
  return createServer(async (request, response) => {
    const answer = (status) => response.writeHead(status, { 'Cache-Control': 'no-store', ...(status === 413 ? { Connection: 'close' } : {}) }).end();
    try {
      if (request.method !== 'POST') return answer(405);
      // Other websites cannot send this type without asking first, and nobody answers them
      if (!/^application\/json\b/.test(request.headers['content-type'] ?? '')) return answer(415);
      if (Number(request.headers['content-length']) > MAX_BODY) return answer(413);
      const data = await read(request);
      const message = check(data);
      if (!message) return answer(400);
      // People do not see this field, only programs fill it in. They should not notice.
      if (data.trap) return answer(204);
      if (!allowed(senderOf(request))) return answer(429);
      await deliver(message);
      answer(204);
    } catch (error) {
      console.error(`Not sent: ${error.message}`);
      if (!response.headersSent) answer(502);
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const account = JSON.parse(await readFile(join(process.env.CREDENTIALS_DIRECTORY, 'contact.json'), 'utf8'));
  const deliver = (message) => send(compose(message, account), account);
  if (process.argv[2] === 'test') {
    try {
      await deliver({ name: 'Test', email: '', message: 'Das Kontaktformular von softcapgames.com kann E-Mails verschicken.', language: 'de' });
      console.log(`Sent a test message to ${account.to}`);
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
  } else {
    server(deliver).listen(Number(process.env.CONTACT_PORT), '127.0.0.1');
  }
}
