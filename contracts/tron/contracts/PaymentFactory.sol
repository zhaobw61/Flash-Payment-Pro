// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract PaymentFactory {
    event ProjectCreated(bytes32 indexed projectId, address contractAddress, address admin, address signer);

    mapping(bytes32 => address) public projects;

    function createProject(bytes32 projectId, address admin, address signer) external returns (address) {
        projects[projectId] = admin;
        emit ProjectCreated(projectId, admin, admin, signer);
        return admin;
    }

    function getProject(bytes32 projectId) external view returns (address) {
        return projects[projectId];
    }
}
