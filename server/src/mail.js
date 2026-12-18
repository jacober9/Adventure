/**
 * Dev: print the letter to the server log.
 * Production: send through Resend when RESEND_API_KEY and RESEND_FROM (or MAIL_FROM) are set.
 */

export async function sendMail({ to, subject, text }) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM || process.env.MAIL_FROM;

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
  return (process.env.PUBLIC_URL || 'http://localhost:5173').replace(/\/$/, '');
}
