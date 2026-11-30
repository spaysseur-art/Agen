import "server-only";

export type Audit = {
  url: string; reachable: boolean; status?: number; https?: boolean; load_ms?: number;
  title?: string; description?: string; has_viewport?: boolean; h1?: string; generator?: string;
  copyright_year?: number; emails: string[]; phones: string[]; issues: string[]; summary: string;
};

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const BAD_EMAIL = /(\.png|\.jpg|\.jpeg|\.gif|\.webp|\.svg|example\.|sentry|wixpress|domain\.|@2x|votre|your)/i;

async function get(url: string, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  const start = Date.now();
  try {
    const res = await fetch(url, { signal: ctrl.signal, redirect: "follow", cache: "no-store", headers: { "User-Agent": "Mozilla/5.0 (compatible; ArthurPicaudAudit/1.0)" } });
    const html = (await res.text()).slice(0, 600_000);
    return { res, html, ms: Date.now() - start };
  } finally { clearTimeout(t); }
}

const pick = (html: string, re: RegExp) => (html.match(re)?.[1] ?? "").replace(/\s+/g, " ").trim();

function extractEmails(html: string) {
  const mailtos = [...html.matchAll(/mailto:([^"'?>\s]+)/gi)].map((m) => decodeURIComponent(m[1]));
  const raw = html.replace(/<[^>]+>/g, " ").match(EMAIL_RE) ?? [];
  return [...new Set([...mailtos, ...raw].map((e) => e.toLowerCase().trim()))].filter((e) => !BAD_EMAIL.test(e)).slice(0, 5);
}

export async function auditWebsite(input: string): Promise<Audit> {
  let url = input.trim();
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  const issues: string[] = [];
  try {
    const { res, html, ms } = await get(url);
    const finalUrl = res.url || url;
    const https = finalUrl.startsWith("https://");
    const title = pick(html, /<title[^>]*>([\s\S]*?)<\/title>/i);
    const description = pick(html, /<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i);
    const has_viewport = /<meta[^>]+name=["']viewport["']/i.test(html);
    const h1 = pick(html, /<h1[^>]*>([\s\S]*?)<\/h1>/i).replace(/<[^>]+>/g, "");
    const generator = pick(html, /<meta[^>]+name=["']generator["'][^>]+content=["']([^"']*)["']/i) ||
      (/wix\.com|wixstatic/i.test(html) ? "Wix" : /wp-content/i.test(html) ? "WordPress" : /jimdo/i.test(html) ? "Jimdo" : /pagesjaunes|solocal/i.test(html) ? "PagesJaunes/Solocal" : "");
    const years = [...html.matchAll(/(?:©|&copy;|copyright)\s*(?:\d{4}\s*[-–]\s*)?(20\d{2})/gi)].map((m) => Number(m[1]));
    const copyright_year = years.length ? Math.max(...years) : undefined;
    let emails = extractEmails(html);
    const phones = [...new Set((html.replace(/<[^>]+>/g, " ").match(/(?:\+33\s?|0)[1-9](?:[\s.-]?\d{2}){4}/g) ?? []).map((p) => p.replace(/[\s.-]/g, "")))].slice(0, 3);

    if (!emails.length) {
      for (const path of ["/contact", "/contact/", "/nous-contacter", "/mentions-legales"]) {
        try {
          const { html: h2, res: r2 } = await get(new URL(path, finalUrl).toString(), 8000);
          if (r2.ok) { emails = extractEmails(h2); if (emails.length) break; }
        } catch { /* ignore */ }
      }
    }

    if (!https) issues.push("Pas de HTTPS (le navigateur affiche « Non sécurisé »)");
    if (!has_viewport) issues.push("Site non adapté aux téléphones");
    if (ms > 4000) issues.push(`Chargement lent (${(ms / 1000).toFixed(1)} s)`);
    if (!description) issues.push("Pas de description pour Google");
    if (!title) issues.push("Pas de titre de page");
    if (copyright_year && copyright_year < new Date().getFullYear() - 2) issues.push(`Site pas mis à jour depuis ${copyright_year}`);
    if (/Wix|Jimdo|PagesJaunes/i.test(generator)) issues.push(`Site sur ${generator} (personnalisation et référencement limités)`);
    if (res.status >= 400) issues.push(`La page répond une erreur ${res.status}`);

    return {
      url: finalUrl, reachable: res.ok, status: res.status, https, load_ms: ms, title, description, has_viewport, h1, generator, copyright_year,
      emails, phones, issues,
      summary: issues.length ? issues.join(" ; ") : "Site correct, peu de points faibles évidents",
    };
  } catch (e) {
    return { url, reachable: false, emails: [], phones: [], issues: ["Site injoignable"], summary: `Site injoignable (${e instanceof Error ? e.message : "erreur"})` };
  }
}
