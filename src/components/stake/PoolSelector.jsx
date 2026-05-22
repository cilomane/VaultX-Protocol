import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Box from '@mui/material/Box';
import Chip from '@mui/material/Chip';
import { fmt, POOL_META } from '../../hooks/useStaking';

const StatRow = ({ label, value, color }) => (
  <Stack direction="row" justifyContent="space-between" alignItems="center"
    sx={{ py: 0.75, borderBottom: '1px solid rgba(0,212,255,0.06)' }}>
    <Typography sx={{ fontFamily: 'Fira Code,monospace', fontSize: 11, color: 'var(--muted)', letterSpacing: '.08em' }}>
      {label}
    </Typography>
    <Typography sx={{ fontFamily: 'Fira Code,monospace', fontSize: 12, color: color || 'var(--text)', fontWeight: 600 }}>
      {value}
    </Typography>
  </Stack>
);

const PoolCard = ({ pool, isLoading, isActive, onClick }) => {
  const meta = POOL_META[pool?.id ?? 0];
  const color = meta?.color ?? 'var(--cyan)';

  return (
    <Card
      onClick={onClick}
      sx={{
        flex: '1 1 280px',
        background: isActive
          ? `linear-gradient(135deg, ${color}18, rgba(6,16,32,0.95))`
          : 'rgba(6,16,32,0.85)',
        border: `1px solid ${isActive ? color : 'rgba(0,212,255,0.1)'}`,
        borderRadius: 2,
        cursor: 'pointer',
        transition: 'all 0.25s ease',
        backdropFilter: 'blur(12px)',
        position: 'relative',
        overflow: 'visible',
        '&:hover': {
          border: `1px solid ${color}`,
          transform: 'translateY(-2px)',
          boxShadow: `0 8px 32px ${color}20`,
        },
      }}
    >
      {isActive && (
        <Box sx={{
          position: 'absolute', top: 0, left: 20, right: 20, height: 2,
          background: `linear-gradient(90deg, transparent, ${color}, transparent)`,
          borderRadius: 1,
        }} />
      )}

      <CardContent sx={{ p: '20px !important' }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
          {isLoading
            ? <Skeleton variant="text" width={100} sx={{ bgcolor: 'rgba(255,255,255,0.07)' }} />
            : <Typography sx={{ fontFamily: 'Orbitron,monospace', fontSize: 13, color, fontWeight: 700, letterSpacing: '.1em' }}>
                {meta?.name}
              </Typography>
          }
          {isLoading
            ? <Skeleton variant="rounded" width={60} height={22} sx={{ bgcolor: 'rgba(255,255,255,0.07)' }} />
            : <Chip
                label={pool ? `${(pool.apy.toNumber() / 100).toFixed(1)}% APY` : '—'}
                size="small"
                sx={{
                  fontFamily: 'Fira Code,monospace', fontSize: 10, fontWeight: 700,
                  background: `${color}20`, color, border: `1px solid ${color}40`,
                  height: 22,
                }}
              />
          }
        </Stack>

        {isLoading ? (
          [1,2,3,4].map(i => (
            <Skeleton key={i} variant="text" height={32} sx={{ bgcolor: 'rgba(255,255,255,0.05)', mb: 0.5 }} />
          ))
        ) : (
          <>
            <StatRow label="TOTAL STAKED"    value={pool ? `${fmt(pool.totalStaked)} VTX`    : '—'} color={color} />
            <StatRow label="REWARD RESERVE"  value={pool ? `${fmt(pool.rewardReserve)} VTX`  : '—'} />
            <StatRow label="LOCK PERIOD"     value={pool ? `${meta?.lockDays}d`               : '—'} />
            <StatRow label="EARLY PENALTY"   value={pool ? `${(pool.penaltyBps.toNumber()/100).toFixed(1)}%` : '—'} />
          </>
        )}

        {!isLoading && (
          <Typography sx={{
            fontFamily: 'Fira Code,monospace', fontSize: 9, color: isActive ? color : 'var(--muted)',
            letterSpacing: '.14em', textTransform: 'uppercase', mt: 2, textAlign: 'center',
            opacity: isActive ? 1 : 0.5,
          }}>
            {isActive ? '◆ SELECTED' : 'CLICK TO SELECT'}
          </Typography>
        )}
      </CardContent>
    </Card>
  );
};

const PoolSelector = ({ pools, isLoading, selectedPoolId, onSelectPool }) => (
  <Box>
    <Typography sx={{
      fontFamily: 'Orbitron,monospace', fontSize: 11, color: 'var(--cyan)',
      letterSpacing: '.2em', textTransform: 'uppercase', mb: 2,
    }}>
      ◈ Select Staking Pool
    </Typography>
    <Stack direction="row" flexWrap="wrap" gap={2}>
      {[0, 1, 2].map(id => (
        <PoolCard
          key={id}
          pool={pools[id]}
          isLoading={isLoading}
          isActive={selectedPoolId === id}
          onClick={() => onSelectPool(id)}
        />
      ))}
    </Stack>
  </Box>
);

export default PoolSelector;