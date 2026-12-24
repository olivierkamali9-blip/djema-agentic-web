import test from "node:test";
import assert from "node:assert/strict";
import { quantile, priceStats, convert, findComparables, assess, phrases, MIN_COMPARABLES } from "./negotiationCore.mjs";

const L = (id, titre, prix, devise = "USD", categorie = "telephones") => ({ id, titre, prix, devise, categorie });
const phones = [L(1,"Tecno Spark 10",80),L(2,"Tecno Spark 10 neuf",95),L(3,"Téléphone Tecno Spark",70),L(4,"Tecno Spark 10 occasion",60),
  L(5,"Tecno Spark 10",85),L(6,"Tecno Spark 10",75),L(7,"Itel A60",40),L(8,"Tecno Spark 10",90)];

test("quantile et statistiques", () => {
  assert.equal(quantile([1,2,3,4,5], 0.5), 3);
  const s = priceStats([10, 20, 30, 40]);
  assert.equal(s.n, 4); assert.equal(s.median, 25); assert.equal(s.min, 10); assert.equal(s.max, 40);
});
test("conversion de devises avec taux explicite", () => {
  assert.equal(convert(2800, "CDF", "USD"), 1);
  assert.throws(() => convert(1, "EUR", "USD"));
});
test("comparables : accents, mots-clés, exclusion de l'annonce courante", () => {
  const c = findComparables(phones, { query: "téléphone tecno spark", categorie: "telephones", excludeId: 1 });
  assert.ok(c.every((l) => l.id !== 1)); assert.ok(c.length >= 5);
  assert.equal(findComparables(phones, { query: "zzz" }).length, 0);
});
test("pas assez de comparables : aucun verdict", () => {
  const r = assess({ asking: 80, listings: phones.slice(0, 3), query: "tecno" });
  assert.equal(r.status, "insufficient"); assert.equal(r.minRequired, MIN_COMPARABLES);
});
test("prix élevé : offre d'ouverture < cible <= plafond < prix demandé", () => {
  const r = assess({ asking: 130, listings: phones, query: "tecno spark", categorie: "telephones" });
  assert.equal(r.status, "ok"); assert.equal(r.verdict, "eleve");
  const a = r.advice; assert.ok(a.opening <= a.target && a.target <= a.ceiling && a.ceiling < 130);
});
test("prix raisonnable : petite marge, jamais au-dessus du prix demandé", () => {
  const r = assess({ asking: 75, listings: phones, query: "tecno spark" });
  assert.equal(r.status, "ok"); assert.ok(r.advice.ceiling <= 75 && r.advice.opening < 75);
});
test("mélange de devises (CDF et USD) ramené à la devise du prix demandé", () => {
  const mix = phones.map((l, i) => i % 2 ? { ...l, prix: l.prix * 2800, devise: "CDF" } : l);
  const r = assess({ asking: 130, currency: "USD", listings: mix, query: "tecno spark" });
  assert.equal(r.status, "ok"); assert.ok(r.fair.median > 60 && r.fair.median < 100);
});
test("phrases : trois langues, montants insérés, marquées non vérifiées", () => {
  for (const lang of ["fr", "sw", "ln"]) {
    const p = phrases(lang, { opening: 60, target: 75, currency: "USD" });
    assert.equal(p.verified, false); assert.match(p.opening, /60/); assert.match(p.close, /75/);
  }
  assert.throws(() => phrases("xx", { opening: 1, target: 1, currency: "USD" }));
});
test("prix demandé invalide", () => { assert.throws(() => assess({ asking: 0, listings: phones })); });
