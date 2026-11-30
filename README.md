# Arthur Picaud — Pilotage des agents

Interface de gestion de l'entreprise avec des agents IA (Next.js 16 + Supabase + API Claude).

## v1
- **Tableau de bord** : statut des agents, exécutions, erreurs, coûts IA, devis en cours.
- **Agents** : activer / pause / désactiver, mode Validation ↔ Autonome, modèle, budget mensuel, instructions, logs, exécutions, test.
- **Skills** : création (IA, manuelle, import .md), attribution aux agents, versions + restauration, test avec / sans, export .md.
- **Devis** : brief → agent Devis → agent Vérificateur (corrections sûres + avis périmètre/rentabilité) → validation → PDF + lien client avec signature « Bon pour accord » (formule A/B).
- **À valider** + notifications.

## Variables d'environnement (Vercel → Settings → Environment Variables)
Voir `.env.example`. `SUPABASE_SECRET_KEY` et `ANTHROPIC_API_KEY` ne doivent jamais être exposées côté client.

## Supabase
- Auth → URL Configuration : Site URL = l'URL Vercel, Redirect URLs = `https://<url>/auth/callback`.
- Seul l'email présent dans la table `app_owner` accède aux données (RLS).

## Dev local
```
npm install
cp .env.example .env.local   # puis compléter
npm run dev
```
