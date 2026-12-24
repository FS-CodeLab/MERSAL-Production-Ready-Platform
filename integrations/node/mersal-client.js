const MERSAL_URL = process.env.MERSAL_PARTNER_API_URL || "https://gfuszjaetqnvytfcwkmu.supabase.co/functions/v1/mersal-partner-api";
const API_KEY = process.env.MERSAL_PARTNER_API_KEY;

async function callMersal(payload) {
  if (!API_KEY) throw new Error("MERSAL_PARTNER_API_KEY is not configured");
  const response = await fetch(MERSAL_URL, {
    method: "POST",
    headers: { "content-type": "application/json", "x-mersal-api-key": API_KEY },
    body: JSON.stringify(payload)
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Mersal API request failed");
  return result.data;
}

export function createMersalDeliveryOrder(order) {
  return callMersal({
    action: "create_order",
    partner_reference: String(order.reference),
    request_title: order.title || "توصيل طلب متجر إلكتروني",
    customer_phone: order.customerPhone,
    delivery_address: order.deliveryAddress,
    customer_note: order.note || "",
    items: (order.items || []).map(item => ({
      name: item.name, unit_price: Number(item.price), quantity: Number(item.quantity)
    }))
  });
}

export function getMersalOrder(reference) {
  return callMersal({ action: "get_order", partner_reference: String(reference) });
}
