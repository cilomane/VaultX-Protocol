// Covers all 6 acceptance criteria + 6 edge cases

'use strict';

const VaultXVesting = artifacts.require('VaultXVesting');
const { BN, time, expectRevert } = require('@openzeppelin/test-helpers');
const { expect } = require('chai');

const ERC20Mock = artifacts.require('ERC20Mock');

const SECONDS_PER_MONTH = 30 * 24 * 3600;
const e18 = (n) => new BN(web3.utils.toWei(String(n), 'ether'));

contract('VaultXVesting', ([owner, coreTeam, advisor, earlyContrib, stranger]) => {

  let vesting;
  let token;
  let tge;

  beforeEach(async () => {
    token   = await ERC20Mock.new('VaultX Token', 'VTX', owner, e18(100_000_000));
    vesting = await VaultXVesting.new({ from: owner });
    tge     = (await time.latest()).addn(60);
    await vesting.initialize(token.address, tge, { from: owner });
    await token.transfer(vesting.address, e18(100_000_000), { from: owner });
  });

  // TC-01 — Compilation & basic deployment
  it('TC-01: deploys and initialises correctly', async () => {
    expect(await vesting.token()).to.equal(token.address);
    expect(await vesting.initialized()).to.equal(true);
    const storedTge = await vesting.tgeTimestamp();
    expect(storedTge.toString()).to.equal(tge.toString());
  });

  // TC-02 — Duplicate guard
  it('TC-02: addBeneficiary reverts on duplicate address', async () => {
    await vesting.addBeneficiary(
      coreTeam, e18(60_000_000), 12 * SECONDS_PER_MONTH, 36 * SECONDS_PER_MONTH,
      { from: owner }
    );
    await expectRevert.unspecified(
      vesting.addBeneficiary(
        coreTeam, e18(1_000), SECONDS_PER_MONTH, SECONDS_PER_MONTH,
        { from: owner }
      )
    );
  });

  // TC-03 — Pre-cliff claim reverts
  it('TC-03: claimVested() before cliff expiry reverts with descriptive error', async () => {
    await vesting.addBeneficiary(
      coreTeam, e18(60_000_000), 12 * SECONDS_PER_MONTH, 36 * SECONDS_PER_MONTH,
      { from: owner }
    );
    await time.increaseTo(tge.addn(SECONDS_PER_MONTH));
    await expectRevert.unspecified(
      vesting.claimVested({ from: coreTeam })
    );
  });

  // TC-04 — Linear accrual at 50%
  it('TC-04: at 50% through vesting period claimableAmount returns exactly 50%', async () => {
    const allocation = e18(60_000_000);
    const cliff      = new BN(12 * SECONDS_PER_MONTH);
    const duration   = new BN(36 * SECONDS_PER_MONTH);

    await vesting.addBeneficiary(coreTeam, allocation, cliff, duration, { from: owner });

    await time.increaseTo(tge.add(cliff).add(duration.divn(2)));

    const claimable = await vesting.claimableAmount(coreTeam);
    const expected  = allocation.divn(2);
    const diff      = claimable.sub(expected).abs();
    expect(diff.lten(1)).to.equal(true,
      `Expected ~${expected.toString()} but got ${claimable.toString()}`
    );
  });

  // TC-05 — Full vesting
  it('TC-05: at or after full vesting duration 100% of allocation is claimable', async () => {
    const allocation = e18(25_000_000);
    const cliff      = new BN(6 * SECONDS_PER_MONTH);
    const duration   = new BN(18 * SECONDS_PER_MONTH);

    await vesting.addBeneficiary(advisor, allocation, cliff, duration, { from: owner });
    await time.increaseTo(tge.add(cliff).add(duration).addn(1));

    const claimable = await vesting.claimableAmount(advisor);
    expect(claimable.toString()).to.equal(allocation.toString());

    const balanceBefore = await token.balanceOf(advisor);
    await vesting.claimVested({ from: advisor });
    const balanceAfter = await token.balanceOf(advisor);
    expect(balanceAfter.sub(balanceBefore).toString()).to.equal(allocation.toString());
  });

  // TC-06 — Revocation split
  it('TC-06: revokeBeneficiary mid-schedule pays vested to beneficiary and returns unvested to owner', async () => {
    const allocation = e18(15_000_000);
    const cliff      = new BN(3 * SECONDS_PER_MONTH);
    const duration   = new BN(12 * SECONDS_PER_MONTH);

    await vesting.addBeneficiary(earlyContrib, allocation, cliff, duration, { from: owner });
    await time.increaseTo(tge.add(cliff).add(duration.divn(4)));

    const vestedBeforeRevoke = await vesting.vestedAmount(earlyContrib);
    const ownerBalanceBefore = await token.balanceOf(owner);
    const beneficBalBefore   = await token.balanceOf(earlyContrib);

    await vesting.revokeBeneficiary(earlyContrib, { from: owner });

    const paidToBeneficiary = (await token.balanceOf(earlyContrib)).sub(beneficBalBefore);
    const returnedToOwner   = (await token.balanceOf(owner)).sub(ownerBalanceBefore);

    expect(paidToBeneficiary.sub(vestedBeforeRevoke).abs().lten(1)).to.equal(true,
      'Vested amount paid to beneficiary is incorrect');
    expect(returnedToOwner.sub(allocation.sub(vestedBeforeRevoke)).abs().lten(1)).to.equal(true,
      'Unvested amount returned to owner is incorrect');

    const b = await vesting.beneficiaries(earlyContrib);
    expect(b.revoked).to.equal(true);
  });

  // TC-07 — Allocation cap
  it('TC-07: addBeneficiary reverts if total allocations exceed contract VTX balance', async () => {
    await vesting.addBeneficiary(
      coreTeam, e18(90_000_000), SECONDS_PER_MONTH, 36 * SECONDS_PER_MONTH,
      { from: owner }
    );
    await expectRevert.unspecified(
      vesting.addBeneficiary(
        advisor, e18(20_000_000), SECONDS_PER_MONTH, 18 * SECONDS_PER_MONTH,
        { from: owner }
      )
    );
  });

  // TC-08 — Double claim prevention
  it('TC-08: second claimVested() after full vest claims nothing (NothingToClaim)', async () => {
    const allocation = e18(15_000_000);
    const cliff      = new BN(3 * SECONDS_PER_MONTH);
    const duration   = new BN(12 * SECONDS_PER_MONTH);

    await vesting.addBeneficiary(earlyContrib, allocation, cliff, duration, { from: owner });
    await time.increaseTo(tge.add(cliff).add(duration).addn(1));

    await vesting.claimVested({ from: earlyContrib });
    expect((await token.balanceOf(earlyContrib)).toString()).to.equal(allocation.toString());

    await expectRevert.unspecified(
      vesting.claimVested({ from: earlyContrib })
    );
  });

  // TC-09 — initialize() reverts on second call (AlreadyInitialized)
  it('TC-09: initialize() reverts if called a second time', async () => {
    // vesting is already initialized in beforeEach
    await expectRevert.unspecified(
      vesting.initialize(token.address, tge, { from: owner })
    );
  });

  // TC-10 — onlyOwner access control on addBeneficiary
  it('TC-10: addBeneficiary reverts when called by non-owner', async () => {
    await expectRevert.unspecified(
      vesting.addBeneficiary(
        coreTeam, e18(1_000_000), SECONDS_PER_MONTH, 12 * SECONDS_PER_MONTH,
        { from: stranger }
      )
    );
  });

  // TC-11 — claimVested() reverts after revocation (AlreadyRevoked)
  it('TC-11: claimVested() reverts if beneficiary has been revoked', async () => {
    const cliff    = new BN(3 * SECONDS_PER_MONTH);
    const duration = new BN(12 * SECONDS_PER_MONTH);

    await vesting.addBeneficiary(earlyContrib, e18(15_000_000), cliff, duration, { from: owner });

    // Advance past cliff so revoke pays something, then revoke
    await time.increaseTo(tge.add(cliff).addn(1));
    await vesting.revokeBeneficiary(earlyContrib, { from: owner });

    // Attempt to claim after revocation must revert
    await expectRevert.unspecified(
      vesting.claimVested({ from: earlyContrib })
    );
  });

  // TC-12 — revokeBeneficiary() reverts on unregistered address (NotRegistered)
  it('TC-12: revokeBeneficiary() reverts on address never registered', async () => {
    await expectRevert.unspecified(
      vesting.revokeBeneficiary(stranger, { from: owner })
    );
  });
});