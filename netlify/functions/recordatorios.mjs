// Función programada (Netlify): cada hora revisa los hallazgos abiertos y envía recordatorios por correo
// (por vencer, vencido y escalamiento). Usa una cuenta "robot" de solo lectura de hallazgos y el servicio
// de correo Brevo (plan gratuito). Sin BREVO_API_KEY no envía nada (modo seguro).
import { planReminders, buildEmail, inSendWindow } from "./_lib/reminders-core.mjs";

const env = (k, d = "") => (process.env[k] || d).trim();

async function json(res) { const t = await res.text(); try { return JSON.parse(t); } catch { return { raw: t }; } }

export default async () => {
  const log = [];
  const done = (status, extra = {}) => new Response(JSON.stringify({ ok: status < 400, ...extra, log }), { status, headers: { "Content-Type": "application/json" } });

  const API_KEY = env("FIREBASE_API_KEY", "AIzaSyB8YoGHI6d7m_qs-8JJN-FwpDZ6EVXwSlo");
  const DB = env("FIREBASE_DB_URL", "https://hallazgos-ehs-default-rtdb.firebaseio.com").replace(/\/$/, "");
  const ROBOT_EMAIL = env("ROBOT_EMAIL"), ROBOT_PASSWORD = process.env.ROBOT_PASSWORD || "";
  const BREVO = env("BREVO_API_KEY"), FROM = env("MAIL_FROM"), FROM_NAME = env("MAIL_FROM_NAME", "Cargill EHS Hallazgos");
  const APP_URL = env("APP_URL");
  const ESC = env("ESCALATION_EMAILS").split(",").map((s) => s.trim()).filter(Boolean);
  const DRY = env("DRY_RUN") === "1";

  if (!ROBOT_EMAIL || !ROBOT_PASSWORD) return done(200, { skipped: "Faltan ROBOT_EMAIL y ROBOT_PASSWORD." });
  if (!DRY && (!BREVO || !FROM)) return done(200, { skipped: "Faltan BREVO_API_KEY y MAIL_FROM." });

  const now = new Date();
  if (!inSendWindow(now) && env("IGNORE_HOURS") !== "1") return done(200, { skipped: "Fuera del horario de envío (6:00–20:00 Colombia)." });

  // 1) Entrar como robot
  const auth = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${API_KEY}`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: ROBOT_EMAIL, password: ROBOT_PASSWORD, returnSecureToken: true })
  });
  const a = await json(auth);
  if (!auth.ok || !a.idToken) return done(502, { error: "No se pudo iniciar sesión el usuario robot: " + (a.error && a.error.message || "error") });
  const token = a.idToken;

  // 2) Leer hallazgos y marcas
  const [fr, mr] = await Promise.all([fetch(`${DB}/findings.json?auth=${token}`), fetch(`${DB}/reminders.json?auth=${token}`)]);
  if (!fr.ok) return done(502, { error: "No se pudieron leer los hallazgos (revise las reglas y que el robot tenga role BOT y active true)." });
  const findings = (await json(fr)) || {};
  const marks = mr.ok ? (await json(mr)) || {} : {};

  const plan = planReminders(findings, marks, now, ESC);
  log.push(`Pendientes de aviso: ${plan.length}`);
  let sent = 0, failed = 0;

  for (const p of plan) {
    const mail = buildEmail(p, now, APP_URL);
    if (DRY) { log.push(`[prueba] ${p.stage} ${p.id} → ${p.to.join(", ")}`); continue; }
    const r = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST", headers: { "api-key": BREVO, "Content-Type": "application/json", accept: "application/json" },
      body: JSON.stringify({ sender: { name: FROM_NAME, email: FROM }, to: p.to.map((email) => ({ email })), subject: mail.subject, htmlContent: mail.html, textContent: mail.text })
    });
    if (r.ok) {
      sent++;
      const w = await fetch(`${DB}/reminders/${encodeURIComponent(p.id)}.json?auth=${token}`, { method: "PATCH", body: JSON.stringify({ ...p.mark, at: now.toISOString() }) });
      if (!w.ok) log.push(`Aviso enviado pero no se pudo guardar la marca de ${p.id} (se podría repetir).`);
    } else { failed++; log.push(`Fallo de correo ${p.id}: ${(await r.text()).slice(0, 160)}`); }
  }
  return done(200, { sent, failed, dry: DRY });
};

export const config = { schedule: "0 * * * *" };
