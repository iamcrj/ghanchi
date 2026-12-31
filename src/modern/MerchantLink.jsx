import { useContext } from "react";
import { Store } from "lucide-react";
import { MerchantNavigation } from "./context";

export default function MerchantLink({row}) {
  const open = useContext(MerchantNavigation);
  if (!row.merchant || !open) return null;
  return <button type="button" className="gx-merchant" onClick={()=>open(row.merchant)}>
    <Store size={16}/>Merchant profile
  </button>;
}
