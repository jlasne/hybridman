import { definePaywall } from "superwall/config";
import { shared } from "@/components/shared-config";

// Price test arm "control" (docs/paywall.md "Price test"). Same screen as every arm: only the products differ.
// Product ids must match the Superwall dashboard (iOS: App Store product id; Android: the Play subscription, base plan
// and offer as Superwall lists them). Placeholders until the store products exist; a push refuses unknown ids.
export default definePaywall({
  ...shared,
  name: "Hybridman Pro, control ($199 yearly, $29.99 monthly)",
  products: {
    yearly: { ios: "hybridman_pro_yearly", android: "hybridman_pro:yearly:sw-auto" },
    monthly: { ios: "hybridman_pro_monthly", android: "hybridman_pro:monthly:sw-auto" },
  },
});
