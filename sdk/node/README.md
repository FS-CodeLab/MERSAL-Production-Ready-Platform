# @mersal/partner-sdk (Node.js)

Node.js 20+ SDK for the MERSAL partner API contract. Keep the client secret on a trusted server only.

```js
import { MersalPartnerClient } from "@mersal/partner-sdk";

const client = new MersalPartnerClient({
  baseUrl: process.env.MERSAL_PARTNER_API_URL,
  clientId: process.env.MERSAL_PARTNER_CLIENT_ID,
  secret: process.env.MERSAL_PARTNER_CLIENT_SECRET
});

const health = await client.health();
const recipient = await client.verifyRecipient("+970599000000");
```

Money-moving methods deliberately throw locally in this sandbox SDK. The server must independently enforce disabled operations; never rely on SDK-side checks as the security boundary.

Amounts are integer agorot (amount_minor), not floating-point ILS. Example: 1250 = ₪12.50.
