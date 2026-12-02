import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { getStore } from "./storage.mjs";
import { challenge, readChallenge, sendConfirmation } from "./email-confirmation.mjs";

const derive = promisify(scrypt);
const lifetime = 60 * 60 * 24 * 14;
const digest = (value) => createHash("sha256").update(value).digest("hex");
const validKey = (key) => /^my-life-hub-(?:v1|area-v1:[\w-]{1,100})$/.test(key);
const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const normalizeEmail = (value) => typeof value === "string" ? value.trim().toLowerCase() : "";
const validEmail = (email) => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
const cleanName = (name) => typeof name === "string" ? name.trim().replace(/\s+/g, " ") : "";
const validPassword = (value) => typeof value === "string" && value.length >= 12 && value.length <= 128;
async function matchesPassword(account, password) {
  if (!validPassword(password)) return false;
  const computed = await derive(password, account?.salt || "my-life-hub-login", 64);
  return Boolean(account && timingSafeEqual(computed, Buffer.from(account.hash, "hex")));
}
function validBirthday(value) {
  if (value === "") return true;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value && value <= new Date().toISOString().slice(0, 10);
}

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
    if (path === "/api/data" && method === "GET" && !sessionKey(request)) {
      return error(401, "Entre na sua conta.");
    }
    const store = await getStore(hosted);
    const now = Date.now();
    const address = (hosted && request.headers["x-vercel-forwarded-for"]) || request.socket?.remoteAddress || "unknown";
    const allow = (scope = "") => store.allowAttempt(digest(String(address) + scope), now);
    if (["/api/login", "/api/register", "/api/resend", "/api/confirm-email"].includes(path)) {
      if (method !== "POST") return error(405, "Método inválido.");
      const input = await body(request, 16 * 1024);
      if (!await allow()) return error(429, "Muitas tentativas. Aguarde alguns minutos.");
      const password = input?.password;
      if (path === "/api/confirm-email") {
        const proof = readChallenge(input?.token);
        if (!proof) return error(400, "Link inválido ou expirado. Solicite um novo.");
        const credential = await store.credential(proof.id);
        if (!await matchesPassword(credential, password)) return error(401, "Senha incorreta ou link inválido.");
        const result = await store.editAccount(proof.id, (account) => {
          const pending = account.profile?.pending;
          if (!pending || pending.hash !== proof.hash || pending.expires <= Date.now()) return {};
          return { account: { ...account, email: pending.email, profile: { ...account.profile, verified: true, pending: null } } };
        });
        if (result?.conflict) return error(409, "Esse e-mail já pertence a outra conta.");
        if (!result?.account) return error(400, "Link inválido ou expirado. Solicite um novo.");
        return json(response, 200, { ok: true });
      }
      const email = normalizeEmail(input?.email);
      if (!validEmail(email) || !validPassword(password)) {
        return error(400, "Informe um e-mail válido e uma senha de 12 a 128 caracteres.");
      }
      if (path === "/api/register") {
        const name = cleanName(input?.name);
        if (!name || name.length > 150) return error(400, "Informe seu nome completo.");
        const account = randomBytes(32).toString("hex");
        const salt = randomBytes(16).toString("hex");
        const hash = await derive(password, salt, 64);
        const { token, pending } = challenge(account, email, "signup");
        if (!await store.register(account, { email, salt, hash: hash.toString("hex"), profile: { name, birthday: "", verified: false, pending } })) return error(409, "Já existe uma conta com esse e-mail.");
        await sendConfirmation(email, token);
        return json(response, 201, { confirmation: true });
      }
      const existing = await store.findEmail(email);
      if (!await matchesPassword(existing, password)) return error(401, "E-mail ou senha inválidos.");
      const account = existing.id;
      if (path === "/api/resend") {
        const { pending, token } = challenge(account, email, "signup");
        const result = await store.editAccount(account, (record) => record.profile?.verified === false
          ? { account: { ...record, profile: { ...record.profile, pending } } } : {});
        if (!result?.account) return error(409, "O e-mail desta conta já está confirmado.");
        await sendConfirmation(email, token);
        return json(response, 200, { confirmation: true });
      }
      if (existing.profile?.verified === false) return error(403, "Confirme seu e-mail antes de entrar. Você pode solicitar outro link.");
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
    if (path === "/api/profile") {
      if (request.headers["x-hub-account"] !== account) return error(409, "A conta mudou. Reabra o painel.");
      const current = await store.credential(account);
      const profile = (record) => ({ email: record.email, name: record.profile?.name || "", birthday: record.profile?.birthday || "", pendingEmail: record.profile?.pending?.kind === "change" ? record.profile.pending.email : "" });
      if (method === "GET") return json(response, 200, profile(current));
      if (method !== "PUT") return error(405, "Método inválido.");
      const input = await body(request, 16 * 1024);
      if (await store.session(token) !== account) return error(401, "Entre na sua conta.");
      const name = cleanName(input?.name), birthday = input?.birthday, email = normalizeEmail(input?.email);
      if (!name || name.length > 150 || !validBirthday(birthday) || !validEmail(email)) return error(400, "Confira o nome, a data de nascimento e o e-mail.");
      let verification;
      if (email !== current.email || input.resend === true) {
        const target = input.resend === true ? profile(current).pendingEmail : email;
        if (!target || !await allow(":profile") || !await matchesPassword(current, input.password)) return error(400, "Informe a senha atual para confirmar a alteração do e-mail.");
        if (await store.findEmail(target)) return error(409, "Esse e-mail já pertence a outra conta.");
        verification = challenge(account, target, "change");
      }
      const result = await store.editAccount(account, (record) => {
        if (record.email !== current.email) return {};
        return { account: { ...record, profile: { ...record.profile, name, birthday, pending: verification?.pending ?? record.profile?.pending ?? null } } };
      });
      if (!result?.account) return error(409, "O perfil mudou. Reabra a página e tente de novo.");
      if (verification) await sendConfirmation(verification.pending.email, verification.token);
      return json(response, 200, profile(result.account));
    }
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
    if (cause.emailDelivery) return error(cause.status, "Não foi possível enviar o link. Você pode solicitar o reenvio.");
    if (cause.code === "42P01" || cause.code === "3F000" || cause.code === "42703") {
      return error(503, "O banco ainda precisa do script database/schema.sql atualizado.");
    }
    if (!cause.status) console.error(cause.code || cause.name);
    return error(cause.status || 500, cause.status === 413 ? "Os dados excedem o limite desta hospedagem." : cause.status === 503 ? "Configure DATABASE_URL para usar o painel nesta hospedagem." : cause.status ? "Não foi possível ler os dados." : "O servidor não conseguiu concluir a operação.");
  }
}
