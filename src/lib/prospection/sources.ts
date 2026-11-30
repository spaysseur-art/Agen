import "server-only";

export type Candidate = {
  company: string; source: "sirene" | "osm"; source_ref: string;
  siren?: string; siret?: string; naf?: string; activity?: string; legal_form?: string; created_year?: number; employees?: string;
  contact_name?: string; contact_role?: string; email?: string; phone?: string; website?: string;
  address?: string; postal_code?: string; city?: string; department?: string; lat?: number; lon?: number;
};

const UA = { "User-Agent": "ArthurPicaud-Agents/1.0 (prospection B2B; contact arthur.picaud05@gmail.com)" };

async function fetchJson(url: string, init?: RequestInit, timeoutMs = 20000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, headers: { ...UA, ...(init?.headers ?? {}) }, signal: ctrl.signal, cache: "no-store" });
    if (!res.ok) throw new Error(`${new URL(url).hostname} a répondu ${res.status}`);
    return await res.json();
  } finally { clearTimeout(t); }
}

/* ---------- Annuaire officiel des entreprises (API Recherche d'entreprises, gratuite) ---------- */
export async function searchSirene(opts: { query?: string; department: string; naf?: string; page?: number; perPage?: number }) {
  const p = new URLSearchParams({ departement: opts.department, etat_administratif: "A", per_page: String(opts.perPage ?? 20), page: String(opts.page ?? 1) });
  if (opts.query && opts.query.length >= 3) p.set("q", opts.query);
  if (opts.naf) p.set("activite_principale", opts.naf);
  const data = await fetchJson(`https://recherche-entreprises.api.gouv.fr/search?${p}`);
  const results: any[] = data.results ?? [];
  return {
    total: Number(data.total_results ?? results.length),
    candidates: results.map((r): Candidate => {
      const s = r.siege ?? {};
      const dir = (r.dirigeants ?? []).find((d: any) => d.type_dirigeant === "personne physique") ?? null;
      return {
        company: r.nom_complet || r.nom_raison_sociale || "Sans nom",
        source: "sirene", source_ref: s.siret ?? r.siren,
        siren: r.siren, siret: s.siret, naf: r.activite_principale ?? s.activite_principale,
        legal_form: r.nature_juridique, created_year: r.date_creation ? Number(String(r.date_creation).slice(0, 4)) : undefined,
        employees: r.tranche_effectif_salarie ?? undefined,
        contact_name: dir ? [dir.prenoms, dir.nom].filter(Boolean).join(" ") : undefined, contact_role: dir?.qualite,
        address: s.adresse, postal_code: s.code_postal, city: s.libelle_commune, department: s.departement ?? opts.department,
        lat: s.latitude ? Number(s.latitude) : undefined, lon: s.longitude ? Number(s.longitude) : undefined,
      };
    }),
  };
}

/* ---------- OpenStreetMap (Overpass, gratuit) ---------- */
export const OSM_SECTORS: Record<string, string[]> = {
  restaurant: ['amenity=restaurant'], bar: ['amenity=bar', 'amenity=pub'], cafe: ['amenity=cafe'],
  boulangerie: ['shop=bakery'], patisserie: ['shop=pastry'], boucherie: ['shop=butcher'],
  coiffeur: ['shop=hairdresser'], beaute: ['shop=beauty'], fleuriste: ['shop=florist'],
  vetements: ['shop=clothes'], boutique: ['shop=clothes', 'shop=gift', 'shop=shoes'],
  hotel: ['tourism=hotel', 'tourism=guest_house'], camping: ['tourism=camp_site'], gite: ['tourism=chalet', 'tourism=guest_house'],
  garage: ['shop=car_repair'], plombier: ['craft=plumber'], electricien: ['craft=electrician'], menuisier: ['craft=carpenter'],
  artisan: ['craft'], immobilier: ['office=estate_agent'], avocat: ['office=lawyer'], comptable: ['office=accountant'],
  architecte: ['office=architect'], kine: ['healthcare=physiotherapist'], opticien: ['shop=optician'], caviste: ['shop=wine'],
  epicerie: ['shop=convenience', 'shop=deli'], librairie: ['shop=books'], sport: ['leisure=fitness_centre', 'shop=sports'],
};

const DEPT_ISO: Record<string, string> = { "22": "FR-22", "29": "FR-29", "35": "FR-35", "56": "FR-56" };

function norm(s: string) { return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim(); }

export function osmTagsFor(sector: string): string[] {
  const k = norm(sector).replace(/s$/, "");
  if (OSM_SECTORS[k]) return OSM_SECTORS[k];
  const hit = Object.keys(OSM_SECTORS).find((key) => k.includes(key) || key.includes(k));
  if (hit) return OSM_SECTORS[hit];
  if (sector.includes("=")) return [sector];
  return [];
}

export async function searchOsm(opts: { sector: string; department: string; limit?: number; onlyWithContact?: boolean }) {
  const tags = osmTagsFor(opts.sector);
  if (!tags.length) return { candidates: [] as Candidate[], note: `Secteur « ${opts.sector} » non reconnu pour OpenStreetMap` };
  const iso = DEPT_ISO[opts.department] ?? `FR-${opts.department}`;
  const sel = tags.map((t) => { const [k, v] = t.split("="); return v ? `nwr["${k}"="${v}"]["name"](area.a);` : `nwr["${k}"]["name"](area.a);`; }).join("");
  const q = `[out:json][timeout:25];area["ISO3166-2"="${iso}"]->.a;(${sel});out center ${Math.min(opts.limit ?? 60, 200)};`;
  const data = await fetchJson("https://overpass-api.de/api/interpreter", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: `data=${encodeURIComponent(q)}`,
  }, 30000);
  let candidates: Candidate[] = (data.elements ?? []).map((e: any): Candidate => {
    const t = e.tags ?? {};
    const street = [t["addr:housenumber"], t["addr:street"]].filter(Boolean).join(" ");
    return {
      company: t.name, source: "osm", source_ref: `${e.type}/${e.id}`,
      activity: tags.join(", "),
      email: t.email ?? t["contact:email"], phone: t.phone ?? t["contact:phone"],
      website: t.website ?? t["contact:website"] ?? t.url,
      address: [street, t["addr:postcode"], t["addr:city"]].filter(Boolean).join(", ") || undefined,
      postal_code: t["addr:postcode"], city: t["addr:city"], department: opts.department,
      lat: e.lat ?? e.center?.lat, lon: e.lon ?? e.center?.lon,
    };
  });
  if (opts.onlyWithContact) candidates = candidates.filter((c) => c.email || c.website || c.phone);
  return { candidates };
}
