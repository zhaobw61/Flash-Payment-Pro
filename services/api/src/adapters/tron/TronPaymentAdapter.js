import { PaymentAdapter } from "../base/PaymentAdapter.js";
import { normalizeSharedPaymentRequest, signPaymentRequest as signTronPaymentRequest } from "../../lib/SignatureService.js";

export class TronPaymentAdapter extends PaymentAdapter {
  getChain() {
    return String(this.config.chain || "tron");
  }

  getNetwork() {
    return String(this.config.network || "");
  }

  normalizePaymentRequest(params = {}) {
    return normalizeSharedPaymentRequest(params);
  }

  signPaymentRequest(params = {}) {
    return signTronPaymentRequest(params, {
      privateKey: String(this.config.signerPrivateKey || "").trim(),
    });
  }
}
