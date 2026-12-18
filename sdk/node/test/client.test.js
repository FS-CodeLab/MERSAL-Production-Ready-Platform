import test from "node:test";
import assert from "node:assert/strict";
import { MersalPartnerClient } from "../src/index.js";

test("normalizes base URL and signs a recipient verification request", async () => {
  let captured;
  const client = new MersalPartnerClient({
    baseUrl: "https://example.test/",
    clientId: "sandbox-client",
    secret: "sandbox-secret",
    fetchImpl: async (url, init) => {
      captured = { url, init };
      return { ok: true, json: async () => ({ verified: false }) };
    }
  });
  const result = await client.verifyRecipient("+970599000000");
  assert.equal(result.verified, false);
  assert.equal(captured.url, "https://example.test/recipients/verify");
  assert.ok(captured.init.headers["X-Mersal-Signature"]);
  assert.ok(captured.init.headers["Idempotency-Key"]);
});

test("money-moving SDK methods fail closed locally", () => {
  const client = new MersalPartnerClient({baseUrl:"https://example.test",clientId:"x",secret:"y"});
  assert.throws(() => client.createDeposit(), /disabled/i);
  assert.throws(() => client.createTransfer(), /disabled/i);
  assert.throws(() => client.createWithdrawal(), /disabled/i);
});
