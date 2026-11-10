// Trạng thái của "Hậu trường": phần chạy phía sau cửa hàng. Cửa hàng trông như một web bán hàng bình thường;
// người trình bày mở Hậu trường (nút "Hậu trường" ở chân trang hoặc phím Alt + Shift + H) để chọn kịch bản thử,
// đọc nhật ký từng bước của giao dịch và điều khiển đơn hàng. Module này không biết gì về giao diện.

export const SCENARIOS = [
  { id: 'ok', label: 'Thẻ thành công', note: 'Ngân hàng xác thực ngầm, không hỏi OTP.', behaviour: 'success', pan: '4242424242424242' },
  {
    id: 'otp',
    label: 'Ngân hàng hỏi OTP',
    note: 'OTP đúng là 123456. Nhập sai ba lần để thấy nhánh thất bại.',
    behaviour: 'challenge',
    pan: '4000002760003184',
  },
  { id: 'funds', label: 'Không đủ số dư', note: 'Ngân hàng từ chối: mã 51.', behaviour: 'insufficient_funds', pan: '4000000000009995' },
  { id: 'fraud', label: 'Bị chặn vì nghi gian lận', note: 'Cổng thanh toán chặn trước khi gọi ngân hàng.', behaviour: 'fraud', pan: '4100000000000019' },
  { id: 'mc', label: 'Mastercard thành công', note: 'Cùng đường đi, khác mạng thẻ.', behaviour: 'success', pan: '5555555555554444' },
];

export const DEMO_OTP = '123456';

export function createBackstage() {
  let state = { open: false, presenter: false, tab: 'scenario', scenarioId: 'ok', run: null };
  const listeners = new Set();

  const set = (patch) => {
    state = { ...state, ...patch };
    for (const fn of listeners) fn(state);
  };

  const scenario = () => SCENARIOS.find((s) => s.id === state.scenarioId) ?? SCENARIOS[0];

  return {
    get: () => state,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    open(tab) {
      set({ open: true, presenter: true, tab: tab ?? state.tab });
    },
    close: () => set({ open: false }),
    toggle: () => set({ open: !state.open, presenter: true }),
    /** Thoát chế độ trình diễn: cửa hàng trở lại như một web bán hàng bình thường. */
    exit: () => set({ open: false, presenter: false }),
    setTab: (tab) => set({ tab }),
    setScenario: (scenarioId) => set({ scenarioId }),
    scenario,

    /** Thẻ dùng cho ô nhập thẻ: ví điện thoại chỉ có hai kết quả (thành công hoặc hết tiền). */
    panFor(method) {
      const s = scenario();
      if (method === 'wallet') return s.behaviour === 'insufficient_funds' ? s.pan : SCENARIOS[0].pan;
      return s.pan;
    },

    startRun({ ctx, title, lanes }) {
      set({ run: { orderId: ctx.orderId, method: ctx.method, title, lanes, log: [], state: 'INIT', status: 'running', amountText: ctx.amountText } });
    },

    logStep({ step, number, state: payState }) {
      const run = state.run;
      if (!run) return;
      const name = (key) => run.lanes.find((l) => l.key === key)?.name ?? key;
      const entry = {
        n: number,
        id: step.id,
        label: step.label,
        from: name(step.from),
        to: name(step.to),
        internal: step.from === step.to,
        kind: step.kind,
        tone: step.tone ?? null,
        why: step.why,
        payload: step.payload ?? {},
        gate: step.gate ?? null,
      };
      set({ run: { ...run, log: [...run.log, entry], state: payState } });
    },

    endRun(status, finalState) {
      if (!state.run) return;
      set({ run: { ...state.run, status, state: finalState ?? state.run.state } });
    },
  };
}

export const backstage = createBackstage();
