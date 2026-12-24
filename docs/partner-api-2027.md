# MERSAL Partner API — 2027

## Overview
Approved Mersal partner stores can create delivery orders from their own checkout and query order status. API credentials are issued by Mersal Admin and are shown once only.

**Base URL**
`https://gfuszjaetqnvytfcwkmu.supabase.co/functions/v1/mersal-partner-api`

**Authentication**
Send the key in the `x-mersal-api-key` header. Store the key only on your server (environment variable / secret manager). Never put it in browser JavaScript, mobile app bundles, HTML, or public repositories.

## Create a delivery order

`POST /` JSON:
```json
{
  "action": "create_order",
  "partner_reference": "SHOP-ORDER-10025",
  "request_title": "توصيل طلب متجر إلكتروني",
  "customer_phone": "+970599123456",
  "pickup_address": "عنوان المتجر المسجل لدى مِرسال",
  "delivery_address": "عنوان العميل بالتفصيل",
  "customer_note": "يرجى الاتصال قبل الوصول",
  "items": [
    { "name": "منتج 1", "unit_price": 25, "quantity": 2 }
  ]
}
```

The delivery zone and pickup address are taken from the approved merchant profile. The API calculates the delivery fee from the active Mersal zone price. `partner_reference` is unique per merchant and makes retries idempotent.

## Read order status

```json
{ "action": "get_order", "partner_reference": "SHOP-ORDER-10025" }
```

## Response
Successful responses include `id`, `order_number`, `status`, `total`, `delivery_fee`, and `notified_captains` (for new orders).

## Important
- Default rate limit: 60 requests per minute per key.
- Supported scopes: `orders:create`, `orders:read`.
- HTTP 401: missing/invalid key. HTTP 403: integration not approved or scope denied. HTTP 429: rate limit exceeded.
- Orders are dispatched to active, approved captains assigned to the partner merchant's delivery zone. If no captain is assigned, the order is created with `dispatch_status=no_captains` for admin follow-up.
- Payment collection is not processed by this API. Payment-provider settlement must use the separately approved payment integration.
- Rotate or revoke keys through Mersal support/admin; never share credentials with customers.
