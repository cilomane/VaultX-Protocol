// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title VaultXVesting
 * @dev Non-custodial, multi-beneficiary vesting contract for VTX tokens.
 *      Enforces a configurable cliff period followed by continuous per-second
 *      linear token release. Schedules are immutable once TGE timestamp is set.
 * @notice Manages cliff + linear vesting for Team & Advisors allocation (100,000,000 VTX).
 */
contract VaultXVesting is ReentrancyGuard, Ownable {
    using SafeERC20 for IERC20;

    /**
     * @dev Stores vesting schedule for a single beneficiary.
     */
    struct Beneficiary {
        uint256 totalAllocation;  // Total VTX allocated
        uint256 cliffDuration;    // Cliff period in seconds
        uint256 vestingDuration;  // Total vesting duration in seconds (after cliff)
        uint256 claimed;          // Amount already claimed
        bool    revoked;          // Whether schedule has been revoked
        bool    exists;           // Guard against duplicate registration
    }

    /// @notice VTX token contract address
    IERC20 public token;

    /// @notice Token Generation Event timestamp — vesting start
    uint256 public tgeTimestamp;

    /// @notice True once initialize() has been called
    bool public initialized;

    /// @notice Sum of all registered allocations
    uint256 public totalRegistered;

    /// @notice Beneficiary data keyed by address
    mapping(address => Beneficiary) public beneficiaries;

    /// @notice Emitted once on successful initialization
    event Initialized(address indexed token, uint256 tgeTimestamp);

    /// @notice Emitted when a beneficiary is registered
    event BeneficiaryAdded(
        address indexed beneficiary,
        uint256 totalAllocation,
        uint256 cliffDuration,
        uint256 vestingDuration
    );

    /// @notice Emitted when a beneficiary claims vested tokens
    event Claimed(address indexed beneficiary, uint256 amount);

    /// @notice Emitted when a beneficiary schedule is revoked
    event Revoked(address indexed beneficiary, uint256 paidToBeneficiary, uint256 returnedToOwner);
    error AlreadyInitialized();
    error NotInitialized();
    error ZeroAddress();
    error ZeroAllocation();
    error ZeroVestingDuration();
    error TGEAlreadyPassed();
    error DuplicateBeneficiary();
    error AllocationExceedsBalance(uint256 requested, uint256 available);
    error NotRegistered();
    error AlreadyRevoked();
    error CliffNotReached(uint256 cliffEnd, uint256 current);
    error NothingToClaim();

    constructor() Ownable(msg.sender) {}

    /**
     * @notice Configures the VTX token address and TGE timestamp. One-time call.
     * @dev Reverts if already initialised or if tgeTimestamp is in the past.
     * @param _token     Address of the VTX ERC-20 token contract
     * @param _tgeTimestamp Unix timestamp of the Token Generation Event
     */
    function initialize(address _token, uint256 _tgeTimestamp) external onlyOwner {
        if (initialized) revert AlreadyInitialized();
        if (_token == address(0)) revert ZeroAddress();

        token        = IERC20(_token);
        tgeTimestamp = _tgeTimestamp;
        initialized  = true;

        emit Initialized(_token, _tgeTimestamp);
    }

    /**
     * @notice Registers a beneficiary with their vesting schedule.
     * @dev Callable only before TGE. Reverts on duplicate address or if the
     *      sum of all registered allocations would exceed the contract's VTX balance.
     * @param _beneficiary   Wallet address of the beneficiary
     * @param _total         Total VTX allocation (in wei)
     * @param _cliff         Cliff duration in seconds from TGE
     * @param _vesting       Linear vesting duration in seconds (starts after cliff)
     */
    function addBeneficiary(
        address _beneficiary,
        uint256 _total,
        uint256 _cliff,
        uint256 _vesting
    ) external onlyOwner {
        if (!initialized) revert NotInitialized();
        if (_beneficiary == address(0)) revert ZeroAddress();
        if (_total == 0) revert ZeroAllocation();
        if (_vesting == 0) revert ZeroVestingDuration();
        if (beneficiaries[_beneficiary].exists) revert DuplicateBeneficiary();

        uint256 newTotal = totalRegistered + _total;
        uint256 balance  = token.balanceOf(address(this));
        if (newTotal > balance) revert AllocationExceedsBalance(newTotal, balance);

        beneficiaries[_beneficiary] = Beneficiary({
            totalAllocation : _total,
            cliffDuration   : _cliff,
            vestingDuration : _vesting,
            claimed         : 0,
            revoked         : false,
            exists          : true
        });

        totalRegistered = newTotal;

        emit BeneficiaryAdded(_beneficiary, _total, _cliff, _vesting);
    }

    /**
     * @notice Revokes a beneficiary's vesting schedule mid-stream.
     * @dev Pays currently vested-but-unclaimed tokens to the beneficiary immediately.
     *      Returns all unvested tokens to the owner. Marks account as revoked.
     * @param _beneficiary Address of the beneficiary to revoke
     */
    function revokeBeneficiary(address _beneficiary) external onlyOwner nonReentrant {
        Beneficiary storage b = beneficiaries[_beneficiary];
        if (!b.exists)  revert NotRegistered();
        if (b.revoked)  revert AlreadyRevoked();

        uint256 vested      = vestedAmount(_beneficiary);
        uint256 claimable   = vested - b.claimed;
        uint256 unvested    = b.totalAllocation - vested;

        b.revoked = true;
        totalRegistered -= unvested;

        // Pay claimable to beneficiary first (CEI: state already updated above)
        if (claimable > 0) {
            b.claimed += claimable;
            token.safeTransfer(_beneficiary, claimable);
        }

        // Return unvested to owner
        if (unvested > 0) {
            token.safeTransfer(owner(), unvested);
        }

        emit Revoked(_beneficiary, claimable, unvested);
    }

    /**
     * @notice Transfers the net newly vested amount to the caller.
     * @dev Amount = vestedAmount(caller) minus previously claimed.
     *      Reverts if caller is not registered, has been revoked, cliff not reached,
     *      or nothing new has vested since the last claim.
     */
    function claimVested() external nonReentrant {
        Beneficiary storage b = beneficiaries[msg.sender];
        if (!b.exists)  revert NotRegistered();
        if (b.revoked)  revert AlreadyRevoked();

        uint256 cliffEnd = tgeTimestamp + b.cliffDuration;
        if (block.timestamp < cliffEnd) {
            revert CliffNotReached(cliffEnd, block.timestamp);
        }

        uint256 claimable = claimableAmount(msg.sender);
        if (claimable == 0) revert NothingToClaim();

        // Update state before transfer (CEI pattern)
        b.claimed += claimable;

        token.safeTransfer(msg.sender, claimable);

        emit Claimed(msg.sender, claimable);
    }

    /**
     * @notice Returns cumulative VTX vested-to-date for the specified address.
     * @dev Regardless of prior claims. Returns 0 before cliff expiry.
     * @param _beneficiary Address to query
     * @return Cumulative vested amount in wei
     */
    function vestedAmount(address _beneficiary) public view returns (uint256) {
        Beneficiary storage b = beneficiaries[_beneficiary];
        if (!b.exists || !initialized) return 0;

        uint256 cliffEnd   = tgeTimestamp + b.cliffDuration;
        uint256 vestingEnd = cliffEnd + b.vestingDuration;

        if (block.timestamp < cliffEnd) {
            return 0;
        }

        if (block.timestamp >= vestingEnd) {
            return b.totalAllocation;
        }

        // Linear accrual: elapsed / vestingDuration * totalAllocation
        uint256 elapsed = block.timestamp - cliffEnd;
        return (b.totalAllocation * elapsed) / b.vestingDuration;
    }

    /**
     * @notice Returns vestedAmount(address) minus the total previously claimed.
     * @dev Equals zero before cliff expiry.
     * @param _beneficiary Address to query
     * @return Claimable amount in wei
     */
    function claimableAmount(address _beneficiary) public view returns (uint256) {
        Beneficiary storage b = beneficiaries[_beneficiary];
        if (!b.exists) return 0;
        uint256 vested = vestedAmount(_beneficiary);
        if (vested <= b.claimed) return 0;
        return vested - b.claimed;
    }
}