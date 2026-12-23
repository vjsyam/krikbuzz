import ws from "k6/ws";
import { check } from "k6";
import { Trend, Counter } from "k6/metrics";

/**
 * M3 Verification: 50 concurrent WebSocket clients subscribed to /ws?matchId=demo&since=0
 * Run with: k6 run tests/load/ws-50-clients.js
 * Optionally override: WS_URL=ws://localhost:8080/ws k6 run tests/load/ws-50-clients.js
 */
const deliveryLatencyMs = new Trend("ball_delivery_latency_ms");
const ballsReceived = new Counter("balls_received");
const outOfOrderErrors = new Counter("out_of_order_errors");

export const options = {
  vus: 50,
  duration: "30s",
  thresholds: {
    ball_delivery_latency_ms: ["p(95)<1000"],
    out_of_order_errors: ["count==0"],
  },
};

const WS_URL = __ENV.WS_URL || "ws://localhost:8080/ws?matchId=demo&since=0";

export default function () {
  let lastSeq = 0;

  const res = ws.connect(WS_URL, {}, function (socket) {
    socket.on("message", (raw) => {
      const msg = JSON.parse(raw);
      if (msg.type === "ball") {
        ballsReceived.add(1);
        if (msg.seq <= lastSeq) {
          outOfOrderErrors.add(1);
        }
        lastSeq = msg.seq;

        if (msg.createdAt) {
          const lag = Date.now() - new Date(msg.createdAt).getTime();
          if (lag >= 0 && lag < 60000) {
            deliveryLatencyMs.add(lag);
          }
        }
      }
    });

    socket.setTimeout(() => {
      socket.close();
    }, 25000);
  });

  check(res, { "WebSocket upgraded (101)": (r) => r && r.status === 101 });
}
