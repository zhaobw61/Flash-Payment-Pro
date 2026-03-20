// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IERC20 {
    // 查询账户余额。
    function balanceOf(address account) external view returns (uint256);
    // 向目标地址转账。
    function transfer(address to, uint256 amount) external returns (bool);
    // 授权额度。
    function allowance(
        address owner,
        address spender
    ) external view returns (uint256);
    // 通过授权额度转账。
    function transferFrom(
        address from,
        address to,
        uint256 amount
    ) external returns (bool);
}

contract SharedPayment {
    // 支付请求参数，由后端签名后供用户上链支付。
    struct PaymentRequest {
        // 业务项目 ID（用于链下关联）。
        string projectId;
        // 商户收款地址（链上记账主体）。
        address recipient;
        // 支付代币地址：NATIVE_TOKEN 表示 TRX，其他地址表示 TRC20。
        address token;
        // 支付金额（最小单位）。
        uint256 amount;
        // 业务流水号（防重放）。
        string serialNo;
        // 订单过期时间戳（秒）。
        uint256 deadline;
    }

    // 调用方不是 owner 时抛出。
    error Unauthorized(address caller, address expectedOwner);
    // 提供的 signer 地址无效（通常为零地址）时抛出。
    error InvalidSigner(address signerAddress);
    // 收款或转出目标地址无效（通常为零地址）时抛出。
    error InvalidRecipient(address recipient);
    // 金额参数不合法（通常为 0）时抛出。
    error InvalidAmount(uint256 providedAmount);
    // 支付时 msg.value 与请求金额不一致时抛出。
    error MsgValueMismatch(uint256 providedValue, uint256 expectedValue);
    // 签名格式或签名恢复结果无效时抛出。
    error InvalidSignature();
    // 订单已过截止时间时抛出。
    error ExpiredDeadline(uint256 deadline, uint256 currentTimestamp);
    // 流水号为空时抛出。
    error SerialNoEmpty();
    // 流水号已被使用（重放）时抛出。
    error SerialNoUsed(bytes32 serialKey);
    // 合约处于暂停状态导致流程不可执行时抛出。
    error ProjectPausedError();
    // 使用了当前不支持的 token 时抛出。
    error TokenNotSupported(address token);
    // 转账失败时抛出。
    error TransferFailed(address token, address to, uint256 amount);
    // 费率超过允许上限时抛出。
    error FeeRateTooHigh(uint256 providedRate, uint256 maxAllowedRate);
    // 可用余额不足时抛出。
    error InsufficientBalance(uint256 available, uint256 required);

    // owner 变更时触发。
    event OwnershipTransferred(
        address indexed previousOwner,
        address indexed newOwner
    );
    // 签名人地址变更时触发。
    event SignerUpdated(address indexed oldSigner, address indexed newSigner);
    // 支付手续费率变更时触发。
    event PaymentFeeRateUpdated(uint256 oldRate, uint256 newRate);
    // 提现手续费率变更时触发。
    event WithdrawFeeRateUpdated(uint256 oldRate, uint256 newRate);
    // 商户支付手续费率配置变更时触发。
    event MerchantPaymentFeeRateUpdated(
        address indexed merchant,
        bool enabled,
        uint256 rate
    );
    // 商户提现手续费率配置变更时触发。
    event MerchantWithdrawFeeRateUpdated(
        address indexed merchant,
        bool enabled,
        uint256 rate
    );
    // 合约暂停时触发。
    event Paused(address indexed account);
    // 合约恢复时触发。
    event Unpaused(address indexed account);
    // 支付入账成功时触发。
    event PaymentReceived(
        string projectId,
        string serialNo,
        address indexed payer,
        address indexed recipient,
        uint256 amount,
        uint256 fee,
        address indexed token
    );
    // 商户提现成功时触发。
    event MerchantWithdrawn(
        address indexed merchant,
        address indexed token,
        uint256 grossAmount,
        uint256 fee,
        uint256 netAmount
    );
    // owner 提取手续费成功时触发。
    event OwnerFeeWithdrawn(
        address indexed token,
        address indexed to,
        uint256 amount
    );
    // owner 提取合约全部原生币时触发（当前未使用）。
    event OwnerAllNativeWithdrawn(address indexed to, uint256 amount);
    // owner 提取合约全部指定代币时触发（当前未使用）。
    event OwnerAllTokenWithdrawn(
        address indexed token,
        address indexed to,
        uint256 amount
    );
    // 紧急恢复误转代币时触发。
    event EmergencyTokenRecovered(
        address indexed token,
        address indexed to,
        uint256 amount
    );

    // Basis Points 分母：10000 = 100%。
    uint256 public constant BPS_DENOMINATOR = 10_000;
    // 默认手续费率：15 bps（0.15%）。
    uint256 public constant DEFAULT_FEE_BPS = 15; // 千五
    // 支付手续费上限：9500 bps（95%）。
    uint256 public constant MAX_PAYMENT_FEE_BPS = 9_500; // 95%
    // 提现手续费上限：9500 bps（95%）。
    uint256 public constant MAX_WITHDRAW_FEE_BPS = 9_500; // 95%
    // 原生币（TRX）在合约内部使用的 token 标识。
    // 链下约定：token 为空字符串时，后端/前端会映射到该值。
    address public constant NATIVE_TOKEN = address(0);
    // 合约管理员地址。
    address public owner;
    // 支付请求签名人地址（后端签名账户）。
    address public signer;
    // 支付手续费率（bps）。
    uint256 public paymentFeeRate;
    // 提现手续费率（bps）。
    uint256 public withdrawFeeRate;
    // 全局暂停开关。
    bool public paused;

    // 已使用流水号哈希集合（防重放）。
    mapping(bytes32 => bool) private usedSerialHashes;
    // 商户可提现余额：merchant => token => amount。
    mapping(address => mapping(address => uint256)) private merchantBalances;
    // owner 可提手续费余额：token => amount。
    mapping(address => uint256) private ownerFeeBalances;
    // 商户支付手续费率覆盖配置。
    mapping(address => uint256) private merchantPaymentFeeRates;
    // 商户支付手续费率覆盖是否启用。
    mapping(address => bool) private merchantPaymentFeeRateEnabled;
    // 商户提现手续费率覆盖配置。
    mapping(address => uint256) private merchantWithdrawFeeRates;
    // 商户提现手续费率覆盖是否启用。
    mapping(address => bool) private merchantWithdrawFeeRateEnabled;

    // 初始化合约关键参数并设置 owner/signer/费率。
    constructor(
        address initialSigner,
        uint256 initialPaymentFeeRate,
        uint256 initialWithdrawFeeRate
    ) {
        if (initialSigner == address(0)) revert InvalidSigner(initialSigner);
        if (initialPaymentFeeRate > MAX_PAYMENT_FEE_BPS) {
            revert FeeRateTooHigh(initialPaymentFeeRate, MAX_PAYMENT_FEE_BPS);
        }
        if (initialWithdrawFeeRate > MAX_WITHDRAW_FEE_BPS) {
            revert FeeRateTooHigh(initialWithdrawFeeRate, MAX_WITHDRAW_FEE_BPS);
        }

        owner = msg.sender;
        signer = initialSigner;
        paymentFeeRate = initialPaymentFeeRate == 0
            ? DEFAULT_FEE_BPS
            : initialPaymentFeeRate;
        withdrawFeeRate = initialWithdrawFeeRate == 0
            ? DEFAULT_FEE_BPS
            : initialWithdrawFeeRate;

        emit OwnershipTransferred(address(0), msg.sender);
        emit SignerUpdated(address(0), initialSigner);
        emit PaymentFeeRateUpdated(0, paymentFeeRate);
        emit WithdrawFeeRateUpdated(0, withdrawFeeRate);
    }

    // 限制仅 owner 可调用。
    modifier onlyOwner() {
        if (msg.sender != owner) revert Unauthorized(msg.sender, owner);
        _;
    }

    // 限制仅在未暂停状态可调用。
    modifier whenNotPaused() {
        if (paused) revert ProjectPausedError();
        _;
    }

    // 转移合约 owner。
    function transferOwnership(address newOwner) external onlyOwner {
        if (newOwner == address(0)) revert InvalidRecipient(newOwner);
        emit OwnershipTransferred(owner, newOwner);
        owner = newOwner;
    }

    // 更新签名验证地址。
    function setSigner(address newSigner) external onlyOwner {
        if (newSigner == address(0)) revert InvalidSigner(newSigner);
        emit SignerUpdated(signer, newSigner);
        signer = newSigner;
    }

    // 设置支付手续费率（bps）。
    function setPaymentFeeRate(uint256 newRate) external onlyOwner {
        if (newRate > MAX_PAYMENT_FEE_BPS)
            revert FeeRateTooHigh(newRate, MAX_PAYMENT_FEE_BPS);
        emit PaymentFeeRateUpdated(paymentFeeRate, newRate);
        paymentFeeRate = newRate;
    }

    // 设置商户提现手续费率（bps）。
    function setWithdrawFeeRate(uint256 newRate) external onlyOwner {
        if (newRate > MAX_WITHDRAW_FEE_BPS)
            revert FeeRateTooHigh(newRate, MAX_WITHDRAW_FEE_BPS);
        emit WithdrawFeeRateUpdated(withdrawFeeRate, newRate);
        withdrawFeeRate = newRate;
    }

    // 设置商户专属支付手续费率（bps）。
    function setMerchantPaymentFeeRate(
        address merchant,
        uint256 newRate
    ) external onlyOwner {
        if (merchant == address(0)) revert InvalidRecipient(merchant);
        if (newRate > MAX_PAYMENT_FEE_BPS)
            revert FeeRateTooHigh(newRate, MAX_PAYMENT_FEE_BPS);

        merchantPaymentFeeRates[merchant] = newRate;
        merchantPaymentFeeRateEnabled[merchant] = true;

        emit MerchantPaymentFeeRateUpdated(merchant, true, newRate);
    }

    // 清除商户专属支付手续费率，恢复使用全局费率。
    function clearMerchantPaymentFeeRate(address merchant) external onlyOwner {
        if (merchant == address(0)) revert InvalidRecipient(merchant);

        merchantPaymentFeeRates[merchant] = 0;
        merchantPaymentFeeRateEnabled[merchant] = false;

        emit MerchantPaymentFeeRateUpdated(merchant, false, 0);
    }

    // 设置商户专属提现手续费率（bps）。
    function setMerchantWithdrawFeeRate(
        address merchant,
        uint256 newRate
    ) external onlyOwner {
        if (merchant == address(0)) revert InvalidRecipient(merchant);
        if (newRate > MAX_WITHDRAW_FEE_BPS)
            revert FeeRateTooHigh(newRate, MAX_WITHDRAW_FEE_BPS);

        merchantWithdrawFeeRates[merchant] = newRate;
        merchantWithdrawFeeRateEnabled[merchant] = true;

        emit MerchantWithdrawFeeRateUpdated(merchant, true, newRate);
    }

    // 清除商户专属提现手续费率，恢复使用全局费率。
    function clearMerchantWithdrawFeeRate(address merchant) external onlyOwner {
        if (merchant == address(0)) revert InvalidRecipient(merchant);

        merchantWithdrawFeeRates[merchant] = 0;
        merchantWithdrawFeeRateEnabled[merchant] = false;

        emit MerchantWithdrawFeeRateUpdated(merchant, false, 0);
    }

    // 暂停支付与提现主流程。
    function pause() external onlyOwner {
        paused = true;
        emit Paused(msg.sender);
    }

    // 恢复支付与提现主流程。
    function unpause() external onlyOwner {
        paused = false;
        emit Unpaused(msg.sender);
    }

    // 查询支付流水号是否已使用。
    function isPaymentSerialNoUsed(
        string calldata serialNo
    ) external view returns (bool) {
        return usedSerialHashes[_serialKey(serialNo)];
    }

    // 查询指定商户在指定币种的可提现余额。
    function getMerchantBalance(
        address merchant,
        address token
    ) external view returns (uint256) {
        return merchantBalances[merchant][token];
    }

    // 查询当前调用方在指定币种的可提现余额。
    function getMyMerchantBalance(
        address token
    ) external view returns (uint256) {
        return merchantBalances[msg.sender][token];
    }

    // 查询 owner 在指定币种的手续费余额（公开只读）。
    function getOwnerFeeBalance(address token) external view returns (uint256) {
        return ownerFeeBalances[token];
    }

    // 查询商户支付手续费配置与实际生效费率。
    function getMerchantPaymentFeeRate(
        address merchant
    )
        external
        view
        returns (bool enabled, uint256 configuredRate, uint256 effectiveRate)
    {
        enabled = merchantPaymentFeeRateEnabled[merchant];
        configuredRate = merchantPaymentFeeRates[merchant];
        effectiveRate = _effectivePaymentFeeRate(merchant);
    }

    // 查询商户提现手续费配置与实际生效费率。
    function getMerchantWithdrawFeeRate(
        address merchant
    )
        external
        view
        returns (bool enabled, uint256 configuredRate, uint256 effectiveRate)
    {
        enabled = merchantWithdrawFeeRateEnabled[merchant];
        configuredRate = merchantWithdrawFeeRates[merchant];
        effectiveRate = _effectiveWithdrawFeeRate(merchant);
    }

    // 查询 owner 在指定币种的手续费余额（仅 owner）。
    function getMyOwnerFeeBalance(
        address token
    ) external view onlyOwner returns (uint256) {
        return ownerFeeBalances[token];
    }

    // 查询合约持有的原生币总余额。
    function getTotalNativeBalance() external view returns (uint256) {
        return address(this).balance;
    }

    // 查询合约持有的指定代币总余额。
    function getTotalTokenBalance(
        address token
    ) external view returns (uint256) {
        if (token == NATIVE_TOKEN) {
            return address(this).balance;
        }
        return IERC20(token).balanceOf(address(this));
    }

    // 汇总指定商户与 owner 的原生币余额信息。
    function getNativeSummary(
        address merchant
    )
        external
        view
        returns (
            uint256 merchantNativeBalance,
            uint256 ownerNativeFeeBalance,
            uint256 totalNativeBalance
        )
    {
        merchantNativeBalance = merchantBalances[merchant][NATIVE_TOKEN];
        ownerNativeFeeBalance = ownerFeeBalances[NATIVE_TOKEN];
        totalNativeBalance = address(this).balance;
    }

    // 汇总指定商户与 owner 的币种余额信息（支持原生币与代币）。
    function getTokenSummary(
        address merchant,
        address token
    )
        external
        view
        returns (
            uint256 merchantTokenBalance,
            uint256 ownerTokenFeeBalance,
            uint256 totalTokenBalance
        )
    {
        merchantTokenBalance = merchantBalances[merchant][token];
        ownerTokenFeeBalance = ownerFeeBalances[token];
        if (token == NATIVE_TOKEN) {
            totalTokenBalance = address(this).balance;
        } else {
            totalTokenBalance = IERC20(token).balanceOf(address(this));
        }
    }

    // 对外暴露支付签名摘要，便于客户端签名前校验。
    function getPaymentDigest(
        PaymentRequest calldata request
    ) external view returns (bytes32) {
        return _paymentDigest(request);
    }

    // 预估商户提现时的手续费与到账金额。
    function previewWithdraw(
        address merchant,
        address token,
        uint256 amount
    )
        external
        view
        returns (
            uint256 available,
            uint256 fee,
            uint256 netAmount,
            bool sufficient
        )
    {
        available = merchantBalances[merchant][token];
        uint256 rate = _effectiveWithdrawFeeRate(merchant);
        fee = (amount * rate) / BPS_DENOMINATOR;
        sufficient = available >= amount;
        netAmount = sufficient ? amount - fee : 0;
    }

    // 用户支付入口：校验签名并记账到商户余额与 owner 手续费池。
    function pay(
        PaymentRequest calldata request,
        bytes calldata signature
    ) external payable whenNotPaused {
        if (request.amount == 0) revert InvalidAmount(request.amount);
        if (request.recipient == address(0))
            revert InvalidRecipient(request.recipient);
        if (block.timestamp > request.deadline)
            revert ExpiredDeadline(request.deadline, block.timestamp);

        if (request.token == NATIVE_TOKEN) {
            if (msg.value != request.amount)
                revert MsgValueMismatch(msg.value, request.amount);
        } else {
            if (msg.value != 0) revert MsgValueMismatch(msg.value, 0);
            _safeTransferFrom(
                request.token,
                msg.sender,
                address(this),
                request.amount
            );
        }

        bytes32 serialKey = _serialKey(request.serialNo);
        if (serialKey == bytes32(0)) revert SerialNoEmpty();
        if (usedSerialHashes[serialKey]) revert SerialNoUsed(serialKey);

        address recovered = _recover(_paymentDigest(request), signature);
        if (recovered != signer) revert InvalidSignature();

        usedSerialHashes[serialKey] = true;

        uint256 rate = _effectivePaymentFeeRate(request.recipient);
        uint256 fee = (request.amount * rate) / BPS_DENOMINATOR;
        uint256 netAmount = request.amount - fee;
        merchantBalances[request.recipient][request.token] += netAmount;
        ownerFeeBalances[request.token] += fee;

        emit PaymentReceived(
            request.projectId,
            request.serialNo,
            msg.sender,
            request.recipient,
            request.amount,
            fee,
            request.token
        );
    }

    // 商户提取 TRX（会收取提现手续费）。
    function withdrawTRX(uint256 amount) external whenNotPaused {
        _withdrawMerchant(NATIVE_TOKEN, amount);
    }

    // 商户提取指定代币（会收取提现手续费）。
    function withdrawToken(
        address token,
        uint256 amount
    ) external whenNotPaused {
        if (token == NATIVE_TOKEN) revert TokenNotSupported(token);
        _withdrawMerchant(token, amount);
    }

    // owner 提取 TRX 手续费余额。
    function ownerWithdrawTRXFees(
        uint256 amount,
        address to
    ) external onlyOwner {
        _ownerWithdrawFees(NATIVE_TOKEN, amount, to);
    }

    // owner 提取指定代币手续费余额。
    function ownerWithdrawTokenFees(
        address token,
        uint256 amount,
        address to
    ) external onlyOwner {
        if (token == NATIVE_TOKEN) revert TokenNotSupported(token);
        _ownerWithdrawFees(token, amount, to);
    }

    // 紧急兜底：提取误转入合约的代币。要求先 pause，避免线上误操作。
    function emergencyTokenRecover(
        address token,
        address to,
        uint256 amount
    ) external onlyOwner {
        if (token == NATIVE_TOKEN) revert TokenNotSupported(token);
        if (to == address(0)) revert InvalidRecipient(to);
        if (!paused) revert ProjectPausedError();
        if (amount == 0) revert InvalidAmount(amount);

        bool ok = IERC20(token).transfer(to, amount);
        if (!ok) revert TransferFailed(token, to, amount);

        emit EmergencyTokenRecovered(token, to, amount);
    }

    // 商户提现通用实现：扣减商户余额、累计 owner 手续费并转出净额。
    function _withdrawMerchant(address token, uint256 amount) internal {
        if (amount == 0) revert InvalidAmount(amount);

        uint256 balance = merchantBalances[msg.sender][token];
        if (balance < amount) revert InsufficientBalance(balance, amount);

        uint256 rate = _effectiveWithdrawFeeRate(msg.sender);
        uint256 fee = (amount * rate) / BPS_DENOMINATOR;
        uint256 netAmount = amount - fee;

        merchantBalances[msg.sender][token] = balance - amount;
        ownerFeeBalances[token] += fee;

        _transferOut(token, msg.sender, netAmount);

        emit MerchantWithdrawn(msg.sender, token, amount, fee, netAmount);
    }

    // owner 手续费提取通用实现。
    function _ownerWithdrawFees(
        address token,
        uint256 amount,
        address to
    ) internal {
        if (to == address(0)) revert InvalidRecipient(to);
        if (amount == 0) revert InvalidAmount(amount);

        uint256 feeBalance = ownerFeeBalances[token];
        if (feeBalance < amount) revert InsufficientBalance(feeBalance, amount);

        ownerFeeBalances[token] = feeBalance - amount;
        _transferOut(token, to, amount);

        emit OwnerFeeWithdrawn(token, to, amount);
    }

    // 计算商户实际生效支付费率：优先商户配置，其次全局费率。
    function _effectivePaymentFeeRate(
        address merchant
    ) internal view returns (uint256) {
        if (merchantPaymentFeeRateEnabled[merchant]) {
            return merchantPaymentFeeRates[merchant];
        }
        return paymentFeeRate;
    }

    // 计算商户实际生效提现费率：优先商户配置，其次全局费率。
    function _effectiveWithdrawFeeRate(
        address merchant
    ) internal view returns (uint256) {
        if (merchantWithdrawFeeRateEnabled[merchant]) {
            return merchantWithdrawFeeRates[merchant];
        }
        return withdrawFeeRate;
    }

    // 生成支付请求签名摘要（绑定合约地址，防止跨合约复用）。
    function _paymentDigest(
        PaymentRequest calldata request
    ) internal view returns (bytes32) {
        bytes32 payloadHash = keccak256(
            abi.encode(
                address(this),
                request.projectId,
                request.recipient,
                request.token,
                request.amount,
                request.serialNo,
                request.deadline
            )
        );

        return
            keccak256(
                abi.encodePacked("\x19TRON Signed Message:\n32", payloadHash)
            );
    }

    // 生成流水号唯一键；空字符串返回零值用于快速校验。
    function _serialKey(
        string calldata serialNo
    ) internal pure returns (bytes32) {
        if (bytes(serialNo).length == 0) {
            return bytes32(0);
        }
        return keccak256(bytes(serialNo));
    }

    // 从签名中恢复签名地址并校验合法性。
    function _recover(
        bytes32 digest,
        bytes calldata signature
    ) internal pure returns (address) {
        if (signature.length != 65) revert InvalidSignature();

        bytes32 r;
        bytes32 s;
        uint8 v;

        assembly {
            r := calldataload(signature.offset)
            s := calldataload(add(signature.offset, 32))
            v := byte(0, calldataload(add(signature.offset, 64)))
        }

        if (v < 27) {
            v += 27;
        }
        if (v != 27 && v != 28) revert InvalidSignature();

        address recovered = ecrecover(digest, v, r, s);
        if (recovered == address(0)) revert InvalidSignature();
        return recovered;
    }

    // 根据币种将资金转出：NATIVE_TOKEN 表示 TRX，其它为 ERC20/TRC20 代币。
    function _transferOut(address token, address to, uint256 amount) internal {
        if (token == NATIVE_TOKEN) {
            (bool sent, ) = payable(to).call{value: amount}("");
            if (!sent) revert TransferFailed(token, to, amount);
            return;
        }

        _safeTransfer(token, to, amount);
    }

    // 安全代币转出：兼容“无返回值”与“返回 bool”的 TRC20 合约实现。
    function _safeTransfer(address token, address to, uint256 amount) internal {
        uint256 contractBalanceBefore = IERC20(token).balanceOf(address(this));
        (bool success, bytes memory returndata) = token.call(
            abi.encodeWithSelector(IERC20.transfer.selector, to, amount)
        );
        if (!success) revert TransferFailed(token, to, amount);
        if (returndata.length > 0 && !abi.decode(returndata, (bool))) {
            uint256 contractBalanceAfter = IERC20(token).balanceOf(address(this));
            // 某些 TRC20（如部分 USDT 实现）可能返回 false，但实际已完成转账。
            // 兜底校验：仅当合约余额确实减少了 amount 才视为成功。
            bool debited = contractBalanceBefore >= contractBalanceAfter &&
                (contractBalanceBefore - contractBalanceAfter == amount);
            if (!debited) revert TransferFailed(token, to, amount);
        }
    }

    // 安全代币转入：兼容“无返回值”与“返回 bool”的 TRC20 合约实现。
    function _safeTransferFrom(
        address token,
        address from,
        address to,
        uint256 amount
    ) internal {
        uint256 toBalanceBefore = IERC20(token).balanceOf(to);
        (bool success, bytes memory returndata) = token.call(
            abi.encodeWithSelector(
                IERC20.transferFrom.selector,
                from,
                to,
                amount
            )
        );
        if (!success) revert TransferFailed(token, to, amount);
        if (returndata.length > 0 && !abi.decode(returndata, (bool))) {
            uint256 toBalanceAfter = IERC20(token).balanceOf(to);
            // 兜底校验：仅当接收方余额确实增加了 amount 才视为成功。
            bool credited = toBalanceAfter >= toBalanceBefore &&
                (toBalanceAfter - toBalanceBefore == amount);
            if (!credited) revert TransferFailed(token, to, amount);
        }
    }

    // 允许直接接收 TRX。
    receive() external payable {}
}
