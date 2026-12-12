const assert = require("node:assert/strict");
const sdk = require("gnani-openai-agents");
assert.equal(sdk.EVON_MODEL, "evon-v3.5");
assert.equal(new sdk.GnaniTTS({ apiKey: "offline" }).sampleRate, 24000);
assert.equal(typeof sdk.GnaniVoicePipeline, "function");
