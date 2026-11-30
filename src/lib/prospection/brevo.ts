import "server-only";

export async function sendWithBrevo(apiKey: string, msg: {
  senderName: string; senderEmail: string; replyTo?: string; to: string; toName?: string;
  subject: string; text: string; html: string; unsubscribeUrl: string;
}) {
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": apiKey, "Content-Type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { name: msg.senderName, email: msg.senderEmail },
      to: [{ email: msg.to, ...(msg.toName ? { name: msg.toName } : {}) }],
      ...(msg.replyTo ? { replyTo: { email: msg.replyTo } } : {}),
      subject: msg.subject,
      textContent: msg.text,
      htmlContent: msg.html,
      headers: { "List-Unsubscribe": `<${msg.unsubscribeUrl}>` },
      tags: ["prospection"],
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.message ?? `Brevo a répondu ${res.status}`);
  return String(data.messageId ?? "");
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function buildEmail(body: string, footer: { unsubscribeUrl: string; legal: string }) {
  const text = `${body}\n\n—\n${footer.legal}\nPour ne plus recevoir de message : ${footer.unsubscribeUrl}`;
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.55;color:#1f2937">${esc(body).replace(/\n/g, "<br>")}</div>
<p style="font-family:Arial,sans-serif;font-size:11px;color:#9ca3af;margin-top:28px">${esc(footer.legal)}<br><a href="${footer.unsubscribeUrl}" style="color:#9ca3af">Ne plus recevoir de message</a></p>`;
  return { text, html };
}

export function gmailComposeUrl(to: string, subject: string, body: string) {
  const p = new URLSearchParams({ view: "cm", fs: "1", to, su: subject, body });
  return `https://mail.google.com/mail/?${p.toString()}`;
}
