// Registers this website's operations with the agent runtime. Each action wraps a method
// the page already uses, so the assistant and the page's own buttons share the same rules.
import { App } from "./script.js";

class SiteActions {
  /** Register every site action with the runtime. */
  static registerActions(actions) {
    actions.register(SiteActions.readStateAction());
    actions.register(SiteActions.assessPriceAction());
    actions.register(SiteActions.shortlistAddAction());
    actions.register(SiteActions.sendOfferAction());
  }

  static readStateAction() {
    return {
      name: "get_site_state",
      description: "Read the demo listings (id, title, category, asking price, district), the shortlist and the offers saved on this page. Call it before answering about listings, and again in each turn that needs it: the visitor can also use the page. All listings are invented demo data.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static assessPriceAction() {
    return {
      name: "assess_price",
      description: "Read-only price advice for one listing, computed from the other listings of the same category: usual price range, a verdict, a suggested opening offer, target and ceiling. It says when there are too few comparable listings and then gives no verdict. It contacts nobody and changes nothing. Use an id from website_get_site_state.",
      effect: "read",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["id"],
        properties: { id: { type: "string", enum: App.page.catalogIds(), description: "Listing id from website_get_site_state." } },
      },
      execute: (args) => App.page.assessPrice(args.id),
    };
  }

  static shortlistAddAction() {
    return {
      name: "shortlist_add",
      description: "Add one listing to the visible shortlist, only when the visitor asks. The visitor can remove it on the page. Use an id from website_get_site_state. Does not make an offer.",
      effect: "write",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["id"],
        properties: { id: { type: "string", enum: App.page.catalogIds(), description: "Listing id from website_get_site_state." } },
      },
      execute: (args) => App.page.shortlistAdd(args.id),
    };
  }

  static sendOfferAction() {
    return {
      name: "send_offer",
      description: "Save a price offer for one listing, with a ready-to-send message in French (fr), Swahili (sw) or Lingala (ln). Call it only after the visitor has said which listing, which amount in USD and which language, and after website_assess_price for that listing. The offer must not exceed the asking price. The visitor confirms in a dialog before it runs. In this demo no real seller is contacted.",
      effect: "irreversible",
      inputSchema: {
        type: "object", additionalProperties: false, required: ["id", "amount", "lang"],
        properties: {
          id: { type: "string", enum: App.page.catalogIds(), description: "Listing id from website_get_site_state." },
          amount: { type: "number", minimum: 1, description: "The offer in USD, as the visitor decided." },
          lang: { type: "string", enum: ["fr", "sw", "ln"], description: "Language of the message to the seller." },
        },
      },
      execute: (args) => App.page.sendOffer(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
