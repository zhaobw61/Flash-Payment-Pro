// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IERC20 {
    function balanceOf(address account) external view returns (uint256);
    function transfer(address to, uint256 amount) external returns (bool);
}

contract SharedPayment {
    struct PaymentRequest {
        string projectId;
        address recipient;
        address token;
        uint256 amount;
        string serialNo;
        uint256 deadline;
    }

    error Unauthorized();
    error InvalidSigner();
    error InvalidRecipient();
    error InvalidAmount();
    error InvalidSignature();
    error ExpiredDeadline();
    error SerialNoEmpty();
    error SerialNoUsed();
    error ProjectPausedError();
    error TokenNotSupported();
    error TransferFailed();
    error FeeRateTooHigh();
    error InsufficientBalance();

    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);
    event SignerUpdated(address indexed oldSigner, address indexed newSigner);
    event PaymentFeeRateUpdated(uint256 oldRate, uint256 newRate);
    event WithdrawFeeRateUpdated(uint256 oldRate, uint256 newRate);
    event Paused(address indexed account);
    event Unpaused(address indexed account);
    event PaymentReceived(
        string projectId,
        string serialNo,
        address indexed payer,
        address indexed recipient,
        uint256 amount,
        uint256 fee,
        address indexed token
    );
    event MerchantWithdrawn(
        address indexed merchant,
        address indexed token,
        uint256 grossAmount,
        uint256 fee,
        uint256 netAmount
    );
    event OwnerFeeWithdrawn(address indexed token, address indexed to, uint256 amount);
    event OwnerAllNativeWithdrawn(address indexed to, uint256 amount);
    event OwnerAllTokenWithdrawn(address indexed token, address indexed to, uint256 amount);
    event EmergencyTokenRecovered(address indexed token, address indexed to, uint256 amount);

    uint256 public constant BPS_DENOMINATOR = 10_000;
    uint256 public constant DEFAULT_FEE_BPS = 15; // 千五
    address public owner;
    address public signer;
    uint256 public paymentFeeRate;
    uint256 public withdrawFeeRate;
    bool public paused;

    mapping(bytes32 => bool) private usedSerialHashes;
    mapping(address => mapping(address => uint256)) private merchantBalances; // merchant => token => amount
    mapping(address => uint256) private ownerFeeBalances; // token => amount

    constructor(address initialSigner, uint256 initialPaymentFeeRate, uint256 initialWithdrawFeeRate) {
        if (initialSigner == address(0)) revert InvalidSigner();
        if (initialPaymentFeeRate > BPS_DENOMINATOR) revert FeeRateTooHigh();
        if (initialWithdrawFeeRate > BPS_DENOMINATOR) revert FeeRateTooHigh();

        owner = msg.sender;
        signer = initialSigner;
        paymentFeeRate = initialPaymentFeeRate == 0 ? DEFAULT_FEE_BPS : initialPaymentFeeRate;
        withdrawFeeRate = initialWithdrawFeeRate == 0 ? DEFAULT_FEE_BPS : initialWithdrawFeeRate;

        emit OwnershipTransferred(address(0), msg.sender);
        emit SignerUpdated(address(0), initialSigner);
        emit PaymentFeeRateUpdated(0, paymentFeeRate);
        emit WithdrawFeeRateUpdated(0, withdrawFeeRate);
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert Unauthorized();
        _;
    }

    modifier whenNotPaused() {
        if (paused) revert ProjectPausedError();
        _;
    }

    function transferOwnership(address newOwner) external onlyOwner {
        if (newOwner == address(0)) revert InvalidRecipient();
        emit OwnershipTransferred(owner, newOwner);
        owner = newOwner;
    }

    function setSigner(address newSigner) external onlyOwner {
        if (newSigner == address(0)) revert InvalidSigner();
        emit SignerUpdated(signer, newSigner);
        signer = newSigner;
    }

    function setPaymentFeeRate(uint256 newRate) external onlyOwner {
        if (newRate > BPS_DENOMINATOR) revert FeeRateTooHigh();
        emit PaymentFeeRateUpdated(paymentFeeRate, newRate);
        paymentFeeRate = newRate;
    }

    function setWithdrawFeeRate(uint256 newRate) external onlyOwner {
        if (newRate > BPS_DENOMINATOR) revert FeeRateTooHigh();
        emit WithdrawFeeRateUpdated(withdrawFeeRate, newRate);
        withdrawFeeRate = newRate;
    }

    function pause() external onlyOwner {
        paused = true;
        emit Paused(msg.sender);
    }

    function unpause() external onlyOwner {
        paused = false;
        emit Unpaused(msg.sender);
    }

    function isPaymentSerialNoUsed(string calldata serialNo) external view returns (bool) {
        return usedSerialHashes[_serialKey(serialNo)];
    }

    function getMerchantBalance(address merchant, address token) external view returns (uint256) {
        return merchantBalances[merchant][token];
    }

    function getMyMerchantBalance(address token) external view returns (uint256) {
        return merchantBalances[msg.sender][token];
    }

    function getOwnerFeeBalance(address token) external view returns (uint256) {
        return ownerFeeBalances[token];
    }

    function getMyOwnerFeeBalance(address token) external view onlyOwner returns (uint256) {
        return ownerFeeBalances[token];
    }

    function getTotalNativeBalance() external view returns (uint256) {
        return address(this).balance;
    }

    function getTotalTokenBalance(address token) external view returns (uint256) {
        if (token == address(0)) {
            return address(this).balance;
        }
        return IERC20(token).balanceOf(address(this));
    }

    function getNativeSummary(address merchant)
        external
        view
        returns (uint256 merchantNativeBalance, uint256 ownerNativeFeeBalance, uint256 totalNativeBalance)
    {
        merchantNativeBalance = merchantBalances[merchant][address(0)];
        ownerNativeFeeBalance = ownerFeeBalances[address(0)];
        totalNativeBalance = address(this).balance;
    }

    function getTokenSummary(address merchant, address token)
        external
        view
        returns (uint256 merchantTokenBalance, uint256 ownerTokenFeeBalance, uint256 totalTokenBalance)
    {
        if (token == address(0)) revert TokenNotSupported();
        merchantTokenBalance = merchantBalances[merchant][token];
        ownerTokenFeeBalance = ownerFeeBalances[token];
        totalTokenBalance = IERC20(token).balanceOf(address(this));
    }

    function getPaymentDigest(PaymentRequest calldata request) external view returns (bytes32) {
        return _paymentDigest(request);
    }

    function previewWithdraw(address merchant, address token, uint256 amount)
        external
        view
        returns (uint256 available, uint256 fee, uint256 netAmount, bool sufficient)
    {
        available = merchantBalances[merchant][token];
        fee = (amount * withdrawFeeRate) / BPS_DENOMINATOR;
        sufficient = available >= amount;
        netAmount = sufficient ? amount - fee : 0;
    }

    function pay(PaymentRequest calldata request, bytes calldata signature) external payable whenNotPaused {
        if (request.token != address(0)) revert TokenNotSupported();
        if (request.amount == 0 || msg.value != request.amount) revert InvalidAmount();
        if (request.recipient == address(0)) revert InvalidRecipient();
        if (block.timestamp > request.deadline) revert ExpiredDeadline();

        bytes32 serialKey = _serialKey(request.serialNo);
        if (serialKey == bytes32(0)) revert SerialNoEmpty();
        if (usedSerialHashes[serialKey]) revert SerialNoUsed();

        address recovered = _recover(_paymentDigest(request), signature);
        if (recovered != signer) revert InvalidSignature();

        usedSerialHashes[serialKey] = true;

        uint256 fee = (request.amount * paymentFeeRate) / BPS_DENOMINATOR;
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

    function withdrawTRX(uint256 amount) external whenNotPaused {
        _withdrawMerchant(address(0), amount);
    }

    function withdrawToken(address token, uint256 amount) external whenNotPaused {
        if (token == address(0)) revert TokenNotSupported();
        _withdrawMerchant(token, amount);
    }

    function ownerWithdrawTRXFees(uint256 amount, address to) external onlyOwner {
        _ownerWithdrawFees(address(0), amount, to);
    }

    function ownerWithdrawTokenFees(address token, uint256 amount, address to) external onlyOwner {
        if (token == address(0)) revert TokenNotSupported();
        _ownerWithdrawFees(token, amount, to);
    }

    // 紧急兜底：提取合约内全部 TRX。要求先 pause，避免线上误操作。
    function ownerWithdrawAllTRX(address to) external onlyOwner {
        if (to == address(0)) revert InvalidRecipient();
        if (!paused) revert ProjectPausedError();
        uint256 amount = address(this).balance;
        if (amount == 0) revert InsufficientBalance();

        (bool sent, ) = payable(to).call{ value: amount }("");
        if (!sent) revert TransferFailed();

        emit OwnerAllNativeWithdrawn(to, amount);
    }

    // 紧急兜底：提取合约内全部指定代币。要求先 pause，避免线上误操作。
    function ownerWithdrawAllToken(address token, address to) external onlyOwner {
        if (token == address(0)) revert TokenNotSupported();
        if (to == address(0)) revert InvalidRecipient();
        if (!paused) revert ProjectPausedError();

        uint256 amount = IERC20(token).balanceOf(address(this));
        if (amount == 0) revert InsufficientBalance();

        bool ok = IERC20(token).transfer(to, amount);
        if (!ok) revert TransferFailed();

        emit OwnerAllTokenWithdrawn(token, to, amount);
    }

    // 紧急兜底：提取误转入合约的代币。要求先 pause，避免线上误操作。
    function emergencyTokenRecover(address token, address to, uint256 amount) external onlyOwner {
        if (token == address(0)) revert TokenNotSupported();
        if (to == address(0)) revert InvalidRecipient();
        if (!paused) revert ProjectPausedError();
        if (amount == 0) revert InvalidAmount();

        bool ok = IERC20(token).transfer(to, amount);
        if (!ok) revert TransferFailed();

        emit EmergencyTokenRecovered(token, to, amount);
    }

    function _withdrawMerchant(address token, uint256 amount) internal {
        if (amount == 0) revert InvalidAmount();

        uint256 balance = merchantBalances[msg.sender][token];
        if (balance < amount) revert InsufficientBalance();

        uint256 fee = (amount * withdrawFeeRate) / BPS_DENOMINATOR;
        uint256 netAmount = amount - fee;

        merchantBalances[msg.sender][token] = balance - amount;
        ownerFeeBalances[token] += fee;

        _transferOut(token, msg.sender, netAmount);

        emit MerchantWithdrawn(msg.sender, token, amount, fee, netAmount);
    }

    function _ownerWithdrawFees(address token, uint256 amount, address to) internal {
        if (to == address(0)) revert InvalidRecipient();
        if (amount == 0) revert InvalidAmount();

        uint256 feeBalance = ownerFeeBalances[token];
        if (feeBalance < amount) revert InsufficientBalance();

        ownerFeeBalances[token] = feeBalance - amount;
        _transferOut(token, to, amount);

        emit OwnerFeeWithdrawn(token, to, amount);
    }

    function _paymentDigest(PaymentRequest calldata request) internal view returns (bytes32) {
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

        return keccak256(abi.encodePacked("\x19TRON Signed Message:\n32", payloadHash));
    }

    function _serialKey(string calldata serialNo) internal pure returns (bytes32) {
        if (bytes(serialNo).length == 0) {
            return bytes32(0);
        }
        return keccak256(bytes(serialNo));
    }

    function _recover(bytes32 digest, bytes calldata signature) internal pure returns (address) {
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

    function _transferOut(address token, address to, uint256 amount) internal {
        if (token == address(0)) {
            (bool sent, ) = payable(to).call{ value: amount }("");
            if (!sent) revert TransferFailed();
            return;
        }

        bool ok = IERC20(token).transfer(to, amount);
        if (!ok) revert TransferFailed();
    }

    receive() external payable {}
}
