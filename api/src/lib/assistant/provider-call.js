"use strict";
// H7-3b (docs/enterprise-assistant-route-h73.md §13; owner decision H7-ق4) — the student assistant's ONE provider call, through the
// platform's existing AI client (quality-fix-ai-client.js: the provider, its key and model settings that the platform's AI features
// already use, with the SDK's own retries disabled). No new provider, SDK or service. This module is the only assistant module that
// reaches a provider; the route calls it last, after every check and the cost reservation, and tests replace it with a substitute.
//
// The request: the fixed instructions, ONE data message (ask-prompt.js), an output-token ceiling, a strict JSON schema, and no storing
// of the exchange on the provider's side (store: false). The answer: the parsed object and the provider's reported token usage (null
// when it reports none — the route then keeps the full reservation charged).
const { createClient, parseJsonObjectText } = require("../quality-fix-ai-client");

const PROVIDER_TIMEOUT_MS = 20000;
const isCount = v => Number.isSafeInteger(v) && v >= 0;

/**
 * request { instructions, input, schema, schemaName, maxOutputTokens, timeoutMs? }
 * deps    { createClient }   test seam only
 * → { result, usage: { inputTokens, outputTokens } | null }. Rejects on any provider failure or an unparsable answer.
 */
async function callAssistantProvider(request, deps = {}) {
  const { client, model } = await (deps.createClient || createClient)();
  const response = await client.responses.create({
    model,
    store: false,
    instructions: request.instructions,
    input: [{ role: "user", content: [{ type: "input_text", text: request.input }] }],
    max_output_tokens: request.maxOutputTokens,
    text: { format: { type: "json_schema", name: request.schemaName, strict: true, schema: request.schema } }
  }, { timeout: request.timeoutMs || PROVIDER_TIMEOUT_MS });
  if (!response || !response.output_text) throw new Error("The provider returned no text.");
  const u = response.usage;
  const usage = u && isCount(u.input_tokens) && isCount(u.output_tokens) ? { inputTokens: u.input_tokens, outputTokens: u.output_tokens } : null;
  return { result: parseJsonObjectText(response.output_text), usage };
}

module.exports = { PROVIDER_TIMEOUT_MS, callAssistantProvider };
