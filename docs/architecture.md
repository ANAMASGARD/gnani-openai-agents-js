# Architecture

The host supplies one copy of `@openai/agents` and Zod. OpenAI's Chat Completions
provider handles Evon. The `gnani-ai` SDK owns speech authentication, framing and transport.
A server composes these adapters in discrete turns. Each conversation owns its own session.
All entry points are built from the same TypeScript sources for ESM and CommonJS.
