// Djema — cœur de calcul de la négociation de prix (lecture seule, sans réseau, sans dépendance).
// Les règles sont volontairement simples et explicables : l'assistant CONSEILLE, il ne contacte personne.
export const MIN_COMPARABLES = 5;
export const DEFAULT_STEPS = { USD: 1, CDF: 500 };
// Taux de DÉMONSTRATION uniquement (1 USD = 2800 CDF) : à remplacer par un taux saisi par l'utilisateur.
export const DEMO_RATES = { USD: 1, CDF: 1 / 2800 };

const norm = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const tokens = (s) => norm(s).split(/[^a-z0-9]+/).filter((t) => t.length > 1);

export function quantile(sorted, q) {
  if (!sorted.length) return NaN;
  const pos = (sorted.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export function priceStats(prices) {
  const s = prices.filter(Number.isFinite).sort((a, b) => a - b);
  return { n: s.length, min: s[0], q1: quantile(s, 0.25), median: quantile(s, 0.5), q3: quantile(s, 0.75), max: s[s.length - 1] };
}

export function convert(amount, from, to, rates = DEMO_RATES) {
  if (!(from in rates) || !(to in rates)) throw new Error(`Devise inconnue : ${from} ou ${to}`);
  return (amount * rates[from]) / rates[to];
}

export function findComparables(listings, { query = "", categorie, excludeId } = {}) {
  const qt = tokens(query);
  return listings.filter((l) => {
    if (excludeId != null && l.id === excludeId) return false;
    if (categorie && l.categorie !== categorie) return false;
    if (!Number.isFinite(l.prix) || l.prix <= 0) return false;
    if (!qt.length) return true;
    const lt = new Set(tokens(l.titre));
    return qt.some((t) => lt.has(t));
  });
}

const roundTo = (x, step) => Math.max(step, Math.round(x / step) * step);

export function assess({ asking, currency = "USD", listings, query, categorie, excludeId, rates = DEMO_RATES, steps = DEFAULT_STEPS }) {
  if (!(asking > 0)) throw new Error("Le prix demandé doit être positif.");
  const comps = findComparables(listings, { query, categorie, excludeId });
  const prices = comps.map((l) => convert(l.prix, l.devise || "USD", currency, rates));
  const stats = priceStats(prices);
  const notes = [];
  if (stats.n < MIN_COMPARABLES) {
    return { status: "insufficient", n: stats.n, minRequired: MIN_COMPARABLES, currency,
      message: `Pas assez d'annonces comparables (${stats.n} sur ${MIN_COMPARABLES} nécessaires) : aucun verdict de prix.`, notes };
  }
  const step = steps[currency] || 1;
  const fair = { low: roundTo(stats.q1, step), median: roundTo(stats.median, step), high: roundTo(stats.q3, step) };
  let verdict = asking < fair.low ? "bas" : asking <= fair.high ? "dans_la_fourchette" : "eleve";
  let opening, target, ceiling;
  if (asking <= fair.median) {            // déjà raisonnable : négocier peu
    opening = roundTo(asking * 0.9, step); target = roundTo(asking * 0.95, step); ceiling = asking;
    notes.push("Le prix demandé est au plus égal au prix médian : marge de baisse limitée.");
  } else {
    opening = Math.min(asking, roundTo(stats.q1 * 0.95, step)); target = fair.median; ceiling = Math.min(asking, fair.high);
  }
  opening = Math.min(opening, target); target = Math.min(target, ceiling);
  if (stats.n < 10) notes.push("Peu d'annonces comparables : fourchette indicative.");
  return { status: "ok", currency, n: stats.n, verdict, fair, advice: { opening, target, ceiling, walkAway: ceiling }, notes };
}

// Phrases à FAIRE VÉRIFIER par un locuteur avant toute publication (verified: false).
const PHRASES = {
  fr: { opening: "Bonjour, votre prix est un peu élevé pour cet article. Je peux vous proposer {opening} {cur}.", close: "Si vous acceptez {target} {cur}, je prends maintenant." },
  sw: { opening: "Habari. Bei hii ni kubwa kidogo. Naweza kulipa {opening} {cur}?", close: "Ukikubali {target} {cur}, nachukua sasa." },
  ln: { opening: "Mbote. Ntalo ezali makasi moke. Nakoki kofuta {opening} {cur}.", close: "Soki ondimi {target} {cur}, nakozwa sikoyo." },
};
export function phrases(lang, { opening, target, currency }) {
  const p = PHRASES[lang]; if (!p) throw new Error(`Langue non prise en charge : ${lang}`);
  const fill = (t) => t.replace("{opening}", opening).replace("{target}", target).replace("{cur}", currency);
  return { lang, verified: false, opening: fill(p.opening), close: fill(p.close) };
}
