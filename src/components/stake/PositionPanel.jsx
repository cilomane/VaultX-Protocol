import { useState, useEffect } from 'react';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import LinearProgress from '@mui/material/LinearProgress';
import Chip from '@mui/material/Chip';
import { fmt, POOL_META } from '../../hooks/useStaking';

const useCountdown = (unixExpiry) => {
  const [remaining, setRemaining] = useState(0);
  useEffect(() => {
    const tick = () => {
      const diff = Number(unixExpiry) - Math.floor(Date.now() / 1000);
      setRemaining(Math.max(0, diff));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [unixExpiry]);
  return remaining;
};

const formatCountdown = (secs) => {
  if (secs <= 0) return 'UNLOCKED';
  const d = Math.floor(secs / 86400);
  const h = Math.floor((secs % 86400) / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (d > 0) return `${d}d ${h}h ${m}m`;
  return `${h}h ${m}m ${s}s`;
};

const StatBox = ({ label, value, sub, color = 'var(--cyan)', pulse }) => (
  <Box sx={{
    flex: '1 1 160px',
    p: '18px 20px',
    borderRadius: 2,
    background: `${color}08`,
    border: `1px solid ${color}20`,
    position: 'relative',
    overflow: 'hidden',
  }}>
    {pulse && (
      <Box sx={{
        position: 'absolute', top: 8, right: 8, width: 6, height: 6,
        borderRadius: '50%', background: color,
        animation: 'pulseDot 2s infinite',
        '@keyframes pulseDot': {
          '0%,100%': { opacity: 1, transform: 'scale(1)' },
          '50%': { opacity: 0.4, transform: 'scale(1.4)' },
        },
      }} />
    )}
    <Typography sx={{ fontFamily: 'Fira Code,monospace', fontSize: 9, color: 'var(--muted)', letterSpacing: '.18em', textTransform: 'uppercase', mb: 1 }}>
      {label}
    </Typography>
    <Typography sx={{ fontFamily: 'Orbitron,monospace', fontSize: 18, color, fontWeight: 700, lineHeight: 1.1 }}>
      {value}
    </Typography>
    {sub && (
      <Typography sx={{ fontFamily: 'Fira Code,monospace', fontSize: 9, color: 'var(--muted)', mt: 0.5 }}>
        {sub}
      </Typography>
    )}
  </Box>
);

const PositionPanel = ({ selectedPoolId, stakerInfo, pendingRewards, vtxBalance }) => {
  const meta       = POOL_META[selectedPoolId] ?? POOL_META[0];
  const color      = meta.color;
  const remaining  = useCountdown(stakerInfo?.lockExpiry ?? 0);
  const isUnlocked = remaining === 0;

  const lockPct = stakerInfo?.lockExpiry
    ? Math.max(0, Math.min(100, 100 - (remaining / (meta.lockDays * 86400)) * 100))
    : 0;

  return (
    <Box sx={{
      p: '24px',
      borderRadius: 2,
      background: 'rgba(6,16,32,0.85)',
      border: `1px solid ${color}20`,
      backdropFilter: 'blur(12px)',
      animation: 'fadeSlideIn .35s ease',
      '@keyframes fadeSlideIn': {
        from: { opacity: 0, transform: 'translateY(12px)' },
        to:   { opacity: 1, transform: 'none' },
      },
    }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2.5}>
        <Typography sx={{ fontFamily: 'Orbitron,monospace', fontSize: 11, color, letterSpacing: '.2em', textTransform: 'uppercase' }}>
          ◈ Your Position — {meta.name}
        </Typography>
        <Chip
          label={isUnlocked ? 'UNLOCKED' : 'LOCKED'}
          size="small"
          sx={{
            fontFamily: 'Fira Code,monospace', fontSize: 9, fontWeight: 700,
            background: isUnlocked ? 'rgba(200,230,58,0.12)' : 'rgba(123,97,255,0.12)',
            color: isUnlocked ? 'var(--lime)' : 'var(--violet)',
            border: `1px solid ${isUnlocked ? 'rgba(200,230,58,0.3)' : 'rgba(123,97,255,0.3)'}`,
          }}
        />
      </Stack>

      <Stack direction="row" flexWrap="wrap" gap={1.5} mb={2.5}>
        <StatBox
          label="Staked Amount"
          value={stakerInfo ? `${fmt(stakerInfo.stakedAmount)} VTX` : '0.00 VTX'}
          color={color}
        />
        <StatBox
          label="Pending Rewards"
          value={`${fmt(pendingRewards)} VTX`}
          sub="Updates every 10s"
          color="var(--lime)"
          pulse
        />
        <StatBox
          label="Wallet Balance"
          value={`${fmt(vtxBalance)} VTX`}
          color="var(--muted)"
        />
      </Stack>

      <Box>
        <Stack direction="row" justifyContent="space-between" alignItems="center" mb={0.75}>
          <Typography sx={{ fontFamily: 'Fira Code,monospace', fontSize: 9, color: 'var(--muted)', letterSpacing: '.14em', textTransform: 'uppercase' }}>
            Lock Expiry
          </Typography>
          <Typography sx={{ fontFamily: 'Orbitron,monospace', fontSize: 12, color: isUnlocked ? 'var(--lime)' : color, fontWeight: 700 }}>
            {stakerInfo ? formatCountdown(remaining) : '—'}
          </Typography>
        </Stack>
        <LinearProgress
          variant="determinate"
          value={lockPct}
          sx={{
            height: 4, borderRadius: 2,
            background: 'rgba(0,212,255,0.08)',
            '& .MuiLinearProgress-bar': {
              background: isUnlocked
                ? 'linear-gradient(90deg, var(--lime), var(--cyan))'
                : `linear-gradient(90deg, ${color}80, ${color})`,
              borderRadius: 2,
            },
          }}
        />
      </Box>
    </Box>
  );
};

export default PositionPanel;