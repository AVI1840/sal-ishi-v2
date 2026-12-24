import { Icon } from "./kit";

/** פותח את החייגן של הטלפון */
export function Dial({ phone, who }: { phone?: string; who?: string }) {
  if (!phone) return null;
  return <a className="btn line" href={`tel:${phone.replace(/[^\d+]/g, "")}`}><Icon n="Phone" s={18} />{who ? `חיוג ל${who}` : "חיוג"}</a>;
}
