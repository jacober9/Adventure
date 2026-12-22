/**
 * Dev: print the letter to the server log.
 * Production: send through Resend when RESEND_API_KEY and RESEND_FROM (or MAIL_FROM) are set.
 */

const mailEnv = {
  RESEND_API_KEY: typeof process !== 'undefined' ? process.env?.RESEND_API_KEY : undefined,
  RESEND_FROM: typeof process !== 'undefined' ? process.env?.RESEND_FROM : undefined,
  MAIL_FROM: typeof process !== 'undefined' ? process.env?.MAIL_FROM : undefined,
  PUBLIC_URL: typeof process !== 'undefined' ? process.env?.PUBLIC_URL : undefined,
};

export function configureMail(env = {}) {
  if (env.RESEND_API_KEY) mailEnv.RESEND_API_KEY = env.RESEND_API_KEY;
  if (env.RESEND_FROM) mailEnv.RESEND_FROM = env.RESEND_FROM;
  if (env.MAIL_FROM) mailEnv.MAIL_FROM = env.MAIL_FROM;
  if (env.PUBLIC_URL) mailEnv.PUBLIC_URL = env.PUBLIC_URL;
}

export async function sendMail({ to, subject, text }) {
  const key = mailEnv.RESEND_API_KEY;
  const from = mailEnv.RESEND_FROM || mailEnv.MAIL_FROM;

  if (key && from) {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ from, to: [to], subject, text }),
    });
    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Resend failed (${response.status}): ${body}`);
    }
    return { via: 'resend' };
  }

  console.log(`\n[mail] to=${to}\n[mail] subject=${subject}\n${text}\n`);
  return { via: 'log' };
}

export function clientOrigin() {
  return (mailEnv.PUBLIC_URL || 'http://localhost:5173').replace(/\/$/, '');
}
