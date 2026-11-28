import { Badge, type BadgeTone } from "@/components/ui/badge";
import type { EwsBand } from "@/lib/types";

const tone: Record<EwsBand, BadgeTone> = { STABLE: "ok", WATCHLIST: "watch", HIGH_STRESS: "stress" };
export function BandBadge({ band }: { band: EwsBand }) {
  return <Badge tone={tone[band]} data-testid="ews-band">{band.replace("_", " ")}</Badge>;
}
export const CATEGORY_LABEL: Record<string, string> = {
  OPERATING_REVENUE: "Operating revenue", SUPPLIER_COGS: "Supplier / COGS", PROPRIETOR_PERSONAL_DRAWING: "Personal drawing",
  CIRCULAR_SELF_TRANSFER: "Circular transfer", INFORMAL_EMI_OBLIGATION: "EMI obligation", STATUTORY_TAX_GST: "Tax / GST",
};
export const CATEGORY_TONE: Record<string, BadgeTone> = {
  OPERATING_REVENUE: "ok", SUPPLIER_COGS: "neutral", PROPRIETOR_PERSONAL_DRAWING: "watch", CIRCULAR_SELF_TRANSFER: "stress", INFORMAL_EMI_OBLIGATION: "watch", STATUTORY_TAX_GST: "neutral",
};
