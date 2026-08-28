/* 音频管理：Web Audio API 程序化生成音效与背景音乐 */
const AudioSys = (() => {
  let ctx = null;
  let master = null;
  let muted = false;
  let bgmTimer = null;

  function init() {
    if (ctx) return;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
    } catch (e) { ctx = null; }
  }

  function resume() {
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }

  function setMuted(m) {
    muted = m;
    if (master) master.gain.value = m ? 0 : 0.5;
  }

  function tone({ freq = 440, dur = 0.1, type = 'square', vol = 0.2, slideTo = null, delay = 0 }) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise({ dur = 0.2, vol = 0.3, delay = 0 }) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.value = vol;
    src.connect(g);
    g.connect(master);
    src.start(t0);
  }

  const SFX = {
    shoot() { tone({ freq: 880, slideTo: 440, dur: 0.05, type: 'square', vol: 0.07 }); },
    enemyShoot() { tone({ freq: 320, slideTo: 210, dur: 0.08, type: 'sawtooth', vol: 0.04 }); },
    hurt() { tone({ freq: 180, slideTo: 60, dur: 0.18, type: 'square', vol: 0.22 }); },
    explosion() {
      noise({ dur: 0.25, vol: 0.22 });
      tone({ freq: 130, slideTo: 40, dur: 0.25, type: 'sawtooth', vol: 0.14 });
    },
    bigExplosion() {
      noise({ dur: 0.6, vol: 0.4 });
      tone({ freq: 80, slideTo: 25, dur: 0.6, type: 'sawtooth', vol: 0.3 });
      tone({ freq: 160, slideTo: 40, dur: 0.5, type: 'square', vol: 0.2 });
    },
    pickup() { tone({ freq: 600, slideTo: 1200, dur: 0.12, type: 'triangle', vol: 0.14 }); },
    powerup() { [523, 659, 784, 1046].forEach((f, i) => tone({ freq: f, dur: 0.12, type: 'triangle', vol: 0.14, delay: i * 0.06 })); },
    skill() {
      [400, 500, 600, 800, 1200].forEach((f, i) => tone({ freq: f, dur: 0.18, type: 'sawtooth', vol: 0.18, delay: i * 0.05 }));
      tone({ freq: 220, slideTo: 40, dur: 0.5, type: 'sawtooth', vol: 0.22 });
    },
    shield() { tone({ freq: 500, slideTo: 1000, dur: 0.2, type: 'sine', vol: 0.18 }); },
    bossAlarm() { [0, 1, 2, 3].forEach((i) => tone({ freq: 220, dur: 0.3, type: 'square', vol: 0.18, delay: i * 0.4 })); },
    uiClick() { tone({ freq: 700, slideTo: 900, dur: 0.06, type: 'triangle', vol: 0.12 }); },
    win() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone({ freq: f, dur: 0.25, type: 'triangle', vol: 0.2, delay: i * 0.12 })); },
    lose() { [400, 300, 200, 100].forEach((f, i) => tone({ freq: f, dur: 0.25, type: 'sawtooth', vol: 0.15, delay: i * 0.15 })); },
  };

  /* 简单循环背景音乐 */
  function startBGM() {
    if (!ctx) return;
    stopBGM();
    const seq = [220, 277, 330, 440, 330, 277, 330, 440];
    let step = 0;
    bgmTimer = setInterval(() => {
      const f = seq[step % seq.length];
      tone({ freq: f, dur: 0.26, type: 'triangle', vol: 0.055 });
      tone({ freq: f / 2, dur: 0.26, type: 'sine', vol: 0.05 });
      if (step % 8 === 7) tone({ freq: 110, dur: 0.5, type: 'triangle', vol: 0.07 });
      step++;
    }, 300);
  }

  function stopBGM() {
    if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; }
  }

  return { init, resume, setMuted, SFX, startBGM, stopBGM };
})();
