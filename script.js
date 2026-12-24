// Djema Bunia, demo marketplace. The page object below keeps all state and rules. The page's
// own buttons and the assistant's actions call the same methods.
import { assess, phrases } from "./agent/negotiationCore.mjs";
import { LISTINGS, CATEGORIES } from "./data.js";

const CURRENCIES = ["USD"];
const LANGS = ["fr", "sw", "ln"];
const LANG_NAMES = { fr: "French", sw: "Swahili", ln: "Lingala" };

/** Holds the demo catalogue, the shortlist and the offers saved on this page. */
class Page {
  constructor() {
    this.version = 0;
    this.shortlist = [];
    this.offers = [];
    this.listeners = [];
  }

  /** Register a function called after every change, so the page can redraw. */
  onChange(fn) { this.listeners.push(fn); }

  bump() {
    this.version += 1;
    for (const fn of this.listeners) fn();
  }

  catalogIds() { return LISTINGS.map((l) => l.id); }
  find(id) { return LISTINGS.find((l) => l.id === id); }

  /** The whole page state as plain data. All listings are invented demo data. */
  getState() {
    return {
      version: this.version,
      notice: "All listings are invented demo data. Saving an offer here contacts no real seller.",
      listings: LISTINGS.map((l) => ({
        id: l.id, title: l.titre, category: l.categorie, askingPrice: l.prix, currency: l.devise, district: l.quartier,
        shortlisted: this.shortlist.includes(l.id),
      })),
      categories: CATEGORIES,
      shortlist: [...this.shortlist],
      offersSaved: this.offers.map((o) => ({ ...o })),
      supportedLanguages: LANGS.map((code) => ({ code, name: LANG_NAMES[code], verifiedBySpeaker: false })),
    };
  }

  /** Add a listing to the shortlist (the visitor can remove it on the page). */
  shortlistAdd(id) {
    if (!this.find(id)) return { ok: false, reason: "Unknown listing id." };
    if (this.shortlist.includes(id)) return { ok: false, reason: "That listing is already on the shortlist." };
    this.shortlist.push(id);
    this.bump();
    return { ok: true, version: this.version, shortlist: [...this.shortlist] };
  }

  shortlistRemove(id) {
    if (!this.shortlist.includes(id)) return { ok: false, reason: "That listing is not on the shortlist." };
    this.shortlist = this.shortlist.filter((x) => x !== id);
    this.bump();
    return { ok: true, version: this.version, shortlist: [...this.shortlist] };
  }

  /**
   * Read-only price advice for one listing, from the comparable listings in the same
   * category. Advice only: it contacts nobody and changes nothing.
   */
  assessPrice(id) {
    const l = this.find(id);
    if (!l) return { ok: false, reason: "Unknown listing id." };
    const result = assess({ asking: l.prix, currency: l.devise, listings: LISTINGS, categorie: l.categorie, excludeId: l.id });
    return { ok: true, listingId: id, title: l.titre, askingPrice: l.prix, currency: l.devise, advice: result };
  }

  /**
   * Read-only check that an offer could be saved. The confirmation dialog and sendOffer
   * both call it first.
   */
  checkOffer({ id, amount, lang }) {
    const l = this.find(id);
    if (!l) return { ok: false, reason: "Unknown listing id." };
    if (!Number.isFinite(amount) || amount <= 0) return { ok: false, reason: "The offer must be a positive number.", field: "amount" };
    if (amount > l.prix) return { ok: false, reason: `An offer above the asking price (${l.prix} ${l.devise}) makes no sense. Offer at most the asking price.`, field: "amount" };
    if (!LANGS.includes(lang)) return { ok: false, reason: "Language must be fr, sw or ln.", field: "lang" };
    if (this.offers.some((o) => o.listingId === id && o.amount === amount)) {
      return { ok: false, reason: "An offer of that amount is already saved for this listing." };
    }
    const adv = this.assessPrice(id).advice;
    const draft = adv.status === "ok"
      ? phrases(lang, { opening: amount, target: Math.min(l.prix, Math.max(amount, adv.advice.target)), currency: l.devise })
      : phrases(lang, { opening: amount, target: l.prix, currency: l.devise });
    return {
      ok: true, listing: { id: l.id, title: l.titre, askingPrice: l.prix, currency: l.devise, district: l.quartier },
      amount, currency: l.devise, language: LANG_NAMES[lang], message: draft.opening, speakerVerified: draft.verified,
      version: this.version,
    };
  }

  /**
   * Save an offer to the seller of a listing. It cannot be undone from the assistant.
   * In this demo, no real seller is contacted: the offer is kept on this page only.
   */
  sendOffer({ id, amount, lang }) {
    const check = this.checkOffer({ id, amount, lang });
    if (!check.ok) return check;
    const offer = {
      offerNumber: this.offers.length + 1, listingId: id, title: check.listing.title, amount, currency: check.currency,
      language: check.language, message: check.message, speakerVerified: check.speakerVerified, demo: true,
    };
    this.offers.push(offer);
    this.bump();
    return { ok: true, version: this.version, offer, note: "Demo: the offer is saved on this page. No real seller was contacted." };
  }
}

export class App {
  static page = new Page();
}

// ---- Page rendering (browser only). Node tests import this file without a document. ----
function el(tag, attrs = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v; else if (k.startsWith("on")) node.addEventListener(k.slice(2), v); else node.setAttribute(k, v);
  }
  for (const kid of kids) node.append(kid);
  return node;
}

function adviceText(res) {
  if (!res.ok) return res.reason;
  const a = res.advice;
  if (a.status !== "ok") return `Not enough similar listings (${a.n} found, ${a.minRequired} needed): no price verdict.`;
  const verdictWords = { bas: "below the usual range", dans_la_fourchette: "within the usual range", eleve: "above the usual range" };
  return `Asking price is ${verdictWords[a.verdict]} (${a.fair.low}–${a.fair.high} ${a.currency}, median ${a.fair.median}, from ${a.n} similar listings). Suggested opening offer ${a.advice.opening}, target ${a.advice.target}, never above ${a.advice.ceiling} ${a.currency}.`;
}

function render() {
  const grid = document.querySelector("#listings");
  const side = document.querySelector("#side");
  if (!grid || !side) return;
  const state = App.page.getState();
  grid.replaceChildren();
  for (const l of state.listings) {
    const out = el("p", { class: "advice", "aria-live": "polite" });
    const input = el("input", { type: "number", min: "1", step: "1", "aria-label": `Offer for ${l.title}`, placeholder: "Offer (USD)" });
    const lang = el("select", { "aria-label": "Message language" }, ...["fr", "sw", "ln"].map((c) => el("option", { value: c }, LANG_NAMES[c])));
    const card = el("article", { class: "card" },
      el("h3", {}, l.title),
      el("p", { class: "meta" }, `${CATEGORIES[l.category]} · ${l.district} · ${l.askingPrice} ${l.currency}`),
      el("div", { class: "row" },
        el("button", { type: "button", onclick: () => { out.textContent = adviceText(App.page.assessPrice(l.id)); } }, "Check price"),
        el("button", { type: "button", onclick: () => (l.shortlisted ? App.page.shortlistRemove(l.id) : App.page.shortlistAdd(l.id)) }, l.shortlisted ? "Remove from shortlist" : "Add to shortlist")),
      el("div", { class: "row" }, input, lang,
        el("button", { type: "button", class: "primary", onclick: () => {
          const res = App.page.sendOffer({ id: l.id, amount: Number(input.value), lang: lang.value });
          if (!res.ok) out.textContent = res.reason;
        } }, "Save offer")),
      out);
    grid.append(card);
  }
  side.replaceChildren(
    el("h2", {}, "Shortlist"),
    state.shortlist.length ? el("ul", {}, ...state.shortlist.map((id) => el("li", {}, App.page.find(id).titre))) : el("p", {}, "Nothing yet."),
    el("h2", {}, "Offers saved (demo)"),
    state.offersSaved.length
      ? el("ul", {}, ...state.offersSaved.map((o) => el("li", {}, `#${o.offerNumber} ${o.title}: ${o.amount} ${o.currency} (${o.language}). “${o.message}”${o.speakerVerified ? "" : " (wording not yet checked by a speaker)"}`)))
      : el("p", {}, "No offers yet. Nobody is contacted: this is a demo."));
}

if (typeof document !== "undefined") {
  App.page.onChange(render);
  render();
}
