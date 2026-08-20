// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./DeliveryEscrow.sol";

/**
 * @title EscrowFactory
 * @notice Factory for creating DeliveryEscrow instances.
 *         Each custom order creates a new escrow contract.
 */
contract EscrowFactory {
    // ── State ─────────────────────────────────────────────────

    address public immutable defaultRelayer;
    address[] public allEscrows;

    // Mapping: buyer => vendor => list of escrow addresses
    mapping(address => mapping(address => address[])) public escrowsByPair;

    // ── Events ────────────────────────────────────────────────

    event EscrowCreated(
        address indexed escrowAddress,
        address indexed buyer,
        address indexed vendor,
        address token,
        uint256 amount
    );

    // ── Constructor ───────────────────────────────────────────

    /**
     * @param _defaultRelayer The default delivery relayer address
     */
    constructor(address _defaultRelayer) {
        require(_defaultRelayer != address(0), "Invalid relayer");
        defaultRelayer = _defaultRelayer;
    }

    // ── External Functions ────────────────────────────────────

    /**
     * @notice Create a new DeliveryEscrow instance.
     * @param _vendor Address of the vendor/maker
     * @param _token Address of the ERC-20 token (e.g., USDC)
     * @param _amount Amount of tokens for the escrow
     * @return escrowAddress The address of the newly deployed escrow contract
     */
    function createEscrow(
        address _vendor,
        address _token,
        uint256 _amount
    ) external returns (address escrowAddress) {
        return createEscrowWithRelayer(_vendor, _token, _amount, defaultRelayer);
    }

    /**
     * @notice Create a new DeliveryEscrow with a custom relayer.
     * @param _vendor Address of the vendor/maker
     * @param _token Address of the ERC-20 token (e.g., USDC)
     * @param _amount Amount of tokens for the escrow
     * @param _relayer Address of the delivery relayer
     * @return escrowAddress The address of the newly deployed escrow contract
     */
    function createEscrowWithRelayer(
        address _vendor,
        address _token,
        uint256 _amount,
        address _relayer
    ) public returns (address escrowAddress) {
        DeliveryEscrow escrow = new DeliveryEscrow(
            msg.sender, // buyer = caller
            _vendor,
            _token,
            _amount,
            _relayer
        );

        escrowAddress = address(escrow);
        allEscrows.push(escrowAddress);
        escrowsByPair[msg.sender][_vendor].push(escrowAddress);

        emit EscrowCreated(escrowAddress, msg.sender, _vendor, _token, _amount);

        return escrowAddress;
    }

    // ── View Functions ────────────────────────────────────────

    function getEscrowCount() external view returns (uint256) {
        return allEscrows.length;
    }

    function getEscrowsByPair(
        address _buyer,
        address _vendor
    ) external view returns (address[] memory) {
        return escrowsByPair[_buyer][_vendor];
    }

    function getAllEscrows() external view returns (address[] memory) {
        return allEscrows;
    }
}
