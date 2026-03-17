// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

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

    event OwnershipTransferred(address indexed previousOwner, address indexed newOwner);
    event SignerUpdated(address indexed oldSigner, address indexed newSigner);
    event FeeRateUpdated(uint256 oldRate, uint256 newRate);
    event FeeVaultUpdated(address indexed oldVault, address indexed newVault);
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

    uint256 public constant BPS_DENOMINATOR = 10_000;
    address public owner;
    address public signer;
    address public feeVault;
    uint256 public feeRate;
    bool public paused;

    mapping(bytes32 => bool) private usedSerialHashes;

    constructor(address initialSigner, address initialFeeVault, uint256 initialFeeRate) {
        if (initialSigner == address(0)) revert InvalidSigner();
        if (initialFeeVault == address(0)) revert InvalidRecipient();
        if (initialFeeRate > BPS_DENOMINATOR) revert FeeRateTooHigh();

        owner = msg.sender;
        signer = initialSigner;
        feeVault = initialFeeVault;
        feeRate = initialFeeRate;

        emit OwnershipTransferred(address(0), msg.sender);
        emit SignerUpdated(address(0), initialSigner);
        emit FeeVaultUpdated(address(0), initialFeeVault);
        emit FeeRateUpdated(0, initialFeeRate);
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

    function setFeeRate(uint256 newRate) external onlyOwner {
        if (newRate > BPS_DENOMINATOR) revert FeeRateTooHigh();
        emit FeeRateUpdated(feeRate, newRate);
        feeRate = newRate;
    }

    function setFeeVault(address newVault) external onlyOwner {
        if (newVault == address(0)) revert InvalidRecipient();
        emit FeeVaultUpdated(feeVault, newVault);
        feeVault = newVault;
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

    function getPaymentDigest(PaymentRequest calldata request) external view returns (bytes32) {
        return _paymentDigest(request);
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

        uint256 fee = (request.amount * feeRate) / BPS_DENOMINATOR;
        uint256 netAmount = request.amount - fee;

        if (fee > 0) {
            (bool feeSent, ) = payable(feeVault).call{ value: fee }("");
            if (!feeSent) revert TransferFailed();
        }

        (bool recipientSent, ) = payable(request.recipient).call{ value: netAmount }("");
        if (!recipientSent) revert TransferFailed();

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
}
