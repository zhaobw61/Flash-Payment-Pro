// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract SharedPayment {
    uint256 public feeRate;
    address public feeVault;
    bool public paused;

    event PaymentReceived(
        bytes32 indexed projectId,
        bytes32 indexed serialNo,
        address indexed payer,
        uint256 amount,
        uint256 fee,
        address token
    );

    function setFeeRate(uint256 newRate) external {
        feeRate = newRate;
    }

    function setFeeVault(address newVault) external {
        feeVault = newVault;
    }

    function pause() external {
        paused = true;
    }

    function unpause() external {
        paused = false;
    }
}
