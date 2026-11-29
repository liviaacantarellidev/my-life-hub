import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { getStore } from "./storage.mjs";

const derive = promisify(scrypt);
const lifetime = 60 * 60 * 24 * 14;
const digest = (value) => createHash("sha256").update(value).digest("hex");
const validKey = (key) => /^my-life-hub-(?:v1|area-v1:[\w-]{1,100})$/.test(key);
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

function sessionKey(request) {
  const token = request.headers.cookie?.match(/(?:^|;\s*)hub_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  return token ? digest(token) : null;
}

function cookie(request, response, token, age, hosted) {
  const secure = hosted || process.env.HUB_SECURE_COOKIE === "1" || request.socket?.encrypted;
  response.setHeader("Set-Cookie", "hub_session=" + token + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" + age + (secure ? "; Secure" : ""));
}

export async function accountId(request, hosted) {
  const token = sessionKey(request);
  return token ? (await getStore(hosted)).session(token) : null;
}

async function body(request, maxBytes) {
  const chunks = [];
  let size = 0;
  if (Number(request.headers["content-length"]) > maxBytes) {
    request.resume();
    throw Object.assign(new Error(), { status: 413 });
  }
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > maxBytes) {
      request.resume();
      throw Object.assign(new Error(), { status: 413 });
    }
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks)); }
  catch { throw Object.assign(new Error(), { status: 400 }); }
}

export async function handleAccount(request, response, path, json, hosted) {
  const error = (status, message) => json(response, status, { error: message });
  const method = request.method;
  if (request.headers["sec-fetch-site"] === "cross-site") return error(403, "Origem inválida.");
  if (["POST", "PUT"].includes(method) && !/^application\/json(?:;|$)/i.test(request.headers["content-type"] || "")) {
    return error(415, "Formato inválido.");
  }
  try {
    const store = await getStore(hosted);
    if (path === "/api/login" || path === "/api/register") {
      if (method !== "POST") return error(405, "Método inválido.");
      const input = await body(request, 16 * 1024);
      const email = typeof input?.email === "string" ? input.email.trim().toLowerCase() : "";
      const password = input?.password;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || typeof password !== "string" || password.length < 12 || password.length > 128) {
        return error(400, "Informe um e-mail válido e uma senha de 12 a 128 caracteres.");
      }
      const now = Date.now();
      const address = (hosted && request.headers["x-vercel-forwarded-for"]) || request.socket?.remoteAddress || "unknown";
      if (!await store.allowAttempt(digest(String(address)), now)) return error(429, "Muitas tentativas. Aguarde alguns minutos.");
      const account = digest(email);
      const existing = await store.credential(account);
      const salt = existing?.salt || randomBytes(16).toString("hex");
      const hash = await derive(password, salt, 64);
      if (path === "/api/register") {
        if (!await store.register(account, { email, salt, hash: hash.toString("hex") })) return error(409, "Já existe uma conta com esse e-mail.");
      } else if (!existing || !timingSafeEqual(hash, Buffer.from(existing.hash, "hex"))) {
        return error(401, "E-mail ou senha inválidos.");
      }
      const token = randomBytes(32).toString("hex");
      await store.saveSession(digest(token), { account, expires: now + lifetime * 1000 });
      cookie(request, response, token, lifetime, hosted);
      return json(response, 200, { ok: true });
    }
    if (path === "/api/logout" && method === "POST") {
      await store.revoke(sessionKey(request));
      cookie(request, response, "", 0, hosted);
      return json(response, 200, { ok: true });
    }
    const token = sessionKey(request);
    const account = await store.session(token);
    if (!account) return error(401, "Entre na sua conta.");
    if (path !== "/api/data" && path !== "/api/import") return error(404, "Página não encontrada.");
    if (method === "GET" && path === "/api/data") {
      const [{ records, versions }, { email }] = await Promise.all([store.load(account), store.credential(account)]);
      return json(response, 200, { records, versions, account, email });
    }
    if (!(method === "PUT" && path === "/api/data") && !(method === "POST" && path === "/api/import")) {
      return error(405, "Método inválido.");
    }
    if (request.headers["x-hub-account"] !== account) return error(409, "A conta mudou. Reabra o painel.");
    const maxSnapshotBytes = (hosted ? 4 : 10) * 1024 * 1024;
    const input = await body(request, maxSnapshotBytes);
    if (!isObject(input?.records) || !Object.entries(input.records).every(([key, value]) => validKey(key) && isObject(value))) {
      return error(400, "Dados do painel inválidos.");
    }
    const result = await store.update(account, token, (data) => {
      if (path === "/api/import") {
        const fingerprint = digest(JSON.stringify(input.records));
        if (data.import === fingerprint) return {};
        if (Object.keys(data.records).length) return { status: 409, error: "A importação exige uma conta sem registros salvos para preservar os dados existentes." };
        data.import = fingerprint;
      } else if (!isObject(input.versions) || Object.keys(input.records).some((key) => input.versions[key] !== (data.versions[key] || 0))) {
        return { status: 409, error: "Os dados mudaram em outra aba ou dispositivo. Reabra a página antes de editar novamente." };
      }
      for (const [key, value] of Object.entries(input.records)) {
        data.records[key] = value;
        data.versions[key] = (data.versions[key] || 0) + 1;
      }
      if (hosted && Buffer.byteLength(JSON.stringify(data)) > maxSnapshotBytes) {
        return { status: 413, error: "Os registros ultrapassam o limite de 4 MiB desta hospedagem." };
      }
      return { snapshot: data };
    });
    if (result.status) return error(result.status, result.error);
    return json(response, 200, { ok: true, versions: result.snapshot?.versions });
  } catch (cause) {
    if (!cause.status) console.error(cause.code || cause.name);
    return error(cause.status || 500, cause.status === 413 ? "Os dados excedem o limite desta hospedagem." : cause.status === 503 ? "Configure DATABASE_URL para usar o painel nesta hospedagem." : cause.status ? "Não foi possível ler os dados." : "O servidor não conseguiu concluir a operação.");
  }
}
