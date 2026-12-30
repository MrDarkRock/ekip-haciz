// Proximity voice: a direct call between every pair of players, played from the speaker's position.
export class Voice {
  constructor(audio, net) { this.a = audio; this.net = net; this.calls = new Map(); this.level = 0; this.mode = 'open'; this.key = false; this.buf = new Uint8Array(256); }
  out() { // always send a stream, silent until a microphone is allowed; nobody has to renegotiate later
    if (this.dst) return this.dst.stream; const c = this.a.ctx; this.dst = c.createMediaStreamDestination(); this.gate = c.createGain(); this.gate.gain.value = 0; this.gate.connect(this.dst); this.an = c.createAnalyser(); this.an.fftSize = 512; return this.dst.stream;
  }
  async mic() {
    if (this.src) return true; this.out(); try {
      const s = this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); this.src = this.a.ctx.createMediaStreamSource(s);
      const hp = this.a.ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 90; this.src.connect(hp); hp.connect(this.gate); hp.connect(this.an); return true;
    } catch (e) { console.warn('mic', e.name); return false; }
  }
  call(pid, peer) { if (!this.net.peer || this.calls.has(pid)) return; const c = this.net.peer.call(peer, this.out(), { metadata: { pid: this.net.id } }); if (c) this.wire(pid, c); }
  incoming(c) { c.answer(this.out()); this.wire(c.metadata?.pid, c); }
  wire(pid, c) {
    const h = { c }; this.calls.get(pid)?.c.close(); this.calls.set(pid, h);
    c.on('stream', s => { if (h.src) return; const x = this.a.ctx; h.el = new Audio(); h.el.srcObject = s; h.el.muted = true; h.el.play().catch(() => { }); /* Chrome only decodes a remote stream that some element plays */
      h.src = x.createMediaStreamSource(s); h.an = x.createAnalyser(); h.an.fftSize = 512; h.g = x.createGain(); h.lp = x.createBiquadFilter(); h.lp.type = 'lowpass'; h.lp.frequency.value = 9000; h.p = this.a.pan(0, 1, 0, 2.2, 1.15); h.flat = x.createGain(); h.flat.gain.value = 0; h.src.connect(h.an); h.src.connect(h.lp); h.lp.connect(h.g); h.g.connect(h.p).connect(this.a.voice); h.src.connect(h.flat).connect(this.a.voice); const w = x.createGain(); w.gain.value = .22; h.g.connect(w).connect(this.a.rev); });
    const end = () => { if (this.calls.get(pid) === h) this.calls.delete(pid); try { h.g?.disconnect(); h.p?.disconnect(); h.flat?.disconnect(); } catch { } }; c.on('close', end); c.on('error', end);
  }
  rms(an) { an.getByteTimeDomainData(this.buf); let s = 0; for (const v of this.buf) s += (v - 128) ** 2; return Math.sqrt(s / this.buf.length) / 128; }
  // where: pid -> {x,y,z,far:walls between,flat:dead players hear each other everywhere,mute}
  update(where) {
    if (this.src) { const open = this.mode === 'open' || this.mode === 'ptt' && this.key; const l = this.rms(this.an); this.level = open ? this.level * .7 + l * .3 : 0; const on = open && (this.mode === 'ptt' || l > .008 || performance.now() < this.hold); if (open && l > .008) this.hold = performance.now() + 450; this.gate.gain.setTargetAtTime(on ? 1 : 0, this.a.ctx.currentTime, .02); }
    for (const [pid, h] of this.calls) { if (!h.src) continue; const w = where(pid); h.level = (h.level || 0) * .6 + this.rms(h.an) * .4; const t = this.a.ctx.currentTime; if (!w || w.mute) { h.g.gain.setTargetAtTime(0, t, .05); h.flat.gain.setTargetAtTime(0, t, .05); continue; } h.flat.gain.setTargetAtTime(w.flat ? .8 : 0, t, .05); h.g.gain.setTargetAtTime(w.flat ? 0 : 1, t, .05); h.lp.frequency.setTargetAtTime(w.far ? 900 : 9000, t, .1); if (h.p.positionX) { h.p.positionX.setTargetAtTime(w.x, t, .05); h.p.positionY.setTargetAtTime(w.y, t, .05); h.p.positionZ.setTargetAtTime(w.z, t, .05); } else h.p.setPosition(w.x, w.y, w.z); }
  }
  talk(pid) { return this.calls.get(pid)?.level || 0; }
  close() { for (const h of this.calls.values()) try { h.c.close(); } catch { } this.calls.clear(); }
}
