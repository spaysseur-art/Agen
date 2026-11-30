export const eur = (n: number | null | undefined, decimals = 0) => {
  const v = Number(n ?? 0);
  return new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: decimals || (Number.isInteger(v) ? 0 : 2),
    maximumFractionDigits: 2,
  }).format(v);
};

export const dateFr = (d: string | Date | null | undefined, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "long", year: "numeric" }) =>
  d ? new Intl.DateTimeFormat("fr-FR", opts).format(new Date(d)) : "—";

export const dateTimeFr = (d: string | null | undefined) =>
  d ? new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(d)) : "—";

export const round2 = (n: number) => Math.round(n * 100) / 100;

export function slugify(s: string) {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}
