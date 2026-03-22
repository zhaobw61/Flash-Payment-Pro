export class PaymentAdapter {
  constructor(config = {}) {
    this.config = config;
  }

  getChain() {
    throw new Error("getChain() must be implemented");
  }

  getNetwork() {
    throw new Error("getNetwork() must be implemented");
  }

  normalizePaymentRequest(_params) {
    throw new Error("normalizePaymentRequest() must be implemented");
  }

  signPaymentRequest(_params) {
    throw new Error("signPaymentRequest() must be implemented");
  }
}
