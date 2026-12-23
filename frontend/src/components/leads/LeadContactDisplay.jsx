import { Smartphone, Phone } from "lucide-react";

export function extractDisplayContacts(lead) {
  if (!lead) return { mobile: "", telephone: "", hasBoth: false, hasAny: false };

  let mobile = String(lead.mobile_phone || "").trim();
  let telephone = String(lead.telephone || "").trim();
  const legacy = String(lead.phone || "").trim();

  if (mobile === "080000000000") mobile = "";
  if (telephone === "080000000000") telephone = "";

  if (!mobile && !telephone && legacy && legacy !== "080000000000") {
    if (/^0[1-79]/.test(legacy)) {
      telephone = legacy;
    } else {
      mobile = legacy;
    }
  }

  if (mobile && telephone && mobile === telephone) {
    telephone = "";
  }

  return {
    mobile,
    telephone,
    hasBoth: Boolean(mobile && telephone),
    hasAny: Boolean(mobile || telephone)
  };
}

export function formatLeadContactInline(lead) {
  const { mobile, telephone, hasBoth } = extractDisplayContacts(lead);
  if (hasBoth) return `HP: ${mobile} • Telp: ${telephone}`;
  if (mobile) return `HP: ${mobile}`;
  if (telephone) return `Telp: ${telephone}`;
  return "-";
}

export function resolveLeadCityLabel(lead) {
  if (!lead) return "";
  if (lead.city_label !== undefined) return lead.city_label || "";
  const rawCity = String(lead.city || "").trim();
  const branch = String(lead.branch || "").trim().toUpperCase();
  if (rawCity.toUpperCase() === "KOTA BANDUNG" && branch && branch !== "BANDUNG") {
    return "";
  }
  return rawCity;
}

export default function LeadContactCell({ lead, className = "" }) {
  const { mobile, telephone, hasAny } = extractDisplayContacts(lead);

  if (!hasAny) {
    return <span className={`text-xs text-slate-400 ${className}`}>-</span>;
  }

  return (
    <div className={`space-y-0.5 ${className}`} data-testid={`lead-contacts-${lead?.id || "row"}`}>
      {mobile && (
        <p className="flex items-center gap-1.5 text-xs font-medium text-slate-800 lp-num" data-testid="lead-contact-mobile">
          <Smartphone className="h-3.5 w-3.5 shrink-0 text-[#078D67]" />
          <span><span className="text-[10px] font-semibold uppercase text-slate-400 mr-1">HP</span>{mobile}</span>
        </p>
      )}
      {telephone && (
        <p className="flex items-center gap-1.5 text-xs font-medium text-slate-700 lp-num" data-testid="lead-contact-telephone">
          <Phone className="h-3.5 w-3.5 shrink-0 text-[#351080]" />
          <span><span className="text-[10px] font-semibold uppercase text-slate-400 mr-1">Telp</span>{telephone}</span>
        </p>
      )}
    </div>
  );
}
