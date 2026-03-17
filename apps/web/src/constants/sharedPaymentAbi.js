export const SHARED_PAYMENT_ABI = [
  {
    inputs: [
      {
        components: [
          { internalType: "string", name: "projectId", type: "string" },
          { internalType: "address", name: "recipient", type: "address" },
          { internalType: "address", name: "token", type: "address" },
          { internalType: "uint256", name: "amount", type: "uint256" },
          { internalType: "string", name: "serialNo", type: "string" },
          { internalType: "uint256", name: "deadline", type: "uint256" },
        ],
        internalType: "struct SharedPayment.PaymentRequest",
        name: "request",
        type: "tuple",
      },
      { internalType: "bytes", name: "signature", type: "bytes" },
    ],
    name: "pay",
    outputs: [],
    stateMutability: "payable",
    type: "function",
  },
];
