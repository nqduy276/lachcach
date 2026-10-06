// Bộ phát (player): chạy một luồng thanh toán từng bước, không biết gì về giao diện.
// UI đăng ký các hook để vẽ bước, hỏi khách (gate) và chờ nút "sang giai đoạn tiếp theo".
// Test cũng dùng chính lớp này với delay = 0 để chạy luồng mà không cần trình duyệt.

import { STATES, applyEvent } from '../domain/payment.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export class Player {
  /**
   * @param {{
   *   flow: object, ctx: object, mode?: 'auto'|'manual', delay?: number,
   *   hooks?: {
   *     onStep?: (e: {step: object, index: number, state: string}) => void,
   *     onGate?: (step: object, ctx: object) => Promise<{result: string, detail?: object}>,
   *     onWaitPhase?: (phase: object) => void,
   *     onWait?: (kind: 'step'|'phase'|null) => void,
   *     onEnd?: (state: string) => void,
   *   }
   * }} options
   */
  constructor({ flow, ctx, mode = 'auto', delay = 650, hooks = {} }) {
    this.flow = flow;
    this.ctx = ctx;
    this.mode = mode;
    this.delay = delay;
    this.hooks = hooks;
    this.state = STATES.INIT;
    this.index = 0;
    this.played = [];
    this.stopped = false;
    this.waitingFor = null; // 'step' | 'phase' | null
    this._release = null;
  }

  /** Ở chế độ từng bước: cho phép bước tiếp theo. */
  next() {
    if (this.waitingFor === 'step') this._resume();
  }

  /** Khách bấm nút của giai đoạn có `trigger` (capture, quyết toán…). */
  continuePhase() {
    if (this.waitingFor === 'phase') this._resume();
  }

  setMode(mode) {
    this.mode = mode;
    if (mode === 'auto') this.next();
  }

  stop() {
    this.stopped = true;
    this._resume();
  }

  _wait(kind) {
    this.waitingFor = kind;
    this.hooks.onWait?.(kind);
    return new Promise((resolve) => {
      this._release = resolve;
    });
  }

  _resume() {
    const release = this._release;
    this._release = null;
    this.waitingFor = null;
    this.hooks.onWait?.(null);
    release?.();
  }

  async _pace() {
    if (this.played.length === 0) return;
    if (this.mode === 'manual') await this._wait('step');
    else await sleep(this.delay);
  }

  async run() {
    const startedPhases = new Set();

    while (!this.stopped) {
      // Luồng là hàm thuần của ctx: gọi lại build() sau mỗi câu trả lời của khách.
      const step = this.flow.build(this.ctx)[this.index];
      if (!step) break;

      const phase = this.flow.phases.find((p) => p.id === step.phase);
      if (phase?.trigger && !startedPhases.has(phase.id)) {
        this.hooks.onWaitPhase?.(phase);
        await this._wait('phase');
        if (this.stopped) return;
      }
      startedPhases.add(step.phase);

      await this._pace();
      if (this.stopped) return;

      if (step.event) this.state = applyEvent(this.state, step.event);
      this.played.push(step);
      this.hooks.onStep?.({ step, index: this.index, state: this.state });
      this.index += 1;

      if (step.gate) {
        const answer = await this.hooks.onGate(step, this.ctx);
        if (this.stopped) return;
        this.ctx.gateResult = answer.result;
        this.ctx.gateDetail = answer.detail;
        continue;
      }
      if (step.terminal) break;
    }

    if (!this.stopped) this.hooks.onEnd?.(this.state);
  }
}

/**
 * Chạy hết một luồng không cần UI (dùng trong test và script sinh tài liệu).
 * `answers` là kết quả khách chọn ở các gate, ví dụ { otp: 'passed' }.
 */
export async function simulate(flow, ctx, answers = {}) {
  const player = new Player({
    flow,
    ctx,
    delay: 0,
    hooks: {
      onWaitPhase: () => queueMicrotask(() => player.continuePhase()),
      onGate: async (step) => ({ result: answers[step.gate] ?? 'passed', detail: answers.detail }),
    },
  });
  await player.run();
  return { steps: player.played, state: player.state, ctx };
}
