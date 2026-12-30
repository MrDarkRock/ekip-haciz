// Star network: guests talk to the host only. The first handshake uses the free PeerJS server,
// afterwards everything flows directly between the players (WebRTC). "local" mode links tabs of one browser for testing.
const PRE = 'ekip-haciz-1-';
const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }, { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' }] };
const LOCAL = new URLSearchParams(location.search).has('local');

export class Net {
  constructor(on) { this.on = on; this.links = new Map(); this.host = false; this.id = 0; this.bytes = 0; this.next = 2; addEventListener('pagehide', () => this.close()); }
  async open(id) {
    if (LOCAL) { this.bc = new BroadcastChannel('ekip-haciz'); this.me = id || PRE + 'g' + Math.random().toString(36).slice(2); this.bc.onmessage = e => this.local(e.data); return; }
    if (!window.Peer) throw Object.assign(new Error('offline'), { type: 'offline' });
    const p = this.peer = new window.Peer(id, { debug: 0, config: ICE });
    await new Promise((ok, no) => { const t = setTimeout(() => no(Object.assign(new Error('timeout'), { type: 'timeout' })), 15000); p.on('open', () => { clearTimeout(t); ok(); }); p.on('error', e => { clearTimeout(t); no(e); this.on.error?.(e.type); }); });
    p.on('disconnected', () => setTimeout(() => { if (!p.destroyed && p.disconnected) try { p.reconnect(); } catch { } }, 2000));
    p.on('call', c => this.on.call?.(c)); this.me = p.id;
  }
  async startHost(code) {
    this.host = true; this.id = 1; await this.open(PRE + code);
    if (!LOCAL) this.peer.on('connection', c => { c.on('open', () => this.attach(c, c.label, c.peer)); });
    this.beat = setInterval(() => { for (const [i, l] of this.links) { if (performance.now() - l.at > 15000) this.drop(i); } }, 2000);
  }
  attach(c, label, peer) { // two channels per guest: r reliable, u quick
    let l = [...this.links.values()].find(l => l.peer === peer); if (!l) { l = { id: this.next++, peer, at: performance.now() }; this.links.set(l.id, l); }
    l[label] = c; const id = l.id; c.on('data', d => { l.at = performance.now(); this.on.data(id, d, label); }); const gone = () => this.drop(id); c.on('close', gone); c.on('error', gone);
    if (l.r && l.u && !l.ok) { l.ok = true; this.on.join(id, peer); }
  }
  async join(code) {
    await this.open(); const to = PRE + code;
    if (LOCAL) { this.links.set(1, { id: 1, peer: to, at: 0 }); this.bc.postMessage({ to, from: this.me, t: 'hi' }); return new Promise((ok, no) => { this.hi = ok; setTimeout(() => no({ type: 'peer-unavailable' }), 4000); }); }
    const l = { id: 1, peer: to, at: performance.now() }; this.links.set(1, l);
    await new Promise((ok, no) => {
      const t = setTimeout(() => no({ type: 'timeout' }), 20000); this.peer.on('error', e => { clearTimeout(t); no(e); }); let n = 0;
      for (const label of ['r', 'u']) { const c = this.peer.connect(to, { label, reliable: label === 'r', serialization: 'raw' }); c.on('open', () => { l[label] = c; if (++n === 2) { clearTimeout(t); ok(); } }); c.on('data', d => { l.at = performance.now(); this.on.data(1, d, label); }); const gone = () => { if (this.links.delete(1)) this.on.leave(1); }; c.on('close', gone); c.on('error', gone); }
    });
    this.beat = setInterval(() => { if (this.links.has(1) && performance.now() - l.at > 15000) { this.links.delete(1); this.on.leave(1); } }, 2000);
  }
  local(m) {
    if (m.to !== this.me) return; if (m.t === 'hi') { const id = this.next++; this.links.set(id, { id, peer: m.from }); this.bc.postMessage({ to: m.from, t: 'ok' }); this.on.join(id, m.from); return; } if (m.t === 'ok') { this.hi?.(); return; }
    const l = [...this.links.values()].find(l => l.peer === m.from); if (!l) return; if (m.t === 'x') { this.links.delete(l.id); this.on.leave(l.id); return; } this.on.data(l.id, m.d, m.t);
  }
  send(id, d, quick) {
    const l = this.links.get(id); if (!l) return; this.bytes += d.byteLength || d.length;
    if (LOCAL) { this.bc.postMessage({ to: l.peer, from: this.me, t: quick ? 'u' : 'r', d }); return; }
    const c = quick ? l.u : l.r; if (!c?.open || (quick && (c.dataChannel?.bufferedAmount || 0) > 48000)) return; c.send(d);
  }
  all(d, quick, except) { for (const id of this.links.keys()) if (id !== except) this.send(id, d, quick); }
  drop(id) { const l = this.links.get(id); if (!l) return; this.links.delete(id); try { l.r?.close(); l.u?.close(); } catch { } if (l.ok) this.on.leave(id); }
  close() { clearInterval(this.beat); if (LOCAL && this.bc) { for (const l of this.links.values()) this.bc.postMessage({ to: l.peer, from: this.me, t: 'x' }); this.bc.close(); this.bc = null; } this.links.clear(); const p = this.peer; this.peer = null; p?.destroy(); }
}
export const roomCode = () => { const a = 'ABCDEFGHJKLMNPRSTUVYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += a[Math.random() * a.length | 0]; return s; };

// Browsers freeze hidden tabs. A worker keeps the host's world running while they switch tabs.
export function ticker(fn) {
  let last = 0; const loop = t => { requestAnimationFrame(loop); last = performance.now(); fn(t); }; requestAnimationFrame(loop);
  try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),33)']))); w.onmessage = () => { if (document.hidden && performance.now() - last > 25) { last = performance.now(); fn(last); } }; } catch { }
}
