import assert from "node:assert/strict";
import { once } from "node:events";
import { WebSocketServer } from "ws";

export async function mockSpeech() {
  const server = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  await once(server, "listening");
  server.on("connection", (socket, request) => {
    const send = (event) => socket.send(JSON.stringify(event));
    assert.equal(request.headers["x-api-key-id"], "offline");
    if (request.url === "/stt/v3/stream") {
      send({ type: "connected", config: { language_code: "en-IN" } });
      let frames = 0;
      socket.on("message", (data, binary) => {
        if (binary) {
          assert.equal(data.length, 1024);
          frames++;
          return;
        }
        const message = JSON.parse(data.toString());
        if (message.type === "commit") {
          assert.equal(frames, 2);
          send({ type: "speech_start", utterance_id: "one" });
        } else if (message.type === "update_settings") {
          send({ type: "settings_updated", config: {} });
          setTimeout(
            () =>
              send({
                type: "transcript",
                segment_id: "unique",
                utterance_id: "one",
                text: "Tokyo",
                is_final: true,
              }),
            50,
          );
        }
      });
    } else {
      assert.equal(request.url, "/api/v1/tts");
      socket.on("message", (data) => {
        if (JSON.parse(data.toString()).text === "disconnect") socket.close(1011);
        else send({ type: "complete", data: { audio: "AQIDBA==" } });
      });
    }
  });
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    close() {
      for (const socket of server.clients) socket.terminate();
      server.close();
    },
  };
}
