import { randomBytes, randomUUID, scryptSync, timingSafeEqual, createHash } from 'node:crypto';

const MAX_MEDIA_BYTES = 4 * 1024 * 1024;
const MAX_CONFIG_BYTES = 4 * 1024 * 1024;
const MAX_REPLY_CHARS = 2000;
const MIN_PASSWORD = 6;
const MAX_PASSWORD = 128;
const ALLOWED_MEDIA = /^image\/(jpeg|png|webp|gif)$/;

const AUTH_KEY = 'auth';
const CONFIG_KEY = 'config';
const REPLY_PREFIX = 'replies/';
const MEDIA_PREFIX = 'media/';

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
  });
const error = (status, message) => json({ error: message }, status);

function hashPassword(password, salt = randomBytes(16).toString('hex')) {
  return { salt, hash: scryptSync(password, salt, 64).toString('hex') };
}

function safeEqual(a, b) {
  const x = createHash('sha256').update(String(a)).digest();
  const y = createHash('sha256').update(String(b)).digest();
  return timingSafeEqual(x, y);
}

async function readJSON(req) {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

export function createHandler(getStore) {
  return async function handler(req) {
    const store = getStore();
    const url = new URL(req.url);
    const path = url.pathname.replace(/^\/api/, '').replace(/\/+$/, '') || '/';
    const method = req.method.toUpperCase();
    const envPassword = process.env.DASH_PASSWORD || '';

    async function getAuth() {
      return (await store.get(AUTH_KEY, { type: 'json' })) || null;
    }
    async function isSetup() {
      return Boolean(envPassword) || Boolean(await getAuth());
    }
    async function checkPassword(password) {
      if (!password) return false;
      if (envPassword) return safeEqual(password, envPassword);
      const auth = await getAuth();
      if (!auth) return false;
      return safeEqual(hashPassword(String(password), auth.salt).hash, auth.hash);
    }
    async function authorized() {
      return checkPassword(req.headers.get('x-password') || '');
    }

    try {
      // ---- Auth ----
      if (path === '/status' && method === 'GET') {
        return json({ setup: await isSetup() });
      }

      if (path === '/setup' && method === 'POST') {
        if (await isSetup()) return error(409, 'already set up');
        const body = await readJSON(req);
        const password = body && typeof body.password === 'string' ? body.password : '';
        if (password.length < MIN_PASSWORD) return error(400, 'password too short');
        if (password.length > MAX_PASSWORD) return error(400, 'password too long');
        // onlyIfNew prevents two concurrent setups from overwriting each other.
        const res = await store.setJSON(AUTH_KEY, hashPassword(password), { onlyIfNew: true });
        if (res && res.modified === false) return error(409, 'already set up');
        return json({ ok: true });
      }

      if (path === '/login' && method === 'POST') {
        const body = await readJSON(req);
        if (!(await checkPassword(body && body.password))) return error(401, 'wrong password');
        return json({ ok: true });
      }

      if (path === '/password' && method === 'POST') {
        if (!(await authorized())) return error(401, 'unauthorized');
        if (envPassword) return error(400, 'password is set via environment variable');
        const body = await readJSON(req);
        const password = body && typeof body.password === 'string' ? body.password : '';
        if (password.length < MIN_PASSWORD) return error(422, 'password too short');
        if (password.length > MAX_PASSWORD) return error(422, 'password too long');
        await store.setJSON(AUTH_KEY, hashPassword(password));
        return json({ ok: true });
      }

      // ---- Config ----
      if (path === '/config') {
        if (method === 'GET') {
          return json({ cfg: (await store.get(CONFIG_KEY, { type: 'json' })) || null });
        }
        if (method === 'PUT') {
          if (!(await authorized())) return error(401, 'unauthorized');
          const text = await req.text();
          if (Buffer.byteLength(text) > MAX_CONFIG_BYTES) return error(413, 'config too large');
          let cfg;
          try {
            cfg = JSON.parse(text);
          } catch {
            return error(400, 'invalid json');
          }
          if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) return error(400, 'invalid config');
          await store.setJSON(CONFIG_KEY, cfg);
          return json({ ok: true });
        }
      }

      // ---- Media ----
      if (path === '/media' && method === 'POST') {
        if (!(await authorized())) return error(401, 'unauthorized');
        const declared = Number(req.headers.get('content-length') || 0);
        if (declared > MAX_MEDIA_BYTES) return error(413, 'file too large');
        const buf = await req.arrayBuffer();
        if (buf.byteLength > MAX_MEDIA_BYTES) return error(413, 'file too large');
        if (!buf.byteLength) return error(400, 'empty file');
        const contentType = (req.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
        if (!ALLOWED_MEDIA.test(contentType)) return error(415, 'unsupported media type');
        const id = randomUUID();
        await store.set(MEDIA_PREFIX + id, buf, { metadata: { contentType } });
        return json({ url: '/api/media/' + id });
      }

      const mediaMatch = path.match(/^\/media\/([A-Za-z0-9-]+)$/);
      if (mediaMatch && method === 'GET') {
        const entry = await store.getWithMetadata(MEDIA_PREFIX + mediaMatch[1], { type: 'arrayBuffer' });
        if (!entry) return error(404, 'not found');
        return new Response(entry.data, {
          headers: {
            'content-type': (entry.metadata && entry.metadata.contentType) || 'application/octet-stream',
            'cache-control': 'public, max-age=31536000, immutable',
            'x-content-type-options': 'nosniff',
          },
        });
      }

      // ---- Replies ----
      if (path === '/replies') {
        if (method === 'POST') {
          const body = await readJSON(req);
          const text = body && typeof body.text === 'string' ? body.text.trim() : '';
          if (!text) return error(400, 'empty reply');
          if (text.length > MAX_REPLY_CHARS) return error(413, 'reply too long');
          const at = new Date().toISOString();
          const id = Date.now().toString(36) + '-' + randomBytes(4).toString('hex');
          await store.setJSON(REPLY_PREFIX + id, { id, text, at });
          return json({ ok: true });
        }
        if (method === 'GET') {
          if (!(await authorized())) return error(401, 'unauthorized');
          const { blobs } = await store.list({ prefix: REPLY_PREFIX });
          const replies = (
            await Promise.all(blobs.map((b) => store.get(b.key, { type: 'json' })))
          ).filter(Boolean);
          replies.sort((a, b) => (a.at < b.at ? 1 : -1));
          return json({ replies });
        }
        if (method === 'DELETE') {
          if (!(await authorized())) return error(401, 'unauthorized');
          const id = url.searchParams.get('id') || '';
          if (!/^[A-Za-z0-9-]+$/.test(id)) return error(400, 'invalid id');
          await store.delete(REPLY_PREFIX + id);
          return json({ ok: true });
        }
      }

      return error(404, 'not found');
    } catch (e) {
      console.error(e);
      return error(500, 'server error');
    }
  };
}
