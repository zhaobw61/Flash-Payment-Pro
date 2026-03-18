export function issueAccessToken(merchant) {
  const payload = `${merchant.merchantId}:${merchant.walletAddress}`;
  return Buffer.from(payload).toString("base64");
}

