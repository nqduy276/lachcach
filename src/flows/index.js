import { cardFlow } from './card.js';
import { paypalFlow } from './paypal.js';
import { vietqrFlow } from './vietqr.js';
import { walletFlow } from './wallet.js';

export const FLOWS = {
  card: cardFlow,
  paypal: paypalFlow,
  wallet: walletFlow,
  vietqr: vietqrFlow,
};

export const FLOW_LIST = Object.values(FLOWS);

export function getFlow(method) {
  const flow = FLOWS[method];
  if (!flow) throw new Error(`Chưa có luồng cho phương thức: ${method}`);
  return flow;
}
