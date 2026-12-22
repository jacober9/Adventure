const base = process.argv[2] || 'http://localhost:3011';
const name = process.argv[3] || `D1Test${Date.now().toString().slice(-6)}`;

async function call(path, { method = 'GET', body, cookie } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(cookie ? { cookie } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { error: text };
  }
  return { status: response.status, data, cookie: response.headers.get('set-cookie') };
}

const missing = await call('/api/adventurers', {
  method: 'POST',
  body: { name, passcode: 'password1', xp: 12, attempts: [] },
});
if (missing.status !== 403) {
  throw new Error(`Expected 403 without a princess clear, got ${missing.status} ${JSON.stringify(missing.data)}`);
}

const signup = await call('/api/adventurers', {
  method: 'POST',
  body: {
    name,
    passcode: 'password1',
    xp: 12,
    metrics: { reaction: 61, timing: 58, scanning: 55, memory: 62, processing: 57, calibrated: true },
    attempts: [
      {
        client_attempt_id: `guest-${name}`,
        quest_id: 'witch',
        difficulty: 'normal',
        outcome: 'passed',
        started_at: new Date().toISOString(),
        completed_at: new Date().toISOString(),
      },
    ],
  },
});
if (signup.status !== 200 || signup.data?.name !== name) {
  throw new Error(`Signup failed: ${signup.status} ${JSON.stringify(signup.data)}`);
}
if (!signup.cookie || !signup.cookie.includes('witch_session=')) {
  throw new Error(`Signup did not set a session cookie: ${signup.cookie}`);
}

const cookie = signup.cookie.split(';')[0];
const me = await call('/api/me', { cookie });
if (me.status !== 200 || me.data?.name !== name) {
  throw new Error(`/api/me failed: ${me.status} ${JSON.stringify(me.data)}`);
}

const guild = await call('/api/guild/state', { cookie });
if (guild.status !== 200 || guild.data?.adventurer?.name !== name) {
  throw new Error(`/api/guild/state failed: ${guild.status} ${JSON.stringify(guild.data)}`);
}

const login = await call('/api/login', {
  method: 'POST',
  body: { name, passcode: 'password1' },
});
if (login.status !== 200 || login.data?.name !== name) {
  throw new Error(`Login failed: ${login.status} ${JSON.stringify(login.data)}`);
}

console.log(JSON.stringify({
  ok: true,
  name,
  gold: signup.data.gold,
  guildPoints: signup.data.guildPoints,
  me: me.data.name,
  quests: guild.data.quests?.length ?? 0,
}, null, 2));
