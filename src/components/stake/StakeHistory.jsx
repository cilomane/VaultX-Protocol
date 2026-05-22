import { useState, useEffect, useCallback } from 'react';
import { ethers } from 'ethers';
import { useWeb3React } from '@web3-react/core';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Skeleton from '@mui/material/Skeleton';
import Chip from '@mui/material/Chip';
import STAKING_ABI from '../../contracts/staking_abi.json';
import { POOL_META, fmt } from '../../hooks/useStaking';

const STAKING_ADDRESS = import.meta.env.VITE_STAKING_ADDRESS || '';
const ETHERSCAN_BASE  = import.meta.env.VITE_ETHERSCAN_BASE || 'https://sepolia.etherscan.io';
const BLOCKS_BACK = 50_000;

const EVENT_TYPES = {
  Staked:        { label: 'STAKE',   color: 'var(--cyan)'   },
  Unstaked:      { label: 'UNSTAKE', color: 'var(--violet)' },
  RewardsClaimed:{ label: 'CLAIM',   color: 'var(--lime)'   },
};

const HistoryRow = ({ event }) => {
  const meta   = POOL_META[event.poolId] ?? {};
  const etype  = EVENT_TYPES[event.type] ?? { label: event.type, color: 'var(--muted)' };
  const ts     = new Date(event.timestamp * 1000);
  const tsStr  = ts.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' })
    + ' ' + ts.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

  return (
    <Stack direction="row" alignItems="center" gap={1.5}
      sx={{
        py: 1.25, px: 1.5, borderRadius: 1,
        borderBottom: '1px solid rgba(0,212,255,0.05)',
        '&:hover': { background: 'rgba(0,212,255,0.03)' },
        transition: 'background .15s',
      }}>
      <Chip label={etype.label} size="small" sx={{
        fontFamily: 'Fira Code,monospace', fontSize: 8, fontWeight: 700,
        background: `${etype.color}15`, color: etype.color,
        border: `1px solid ${etype.color}30`, height: 20, minWidth: 58,
      }} />

      <Typography sx={{ fontFamily: 'Fira Code,monospace', fontSize: 10, color: meta.color ?? 'var(--muted)', flex: '0 0 80px' }}>
        {meta.name ?? `Pool ${event.poolId}`}
      </Typography>

      <Typography sx={{ fontFamily: 'Orbitron,monospace', fontSize: 11, color: 'var(--text)', flex: 1, fontWeight: 600 }}>
        {fmt(event.amount)} VTX
      </Typography>

      <Typography sx={{ fontFamily: 'Fira Code,monospace', fontSize: 9, color: 'var(--muted)', flex: '0 0 110px', textAlign: 'right' }}>
        {tsStr}
      </Typography>

      <Typography
        component="a"
        href={`${ETHERSCAN_BASE}/tx/${event.txHash}`}
        target="_blank"
        rel="noopener noreferrer"
        sx={{
          fontFamily: 'Fira Code,monospace', fontSize: 9, color: 'var(--cyan)',
          textDecoration: 'none', flex: '0 0 28px', textAlign: 'right',
          '&:hover': { textDecoration: 'underline' },
        }}
      >
        ↗
      </Typography>
    </Stack>
  );
};

const StakeHistory = () => {
  const { account, library } = useWeb3React();
  const [events,  setEvents]  = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchHistory = useCallback(async () => {
    if (!library || !account || !STAKING_ADDRESS) return;
    setLoading(true);
    try {
      const contract   = new ethers.Contract(STAKING_ADDRESS, STAKING_ABI, library);
      const latest     = await library.getBlockNumber();
      const fromBlock  = Math.max(0, latest - BLOCKS_BACK);

      const [stakedEvts, unstakedEvts, claimedEvts] = await Promise.all([
        contract.queryFilter(contract.filters.Staked(account),          fromBlock, 'latest'),
        contract.queryFilter(contract.filters.Unstaked(account),        fromBlock, 'latest'),
        contract.queryFilter(contract.filters.RewardsClaimed(account),  fromBlock, 'latest'),
      ]);

      const allEvts = [
        ...stakedEvts.map(e => ({ ...e, type: 'Staked' })),
        ...unstakedEvts.map(e => ({ ...e, type: 'Unstaked' })),
        ...claimedEvts.map(e => ({ ...e, type: 'RewardsClaimed' })),
      ];

      const withTimestamp = await Promise.all(
        allEvts.map(async (e) => {
          let timestamp = 0;
          try {
            const block = await library.getBlock(e.blockNumber);
            timestamp = block.timestamp;
          } catch {}
          return {
            type:      e.type,
            poolId:    e.args.poolId.toNumber(),
            amount:    e.args.amount,
            txHash:    e.transactionHash,
            blockNum:  e.blockNumber,
            timestamp,
          };
        })
      );

      withTimestamp.sort((a, b) => b.blockNum - a.blockNum);
      setEvents(withTimestamp.slice(0, 20));
    } catch (e) {
      console.error('[StakeHistory] queryFilter failed:', e);
    } finally {
      setLoading(false);
    }
  }, [account, library]);

  useEffect(() => { fetchHistory(); }, [fetchHistory]);

  if (!account) return null;

  return (
    <Box sx={{
      p: '24px',
      borderRadius: 2,
      background: 'rgba(6,16,32,0.85)',
      border: '1px solid rgba(0,212,255,0.1)',
      backdropFilter: 'blur(12px)',
      mt: 3,
    }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
        <Typography sx={{ fontFamily: 'Orbitron,monospace', fontSize: 11, color: 'var(--cyan)', letterSpacing: '.2em', textTransform: 'uppercase' }}>
          ◈ Transaction History
        </Typography>
        <Typography
          onClick={fetchHistory}
          sx={{
            fontFamily: 'Fira Code,monospace', fontSize: 9, color: 'var(--cyan)',
            letterSpacing: '.1em', cursor: 'pointer', textTransform: 'uppercase',
            '&:hover': { textDecoration: 'underline' },
          }}
        >
          {loading ? '…' : '⟳ REFRESH'}
        </Typography>
      </Stack>

      <Stack direction="row" gap={1.5} px={1.5} mb={0.5}>
        {['TYPE', 'POOL', 'AMOUNT', 'TIME', ''].map((h, i) => (
          <Typography key={i} sx={{
            fontFamily: 'Fira Code,monospace', fontSize: 8, color: 'var(--muted)', letterSpacing: '.14em',
            flex: i === 0 ? '0 0 58px' : i === 1 ? '0 0 80px' : i === 2 ? 1 : i === 3 ? '0 0 110px' : '0 0 28px',
            textAlign: i === 3 || i === 4 ? 'right' : 'left',
          }}>{h}</Typography>
        ))}
      </Stack>

      {loading ? (
        [1,2,3,4].map(i => (
          <Skeleton key={i} variant="rounded" height={40} sx={{ bgcolor: 'rgba(255,255,255,0.04)', mb: 0.5 }} />
        ))
      ) : events.length === 0 ? (
        <Typography sx={{ fontFamily: 'Fira Code,monospace', fontSize: 11, color: 'var(--muted)', textAlign: 'center', py: 4 }}>
          No transactions found in recent blocks.
        </Typography>
      ) : (
        events.map((e, i) => <HistoryRow key={i} event={e} />)
      )}
    </Box>
  );
};

export default StakeHistory;