// Lógica pura de los recordatorios de vencimiento (sin red), para poder probarla.
// Etapas: "soon" (por vencer), "overdue" (vencido), "escalated" (vencido hace tiempo: avisa también a supervisores).

export const SOON_HOURS = { "Tipo A": 6, "Tipo B": 48, "Tipo C": 72 };
export const ESCALATE_AFTER_HOURS = { "Tipo A": 24, "Tipo B": 72, "Tipo C": 72 };
export const MAX_PER_RUN = 40; // protege la cuota diaria gratuita del servicio de correo

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Solo se envía de 6:00 a 19:59 hora de Colombia (UTC-5) para no avisar de madrugada.
export function inSendWindow(now) {
  const h = new Date(now.getTime() - 5 * 3600e3).getUTCHours();
  return h >= 6 && h < 20;
}

// "marks" = nodo reminders de Firebase. La marca guarda para qué fecha límite y responsable se avisó,
// así que si se edita el plazo o el responsable, el aviso vuelve a quedar pendiente solo.
export function planReminders(findings, marks, now, escalationEmails = []) {
  const out = [];
  Object.values(findings || {}).forEach((f) => {
    if (!f || f.status === "Cerrado" || !f.id) return;
    const due = new Date(f.dueDate);
    if (isNaN(due)) return;
    const email = String(f.responsibleEmail || "").trim();
    const hasEmail = EMAIL.test(email);
    const m = (marks && marks[f.id]) || {};
    const key = `${f.dueDate}|${email.toLowerCase()}`;
    const hoursLeft = (due - now) / 3600e3;
    const escAfter = ESCALATE_AFTER_HOURS[f.type] ?? 72;
    const soonWin = SOON_HOURS[f.type] ?? 48;

    if (hoursLeft <= -escAfter && escalationEmails.length && m.escalated !== f.dueDate) {
      out.push({ id: f.id, stage: "escalated", f, to: [...new Set([...(hasEmail ? [email] : []), ...escalationEmails])], mark: { escalated: f.dueDate, overdue: key } });
    } else if (hoursLeft <= 0 && hasEmail && m.overdue !== key) {
      out.push({ id: f.id, stage: "overdue", f, to: [email], mark: { overdue: key } });
    } else if (hoursLeft > 0 && hoursLeft <= soonWin && hasEmail && m.soon !== key) {
      out.push({ id: f.id, stage: "soon", f, to: [email], mark: { soon: key } });
    }
  });
  const rank = { escalated: 0, overdue: 1, soon: 2 };
  return out.sort((a, b) => rank[a.stage] - rank[b.stage]).slice(0, MAX_PER_RUN);
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function humanDelta(ms) {
  const h = Math.abs(ms) / 3600e3;
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} minutos`;
  if (h < 48) return `${Math.round(h)} horas`;
  return `${Math.round(h / 24)} días`;
}

export function buildEmail(plan, now, appUrl = "") {
  const f = plan.f;
  const due = new Date(f.dueDate);
  const dueTxt = due.toLocaleString("es-CO", { timeZone: "America/Bogota", dateStyle: "medium", timeStyle: "short" });
  const diff = due - now;
  const titles = {
    soon: `Por vencer en ${humanDelta(diff)}`,
    overdue: `VENCIDO hace ${humanDelta(diff)}`,
    escalated: `ESCALAMIENTO: vencido hace ${humanDelta(diff)}`
  };
  const intro = {
    soon: "Un hallazgo asignado a usted está próximo a vencer su plazo (SLA). Por favor gestione su cierre a tiempo.",
    overdue: "Un hallazgo asignado a usted superó su plazo (SLA) y sigue abierto. Por favor gestione su cierre lo antes posible.",
    escalated: "Este hallazgo lleva vencido un tiempo considerable y requiere seguimiento de la supervisión."
  };
  const subject = `[Cargill EHS - ${f.location}] ${titles[plan.stage]}: ${f.area} (${f.type})`;
  const rows = [
    ["Código", f.id], ["Localidad", f.location], ["Área", f.area], ["Clasificación", `${f.type} (SLA = plazo máximo para cerrar)`],
    ["Salvador de Vida / categoría", f.lifesaver], ["Responsable", f.responsible], ["Fecha límite", dueTxt], ["Descripción", f.description]
  ];
  const text = `${titles[plan.stage]}\n\n${intro[plan.stage]}\n\n` + rows.map(([k, v]) => `${k}: ${v}`).join("\n") + (appUrl ? `\n\nAbrir la aplicación: ${appUrl}` : "") + "\n\nFood Latam Caribe — Cargill EHS (mensaje automático)";
  const color = plan.stage === "soon" ? "#D97706" : "#DC2626";
  const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden">
  <div style="background:#007A33;color:#fff;padding:14px 18px;font-weight:bold">Cargill · Food Latam EHS</div>
  <div style="padding:18px"><p style="margin:0 0 6px;font-size:16px;font-weight:bold;color:${color}">${esc(titles[plan.stage])}</p>
  <p style="margin:0 0 14px;color:#334155;font-size:14px">${esc(intro[plan.stage])}</p>
  <table style="width:100%;border-collapse:collapse;font-size:13px">${rows.map(([k, v]) => `<tr><td style="padding:6px 8px;border-top:1px solid #e2e8f0;color:#64748b;width:38%">${esc(k)}</td><td style="padding:6px 8px;border-top:1px solid #e2e8f0;color:#0f172a"><b>${esc(v)}</b></td></tr>`).join("")}</table>
  ${appUrl ? `<p style="margin:16px 0 0"><a href="${esc(appUrl)}" style="background:#007A33;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:13px">Abrir la aplicación</a></p>` : ""}
  </div><div style="background:#f1f5f9;color:#64748b;padding:10px 18px;font-size:11px">Mensaje automático de Food Latam Caribe — Cargill EHS</div></div>`;
  return { subject, text, html };
}
