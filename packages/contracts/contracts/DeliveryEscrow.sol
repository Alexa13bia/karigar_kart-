// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";

/**
 * @title DeliveryEscrow
 * @notice Holds ERC-20 tokens (USDC) in escrow between a buyer and vendor.
 *         Funds are released to the vendor upon delivery confirmation,
 *         or refunded to the buyer on dispute resolution.
 * @dev Uses OpenZeppelin ReentrancyGuard to prevent reentrancy attacks.
 */
contract DeliveryEscrow is ReentrancyGuard {
    using SafeERC20 for IERC20;

    // ── State ─────────────────────────────────────────────────

    enum EscrowState {
        HELD_IN_ESCROW,
        RELEASED,
        REFUNDED
    }

    address public immutable buyer;
    address public immutable vendor;
    address public immutable token;
    uint256 public immutable amount;
    address public immutable deliveryRelayer;

    EscrowState public state;
    bool public deliveryConfirmed;

    // ── Events ────────────────────────────────────────────────

    event EscrowFunded(address indexed buyer, uint256 amount);
    event DeliveryConfirmed(address indexed confirmedBy);
    event FundsReleased(address indexed vendor, uint256 amount);
    event FundsRefunded(address indexed buyer, uint256 amount);

    // ── Errors ────────────────────────────────────────────────

    error OnlyBuyer();
    error OnlyBuyerOrRelayer();
    error OnlyBuyerOrVendor();
    error InvalidState();
    error AlreadyReleased();
    error AlreadyRefunded();
    error ZeroAddress();
    error ZeroAmount();

    // ── Constructor ───────────────────────────────────────────

    /**
     * @param _buyer Address of the buyer
     * @param _vendor Address of the vendor/maker
     * @param _token Address of the ERC-20 token (e.g., USDC)
     * @param _amount Amount of tokens to hold in escrow
     * @param _deliveryRelayer Address authorized to confirm delivery
     */
    constructor(
        address _buyer,
        address _vendor,
        address _token,
        uint256 _amount,
        address _deliveryRelayer
    ) {
        if (_buyer == address(0)) revert ZeroAddress();
        if (_vendor == address(0)) revert ZeroAddress();
        if (_token == address(0)) revert ZeroAddress();
        if (_amount == 0) revert ZeroAmount();

        buyer = _buyer;
        vendor = _vendor;
        token = _token;
        amount = _amount;
        deliveryRelayer = _deliveryRelayer;
        state = EscrowState.HELD_IN_ESCROW;
    }

    // ── Modifiers ─────────────────────────────────────────────

    modifier onlyBuyer() {
        if (msg.sender != buyer) revert OnlyBuyer();
        _;
    }

    modifier onlyBuyerOrRelayer() {
        if (msg.sender != buyer && msg.sender != deliveryRelayer)
            revert OnlyBuyerOrRelayer();
        _;
    }

    modifier inState(EscrowState _state) {
        if (state != _state) revert InvalidState();
        _;
    }

    // ── External Functions ────────────────────────────────────

    /**
     * @notice Fund the escrow by transferring tokens from the buyer.
     * @dev Buyer must approve this contract to spend `amount` tokens first.
     */
    function fund() external onlyBuyer inState(EscrowState.HELD_IN_ESCROW) nonReentrant {
        IERC20(token).safeTransferFrom(buyer, address(this), amount);
        emit EscrowFunded(buyer, amount);
    }

    /**
     * @notice Confirm delivery and release funds to the vendor.
     * @dev Can be called by the buyer or the authorized delivery relayer.
     *      Prevents double release through state check.
     */
    function confirmDeliveryAndRelease()
        external
        onlyBuyerOrRelayer
        inState(EscrowState.HELD_IN_ESCROW)
        nonReentrant
    {
        if (state == EscrowState.RELEASED) revert AlreadyReleased();

        deliveryConfirmed = true;
        state = EscrowState.RELEASED;

        IERC20(token).safeTransfer(vendor, amount);

        emit DeliveryConfirmed(msg.sender);
        emit FundsReleased(vendor, amount);
    }

    /**
     * @notice Refund the buyer (dispute resolution).
     * @dev Only the buyer can initiate a refund in the current design.
     *      In production, this would be restricted to an admin/arbitrator.
     */
    function refund()
        external
        onlyBuyer
        inState(EscrowState.HELD_IN_ESCROW)
        nonReentrant
    {
        if (state == EscrowState.REFUNDED) revert AlreadyRefunded();

        state = EscrowState.REFUNDED;

        IERC20(token).safeTransfer(buyer, amount);

        emit FundsRefunded(buyer, amount);
    }

    // ── View Functions ────────────────────────────────────────

    function getBalance() external view returns (uint256) {
        return IERC20(token).balanceOf(address(this));
    }

    function getState() external view returns (EscrowState) {
        return state;
    }
}
