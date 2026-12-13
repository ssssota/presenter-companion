import { defineRoom } from "void/ws";
import { client, server, secret } from "../../src/protocol";
interface Session {
  host: string;
  pc?: string;
  phone?: string;
  resume?: string;
  invite?: string;
  until: number;
  expires: number;
  offline?: number;
  pending?: { id: string; ticket: string; code: string; resume: string };
}
async function digest(value: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return btoa(String.fromCharCode(...new Uint8Array(hash)));
}
const minute = 60000;
export default defineRoom({
  messages: { client, server },
  onBeforeConnect({ request, params }) {
    if (
      request.headers.get("Origin") !== new URL(request.url).origin ||
      !/^[a-f0-9]{32}$/.test(params.id)
    )
      return new Response(null, { status: 403 });
  },
  async onMessage({ storage, room, connection: c }, e) {
    const now = Date.now();
    const rate = c.state as { second: number; count: number } | undefined;
    const second = Math.floor(now / 1000);
    const count = rate?.second === second ? rate.count + 1 : 1;
    if (count > 40) return c.close(4008, "rate");
    c.setState({ second, count });
    const token = "token" in e ? await digest(e.token) : "";
    const resume = e.type === "join" ? await digest(e.resume) : "";
    let s: Session | undefined = await storage.get("session");
    const peer = (id?: string) => (id ? room.getConnection(id) : undefined);
    const deny = async () => {
      await c.send({ type: "ended" });
      c.close(4003, "expired");
    };
    if (!s) {
      if (e.type !== "host") return deny();
      s = { host: token, expires: now + 480 * minute, until: 0 };
    }
    const host = peer(s.pc),
      mobile = peer(s.phone),
      waiting = peer(s.pending?.id);
    const end = async () => {
      await storage.put("session", { host: "", expires: 0, until: 0 });
      for (const socket of room.getConnections()) {
        await socket.send({ type: "ended" });
        socket.close(4003, "ended");
      }
    };
    if (now >= s.expires || (s.offline && now - s.offline >= 5 * minute)) return end();
    const save = () => storage.put("session", s);
    const paired = async () => {
      await save();
      await peer(s.phone)?.send({ type: s.pc ? "paired" : "left" });
      await peer(s.pc)?.send({ type: "paired" });
    };
    if (e.type === "host" && s.host === token) {
      if (host && host.id !== c.id) host.close();
      s.pc = c.id;
      s.offline = undefined;
      await save();
      await c.send({ type: "ready" });
      if (mobile) await c.send({ type: "paired" });
      else if (waiting && s.pending)
        await c.send({ type: "pending", ticket: s.pending.ticket, code: s.pending.code });
      return;
    }
    if (e.type === "resume" && token === s.resume) {
      if (mobile && mobile.id !== c.id) mobile.close();
      s.phone = c.id;
      return paired();
    }
    if (e.type === "join" && host && s.invite === token && now < s.until && !waiting) {
      const ticket = secret(),
        code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, "0");
      s.pending = { ticket, id: c.id, code, resume };
      await save();
      await c.send({ type: "pending", ticket, code });
      return host.send({ type: "pending", ticket, code });
    }
    if (e.type === "ping" && [s.pc, s.phone, s.pending?.id].includes(c.id)) {
      if (s.invite && now >= s.until) {
        s.invite = undefined;
        s.pending = undefined;
        await save();
        await waiting?.send({ type: "ended" });
        waiting?.close();
        await host?.send({ type: "expired" });
      }
      return c.send({ type: "pong" });
    }
    if (c.id === s.pc) {
      if (e.type === "end") return end();
      if (e.type === "invite") {
        s.invite = token;
        s.until = now + 5 * minute;
        s.pending = undefined;
        s.resume = undefined;
        s.phone = undefined;
        await save();
        for (const socket of [waiting, mobile]) {
          await socket?.send({ type: "ended" });
          socket?.close();
        }
        return c.send({ type: "invited" });
      }
      if (e.type === "approve") {
        if (!waiting || s.pending?.ticket !== e.ticket || now >= s.until)
          return c.send({ type: "expired" });
        s.phone = waiting.id;
        s.resume = s.pending.resume;
        s.pending = undefined;
        s.invite = undefined;
        return paired();
      }
      if (e.type === "state" || e.type === "preview") return mobile?.send(e);
    }
    if (c.id === s.phone && (e.type === "move" || e.type === "sync")) {
      if (!host) return c.send({ type: "left" });
      return host.send(e);
    }
    return deny();
  },
  async onClose({ connection, storage, room }) {
    const s: Session | undefined = await storage.get("session");
    if (!s) return;
    let other: string | undefined;
    if (s.pc === connection.id) {
      s.pc = undefined;
      s.offline = Date.now();
      other = s.phone;
    } else if (s.phone === connection.id) {
      s.phone = undefined;
      other = s.pc;
    } else if (s.pending?.id === connection.id) {
      s.pending = undefined;
      other = s.pc;
    } else return;
    await storage.put("session", s);
    if (other) await room.getConnection(other)?.send({ type: "left" });
  },
});
