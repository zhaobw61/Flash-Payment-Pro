// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract DedicatedPayment {
    bytes32 public projectId;
    address public signer;

    event PaymentReceived(
        bytes32 indexed projectId,
        bytes32 indexed serialNo,
        address indexed payer,
        uint256 amount,
        uint256 fee,
        address token
    );

    function initialize(bytes32 newProjectId, address newSigner) external {
        projectId = newProjectId;
        signer = newSigner;
    }
}
