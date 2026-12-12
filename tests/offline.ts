delete process.env.GNANI_API_KEY;
delete process.env.OPENAI_API_KEY;
globalThis.fetch = async () => {
  throw new Error("Unexpected network request in offline tests");
};
