import "server-only";
import { Document, Page, Text, View, StyleSheet, Font, renderToBuffer } from "@react-pdf/renderer";

Font.registerHyphenationCallback((word) => [word]);
import type { QuoteBundle } from "./quote-data";
import { dateFr, eur, round2 } from "./format";
import type { ExcludedOption, Formula } from "./types";

// Les polices PDF standard ne gèrent pas les espaces fines insécables de fr-FR.
const clean = (s: string) => s.replace(/[  ]/g, " ");
const E = (n: number) => clean(eur(n));
const D = (d: string) => clean(dateFr(d));
const plural = (u: string, q: number) => (q > 1 && !u.endsWith("s") ? `${u}s` : u);

function QuotePdf({ data }: { data: QuoteBundle }) {
  const { quote: q, lines, client, settings: s } = data;
  const brand = s.brand_color ?? "#1F7A5C";
  const dark = s.brand_dark ?? "#0F1B2D";
  const formulas = (q.formulas ?? []) as Formula[];
  const excluded = (q.excluded_options ?? []) as ExcludedOption[];
  const deposit = round2((Number(q.total) * Number(q.deposit_pct)) / 100);

  const st = StyleSheet.create({
    page: { paddingVertical: 36, paddingLeft: 52, paddingRight: 40, fontSize: 9, fontFamily: "Helvetica", color: "#3f3f46" },
    bar: { position: "absolute", top: 0, left: 0, width: 10, height: "100%", backgroundColor: dark },
    barTop: { width: 10, height: 100, backgroundColor: brand },
    row: { flexDirection: "row" },
    label: { fontSize: 6.5, letterSpacing: 1.2, color: brand, fontFamily: "Helvetica-Bold", marginBottom: 5 },
    darkLabel: { fontSize: 6.5, letterSpacing: 1.2, color: dark, fontFamily: "Helvetica-Bold", marginBottom: 6 },
    strong: { fontFamily: "Helvetica-Bold", color: dark },
    muted: { color: "#71717a" },
  });

  return (
    <Document title={`Devis ${q.number}`} author={s.owner_name ?? undefined}>
      <Page size="A4" style={st.page}>
        <View style={st.bar} fixed><View style={st.barTop} /></View>

        <View style={[st.row, { justifyContent: "space-between" }]}>
          <View style={[st.row, { alignItems: "center" }]}>
            <View style={{ width: 30, height: 30, borderWidth: 1, borderColor: dark, alignItems: "center", justifyContent: "center", marginRight: 8 }}>
              <Text style={[st.strong, { fontSize: 10 }]}>{s.brand_initials}</Text>
            </View>
            <View><Text style={[st.strong, { fontSize: 11 }]}>{s.trade_name}</Text><Text style={st.muted}>{s.tagline}</Text></View>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={{ fontSize: 26, letterSpacing: 5, color: dark }}>DEVIS</Text>
            <Text style={[st.muted, { marginTop: 4 }]}>N° <Text style={{ fontFamily: "Helvetica-Bold", color: "#3f3f46" }}>{q.number}</Text> · {D(q.issue_date)}</Text>
            <Text style={[st.muted, { marginTop: 2 }]}>Valable jusqu&apos;au {D(q.valid_until)}</Text>
          </View>
        </View>
        <View style={{ borderBottomWidth: 1.5, borderColor: dark, marginVertical: 14 }} />

        <View style={st.row}>
          <View style={{ flex: 1 }}>
            <Text style={st.label}>PRESTATAIRE</Text>
            <Text style={[st.strong, { fontSize: 10, marginBottom: 2 }]}>{s.owner_name}</Text>
            <Text>{s.address}</Text><Text>SIRET {s.siret}</Text><Text>{s.email}</Text>{s.phone ? <Text>{s.phone}</Text> : null}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={st.label}>CLIENT</Text>
            {client ? (
              <>
                <Text style={[st.strong, { fontSize: 10, marginBottom: 2 }]}>{client.company ? `${client.company} — ${client.name}` : client.name}</Text>
                {client.address ? <Text>{client.address}</Text> : null}
                {client.siret ? <Text>SIRET {client.siret}</Text> : null}
                {client.email || client.phone ? <Text>{[client.email, client.phone].filter(Boolean).join(" · ")}</Text> : null}
              </>
            ) : <Text style={st.muted}>Client à renseigner</Text>}
          </View>
        </View>

        <Text style={{ marginTop: 14 }}><Text style={st.muted}>Objet  </Text>{q.title}</Text>

        <View style={[st.row, { marginTop: 12, borderBottomWidth: 1.5, borderColor: dark, paddingBottom: 4 }]}>
          <Text style={[st.muted, { width: 28, fontSize: 6.5, letterSpacing: 1 }]}>N°</Text>
          <Text style={[st.muted, { flex: 1, fontSize: 6.5, letterSpacing: 1 }]}>PRESTATION</Text>
          <Text style={[st.muted, { fontSize: 6.5, letterSpacing: 1 }]}>MONTANT HT</Text>
        </View>
        {lines.map((l, i) => (
          <View key={i} style={[st.row, { paddingVertical: 9, borderBottomWidth: 0.5, borderColor: "#e4e4e7" }]} wrap={false}>
            <Text style={{ width: 28, color: brand, fontFamily: "Helvetica-Bold", fontSize: 10 }}>{String(i + 1).padStart(2, "0")}</Text>
            <View style={{ flex: 1, paddingRight: 30 }}>
              <Text style={[st.strong, { fontSize: 10 }]}>{l.label}{l.quantity !== 1 ? <Text style={{ fontFamily: "Helvetica", color: "#71717a" }}> — {l.quantity} {plural(l.unit, l.quantity)} × {E(l.unit_price)}</Text> : null}</Text>
              {l.description ? <Text style={[st.muted, { marginTop: 3 }]}>{l.description}</Text> : null}
              {l.discount_pct > 0 ? <Text style={{ marginTop: 2, color: brand }}>Remise {l.discount_pct} % appliquée</Text> : null}
            </View>
            <Text style={[st.strong, { fontSize: 10 }]}>{E(Number(l.line_total ?? l.quantity * l.unit_price))}</Text>
          </View>
        ))}

        <View style={[st.row, { justifyContent: "space-between", alignItems: "flex-start", marginTop: 10 }]} wrap={false}>
          <View style={{ flex: 1 }}>
            {excluded.map((o, i) => <Text key={i} style={st.muted}>Option non incluse : {o.label} — <Text style={st.strong}>{E(o.price)} HT</Text></Text>)}
            <Text style={st.muted}>{s.vat_mention}</Text>
          </View>
          <View style={[st.row, { backgroundColor: dark, paddingVertical: 10, paddingHorizontal: 16, alignItems: "center" }]}>
            <Text style={{ color: "white", fontSize: 6.5, letterSpacing: 1.2, marginRight: 22 }}>TOTAL HT</Text>
            <Text style={{ color: "white", fontSize: 17 }}>{E(Number(q.total))}</Text>
          </View>
        </View>

        {formulas.length === 2 ? (
          <View style={{ marginTop: 18 }} wrap={false}>
            <Text style={st.darkLabel}>DEUX FORMULES AU CHOIX  <Text style={{ fontFamily: "Helvetica", color: "#a1a1aa" }}>· MÊME MISE EN PLACE</Text></Text>
            <View style={st.row}>
              {formulas.map((f, i) => (
                <View key={f.key} style={{ flex: 1, borderWidth: 0.8, borderColor: f.key === "B" ? brand : "#e4e4e7", backgroundColor: f.key === "B" ? "#eef6f2" : "white", padding: 10, marginLeft: i ? 10 : 0 }}>
                  <View style={[st.row, { justifyContent: "space-between" }]}>
                    <Text style={[st.strong, { fontSize: 10 }]}>{f.key} — {f.title}</Text>
                    <View style={{ width: 9, height: 9, borderWidth: 0.8, borderColor: dark, alignItems: "center", justifyContent: "center" }}>
                      {q.chosen_formula === f.key ? <Text style={{ fontSize: 7 }}>X</Text> : null}
                    </View>
                  </View>
                  <Text style={{ marginTop: 6 }}>
                    <Text style={[st.strong, { fontSize: 14 }]}>{E(f.price)}</Text><Text style={st.muted}> HT{f.monthly ? " puis " : ", une fois"}</Text>
                    {f.monthly ? <><Text style={[st.strong, { fontSize: 14 }]}>{E(f.monthly)}</Text><Text style={st.muted}> HT / mois</Text></> : null}
                  </Text>
                  <Text style={{ marginTop: 6 }}>{f.text}</Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        <View style={[st.row, { marginTop: 18 }]} wrap={false}>
          <View style={{ flex: 1, paddingRight: 16 }}>
            <Text style={st.darkLabel}>CONDITIONS</Text>
            {[
              ["Règlement", `${q.deposit_pct} % à la commande (${E(deposit)} HT), ${100 - Number(q.deposit_pct)} % à la livraison (${E(round2(Number(q.total) - deposit))} HT).`],
              ["Délai", q.delivery_text ?? s.default_delivery_text ?? ""],
              ["Paiement", `${q.payment_terms ?? s.payment_terms} ${s.late_penalty_text}`],
              ["À savoir", s.default_notes ?? ""],
            ].map(([k, v]) => (
              <View key={k} style={[st.row, { marginBottom: 5 }]}>
                <Text style={[st.muted, { width: 62 }]}>{k}</Text><Text style={{ flex: 1 }}>{v}</Text>
              </View>
            ))}
          </View>
          <View style={{ width: 170, borderWidth: 0.8, borderColor: dark, padding: 10, minHeight: 100 }}>
            <Text style={st.darkLabel}>BON POUR ACCORD</Text>
            {q.signed_at
              ? <Text>Signé électroniquement par {q.signed_by} le {D(q.signed_at)} — « Bon pour accord », formule {q.chosen_formula}.</Text>
              : <Text style={st.muted}>Date, signature et cachet du client, précédés de la mention « Bon pour accord ».</Text>}
          </View>
        </View>

        <View style={[st.row, { position: "absolute", bottom: 24, left: 52, right: 40, justifyContent: "space-between", borderTopWidth: 0.5, borderColor: "#e4e4e7", paddingTop: 6 }]} fixed>
          <Text style={{ color: "#a1a1aa", fontSize: 7.5 }}>{s.owner_name} · SIRET {s.siret}</Text>
          <Text style={{ color: "#a1a1aa", fontSize: 7.5 }} render={({ pageNumber, totalPages }) => `Devis ${q.number} · page ${pageNumber} / ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

export async function renderQuotePdf(data: QuoteBundle) {
  return renderToBuffer(<QuotePdf data={data} />);
}
