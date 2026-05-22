/**
 * Single source of truth for all VaultXStaking contract interactions.
 * Exports: pools, stakerInfo, pendingRewards, vtxBalance,
 *          isLoading, stake, unstake, claim, refetch
 */
import { useState, useEffect, useCallback, useRef } from 'react';
import { ethers } from 'ethers';
import { useWeb3React } from '@web3-react/core';
import STAKING_ABI from '../contracts/staking_abi.json';

// ─── Contract addresses (env-injected, set in .env) ───────────────────────────
const STAKING_ADDRESS = import.meta.env.VITE_STAKING_ADDRESS || '';
const VTX_ADDRESS     = import.meta.env.VITE_TOKEN_ADDRESS   || '';

// ─── ERC-20 minimal ABI (approve + allowance + balanceOf) ────────────────────
const ERC20_ABI = [
  'function balanceOf(address owner) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function approve(address spender, uint256 amount) returns (bool)',
];

// ─── Static pool metadata (names, colours) ───────────────────────────────────
export const POOL_META = [
  { id: 0, name: '7-Day Lock',  color: 'var(--cyan)',   lockDays: 7  },
  { id: 1, name: '30-Day Lock', color: 'var(--violet)', lockDays: 30 },
  { id: 2, name: '90-Day Lock', color: 'var(--lime)',   lockDays: 90 },
];

// ─── Null-safe BigNumber formatter ───────────────────────────────────────────
export const fmt = (bn, decimals = 18, precision = 2) => {
  try {
    return parseFloat(ethers.utils.formatUnits(bn, decimals)).toLocaleString('en-US', {
      minimumFractionDigits: precision,
      maximumFractionDigits: precision,
    });
  } catch { return '—'; }
};

// ─── Hook ─────────────────────────────────────────────────────────────────────
export default function useStaking(selectedPoolId) {
  const { account, library } = useWeb3React();

  const [pools,          setPools]          = useState([null, null, null]);
  const [stakerInfo,     setStakerInfo]     = useState(null);
  const [pendingRewards, setPendingRewards] = useState(ethers.BigNumber.from(0));
  const [vtxBalance,     setVtxBalance]     = useState(ethers.BigNumber.from(0));
  const [isLoading,      setIsLoading]      = useState(true);
  const [needsApproval,  setNeedsApproval]  = useState(false);

  // Refs for interval cleanup
  const poolTimerRef    = useRef(null);
  const rewardTimerRef  = useRef(null);

  // ── Contract factory helpers (provider or signer) ────────────────────────
  const getReadContract = useCallback(() => {
    if (!library || !STAKING_ADDRESS) return null;
    return new ethers.Contract(STAKING_ADDRESS, STAKING_ABI, library);
  }, [library]);

  const getWriteContract = useCallback(async () => {
    if (!library || !account || !STAKING_ADDRESS) return null;
    const signer = await library.getSigner();
    return new ethers.Contract(STAKING_ADDRESS, STAKING_ABI, signer);
  }, [library, account]);

  const getTokenRead = useCallback(() => {
    if (!library || !VTX_ADDRESS) return null;
    return new ethers.Contract(VTX_ADDRESS, ERC20_ABI, library);
  }, [library]);

  const getTokenWrite = useCallback(async () => {
    if (!library || !account || !VTX_ADDRESS) return null;
    const signer = await library.getSigner();
    return new ethers.Contract(VTX_ADDRESS, ERC20_ABI, signer);
  }, [library, account]);

  // ── Fetch all three pool infos ─────────────────────────────────────────
  const fetchPools = useCallback(async () => {
    const c = getReadContract();
    if (!c) { setIsLoading(false); return; }
    try {
      const results = await Promise.all(
        [0, 1, 2].map(id => c.getPoolInfo(id))
      );
      setPools(results.map((r, i) => ({
        ...POOL_META[i],
        totalStaked:    r.totalStaked,
        rewardReserve:  r.rewardReserve,
        apy:            r.apy,           // bps (1250 = 12.50%)
        lockPeriod:     r.lockPeriod,    // seconds
        penaltyBps:     r.penaltyBps,    // early exit penalty bps
      })));
    } catch (e) {
      console.error('[useStaking] getPoolInfo failed:', e);
    } finally {
      setIsLoading(false);
    }
  }, [getReadContract]);

  // ── Fetch staker position for selected pool ───────────────────────────
  const fetchStakerInfo = useCallback(async () => {
    if (selectedPoolId === null || !account) { setStakerInfo(null); return; }
    const c = getReadContract();
    if (!c) return;
    try {
      const info = await c.getStakerInfo(selectedPoolId, account);
      setStakerInfo({
        stakedAmount: info.stakedAmount,
        lockExpiry:   info.lockExpiry,   // unix timestamp (BigNumber)
      });
    } catch (e) {
      console.error('[useStaking] getStakerInfo failed:', e);
    }
  }, [selectedPoolId, account, getReadContract]);

  // ── Fetch pending rewards ─────────────────────────────────────────────
  const fetchPendingRewards = useCallback(async () => {
    if (selectedPoolId === null || !account) {
      setPendingRewards(ethers.BigNumber.from(0));
      return;
    }
    const c = getReadContract();
    if (!c) return;
    try {
      const r = await c.pendingRewards(selectedPoolId, account);
      setPendingRewards(r);
    } catch (e) {
      console.error('[useStaking] pendingRewards failed:', e);
    }
  }, [selectedPoolId, account, getReadContract]);

  // ── Fetch VTX wallet balance ──────────────────────────────────────────
  const fetchVtxBalance = useCallback(async () => {
    if (!account) { setVtxBalance(ethers.BigNumber.from(0)); return; }
    const t = getTokenRead();
    if (!t) return;
    try {
      setVtxBalance(await t.balanceOf(account));
    } catch (e) {
      console.error('[useStaking] balanceOf failed:', e);
    }
  }, [account, getTokenRead]);

  // ── Check allowance for a given amount ───────────────────────────────
  const checkAllowance = useCallback(async (amountBN) => {
    if (!account || !STAKING_ADDRESS) return;
    const t = getTokenRead();
    if (!t) return;
    try {
      const allowance = await t.allowance(account, STAKING_ADDRESS);
      setNeedsApproval(allowance.lt(amountBN));
    } catch (e) {
      console.error('[useStaking] allowance check failed:', e);
    }
  }, [account, getTokenRead]);

  // ── Master refetch ────────────────────────────────────────────────────
  const refetch = useCallback(async () => {
    await Promise.all([fetchPools(), fetchStakerInfo(), fetchPendingRewards(), fetchVtxBalance()]);
  }, [fetchPools, fetchStakerInfo, fetchPendingRewards, fetchVtxBalance]);

  // ── Pools: initial load + 20-second auto-refresh 
  useEffect(() => {
    fetchPools();
    clearInterval(poolTimerRef.current);
    poolTimerRef.current = setInterval(fetchPools, 20_000);
    return () => clearInterval(poolTimerRef.current);
  }, [fetchPools]);

  // ── Staker info + balance: when pool or account changes 
  useEffect(() => {
    fetchStakerInfo();
    fetchVtxBalance();
  }, [fetchStakerInfo, fetchVtxBalance]);

  // ── Rewards: 10-second polling when pool selected 
  useEffect(() => {
    fetchPendingRewards();
    clearInterval(rewardTimerRef.current);
    if (selectedPoolId !== null && account) {
      rewardTimerRef.current = setInterval(fetchPendingRewards, 10_000);
    }
    return () => clearInterval(rewardTimerRef.current);
  }, [fetchPendingRewards, selectedPoolId, account]);

  /**
   * stake(poolId, amountBN)
   * 1. Check allowance → if insufficient call approve(MaxUint256)
   * 2. Call stake(poolId, amountBN)
   */
  const stake = useCallback(async (poolId, amountBN) => {
    const tokenWrite = await getTokenWrite();
    const stakingWrite = await getWriteContract();
    if (!tokenWrite || !stakingWrite) throw new Error('Wallet not connected');

    // 1. Allowance check
    const allowance = await tokenWrite.allowance(account, STAKING_ADDRESS);
    if (allowance.lt(amountBN)) {
      const approveTx = await tokenWrite.approve(STAKING_ADDRESS, ethers.constants.MaxUint256);
      await approveTx.wait();
    }

    // 2. Stake
    const tx = await stakingWrite.stake(poolId, amountBN);
    await tx.wait();
    await refetch();
  }, [account, getTokenWrite, getWriteContract, refetch]);

  /**
   * unstake(poolId, amountBN)
   * Lock-expiry confirmation is handled in StakePanel before calling this.
   */
  const unstake = useCallback(async (poolId, amountBN) => {
    const c = await getWriteContract();
    if (!c) throw new Error('Wallet not connected');
    const tx = await c.unstake(poolId, amountBN);
    await tx.wait();
    await refetch();
  }, [getWriteContract, refetch]);

  /**
   * claim(poolId)
   */
  const claim = useCallback(async (poolId) => {
    const c = await getWriteContract();
    if (!c) throw new Error('Wallet not connected');
    const tx = await c.claimRewards(poolId);
    await tx.wait();
    await refetch();
  }, [getWriteContract, refetch]);

  return {
    pools,
    stakerInfo,
    pendingRewards,
    vtxBalance,
    isLoading,
    needsApproval,
    checkAllowance,
    stake,
    unstake,
    claim,
    refetch,
  };
}