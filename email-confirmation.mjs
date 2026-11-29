import { createHash, randomBytes } from "node:crypto";

const hash = (value) => createHash("sha256").update(value).digest("hex");
export function challenge(id, email, kind) {
  const secret = randomBytes(32).toString("hex");
  return { token: id + "." + secret, pending: { email, kind, hash: hash(secret), expires: Date.now() + 60 * 60_000 } };
}

export function readChallenge(token) {
  const match = typeof token === "string" && token.match(/^([a-f0-9]{64})\.([a-f0-9]{64})$/);
  return match ? { id: match[1], hash: hash(match[2]) } : null;
}

export async function sendConfirmation(email, token) {
  const origin = process.env.APP_ORIGIN || (process.env.VERCEL_ENV === "preview" && process.env.VERCEL_BRANCH_URL
    ? "https://" + process.env.VERCEL_BRANCH_URL : null);
  if (!origin || !process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) {
    throw Object.assign(new Error(), { status: 503, emailDelivery: true });
  }
  try {
    const url = new URL("/confirmar-email.html", origin);
    url.hash = token;
    const result = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM, to: [email], subject: "Confirme seu e-mail no My Life Hub",
        text: "Abra o link abaixo para confirmar seu e-mail. O link expira em uma hora.\n\n" + url.href
      }),
      signal: AbortSignal.timeout(8000)
    });
    if (!result.ok) throw new Error();
  } catch {
    throw Object.assign(new Error(), { status: 502, emailDelivery: true });
  }
}
