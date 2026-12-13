import { connect } from "void/ws";
import type { Client, Server } from "./protocol";
export function link(
  id: string,
  hello: () => Client,
  receive: (e: Server) => void,
  lost: () => void,
) {
  const create = () => connect("/rooms/[id]", { params: { id }, reconnect: false });
  let socket: ReturnType<typeof create>,
    open = false,
    stopped = false,
    delay = 1000,
    timer = 0,
    last = 0;
  function send(event: Client) {
    if (open) socket.send(event);
  }
  function restart() {
    if (stopped || timer) return;
    open = false;
    lost();
    socket.close();
    window.clearTimeout(timer);
    timer = window.setTimeout(start, delay);
    delay = Math.min(15000, delay * 2);
  }
  function start() {
    timer = 0;
    const current = (socket = create());
    last = Date.now();
    current.on("open", () => {
      if (current === socket) {
        open = true;
        send(hello());
      }
    });
    current.on("message", (event) => {
      if (current !== socket || !open) return;
      last = Date.now();
      delay = 1000;
      if (event.type === "ended") stop();
      receive(event);
    });
    current.on("close", () => {
      if (current === socket && !stopped) restart();
    });
  }
  function check() {
    if (Date.now() - last > 25000) {
      last = Date.now();
      restart();
    } else send({ type: "ping" });
  }
  const interval = setInterval(check, 10000);
  function wake() {
    if (!document.hidden) check();
  }
  document.addEventListener("visibilitychange", wake);
  function stop() {
    stopped = true;
    open = false;
    clearInterval(interval);
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", wake);
    socket.close();
  }
  start();
  return { send, stop };
}
