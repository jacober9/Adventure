import { dispatchApi } from '../server/src/routes.js';
import { bindDb } from '../server/src/store.js';
import { wrapD1 } from '../server/src/query.js';
import { ensureSchema } from '../server/src/schema.js';
import { configureMail } from '../server/src/mail.js';
import { readWebJson } from '../server/src/http.js';

let schemaReady = null;

function jsonResponse(status, body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...headers,
    },
  });
}

async function boot(env, url) {
  if (!env.DB) {
    const err = new Error('D1 binding DB is missing.');
    err.status = 500;
    throw err;
  }
  bindDb(wrapD1(env.DB));
  configureMail({
    RESEND_API_KEY: env.RESEND_API_KEY,
    RESEND_FROM: env.RESEND_FROM,
    MAIL_FROM: env.MAIL_FROM,
    PUBLIC_URL: env.PUBLIC_URL || url.origin,
  });
  if (!schemaReady) {
    schemaReady = ensureSchema().catch((err) => {
      schemaReady = null;
      throw err;
    });
  }
  await schemaReady;
}

function apiRequest(request, url) {
  return {
    method: request.method,
    url: request.url,
    secure: url.protocol === 'https:',
    headers: {
      cookie: request.headers.get('cookie') ?? undefined,
    },
    readJsonBody: (limit) => readWebJson(request, limit),
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS' && url.pathname.startsWith('/api/')) {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': request.headers.get('origin') ?? '*',
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
          'Access-Control-Allow-Credentials': 'true',
          'Access-Control-Max-Age': '86400',
        },
      });
    }

    if (url.pathname.startsWith('/api/')) {
      try {
        await boot(env, url);
        const result = await dispatchApi(apiRequest(request, url), url.pathname);
        return jsonResponse(result.status, result.body, result.headers);
      } catch (err) {
        const status = err.status ?? 500;
        if (status >= 500) console.error(err);
        return jsonResponse(status, { error: err.message || 'Server error.' });
      }
    }

    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response('Not found.', { status: 404 });
  },
};
