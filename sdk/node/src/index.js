import { createHash, createHmac, randomUUID } from "node:crypto";

export class MersalApiError extends Error {
  constructor(message, status, code) { super(message); this.name = "MersalApiError"; this.status = status; this.code = code; }
}

export class MersalPartnerClient {
  constructor({ baseUrl, clientId, secret, fetchImpl = fetch }) {
    if (!baseUrl || !clientId || !secret) throw new Error("baseUrl, clientId and secret are required");
    this.baseUrl = baseUrl.replace(/\\/$/, "");
    this.clientId = clientId;
    this.secret = secret;
    this.fetch = fetchImpl;
  }

  async request(method, path, body, { idempotencyKey = randomUUID() } = {}) {
    const timestamp = String(Math.floor(Date.now() / 1000));
    const nonce = randomUUID();
    const rawBody = body === undefined ? "" : JSON.stringify(body);
    const bodyHash = createHash("sha256").update(rawBody).digest("hex");
    const canonical = [method.toUpperCase(), path, timestamp, nonce, bodyHash].join("\\n");
    const signature = createHmac("sha256", this.secret).update(canonical).digest("hex");
    const response = await this.fetch(this.baseUrl + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        "X-Mersal-Client-Id": this.clientId,
        "X-Mersal-Timestamp": timestamp,
        "X-Mersal-Nonce": nonce,
        "X-Mersal-Signature": signature,
        "Idempotency-Key": idempotencyKey
      },
      body: body === undefined ? undefined : rawBody
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new MersalApiError(data.error || "MERSAL API request failed", response.status, data.code);
    return data;
  }

  health() { return this.request("GET", "/health"); }
  verifyRecipient(phone) { return this.request("POST", "/recipients/verify", { phone }); }
  getBalance(walletId) { return this.request("GET", "/wallets/" + encodeURIComponent(walletId) + "/balance"); }
  getStatement(walletId) { return this.request("GET", "/wallets/" + encodeURIComponent(walletId) + "/statement"); }
  createDeposit() { throw new Error("Financial operations are disabled. Deposit creation is unavailable in this SDK build."); }
  createTransfer() { throw new Error("Financial operations are disabled. Transfer creation is unavailable in this SDK build."); }
  createWithdrawal() { throw new Error("Financial operations are disabled. Withdrawal creation is unavailable in this SDK build."); }
}
