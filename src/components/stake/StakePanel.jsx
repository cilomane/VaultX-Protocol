import { useState, useEffect } from 'react';
import { ethers } from 'ethers';
import Box from '@mui/material/Box';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Button from '@mui/material/Button';
import Typography from '@mui/material/Typography';
import CircularProgress from '@mui/material/CircularProgress';
import Dialog from '@mui/material/Dialog';
import DialogTitle from '@mui/material/DialogTitle';
import DialogContent from '@mui/material/DialogContent';
import DialogActions from '@mui/material/DialogActions';
import Alert from '@mui/material/Alert';
import InputAdornment from '@mui/material/InputAdornment';
import { fmt, POOL_META } from '../../hooks/useStaking';

const tabSx = (color) => ({
  fontFamily: 'Orbitron,monospace', fontSize: 10, letterSpacing: '.16em',
  color: 'var(--muted)', minWidth: 80,
  '&.Mui-selected': { color },
});

const ActionButton = ({ onClick, disabled, loading, color, children }) => (
  <Button
    fullWidth
    onClick={onClick}
    disabled={disabled || loading}
    sx={{
      fontFamily: 'Orbitron,monospace', fontSize: 11, letterSpacing: '.12em',
      py: 1.5,
      background: loading || disabled ? 'rgba(255,255,255,0.04)' : `linear-gradient(135deg, ${color}30, ${color}15)`,
      border: `1px solid ${loading || disabled ? 'rgba(255,255,255,0.08)' : color + '60'}`,
      color: loading || disabled ? 'var(--muted)' : color,
      borderRadius: 1,
      transition: 'all .2s',
      '&:hover:not(:disabled)': { background: `${color}25`, boxShadow: `0 0 20px ${color}30` },
    }}
  >
    {loading ? <CircularProgress size={16} sx={{ color }} /> : children}
  </Button>
);

const StakeTab = ({ poolId, vtxBalance, stake, checkAllowance, needsApproval, color }) => {
  const [amount,  setAmount]  = useState('');
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState('');

  const amountBN = () => {
    try { return ethers.utils.parseUnits(amount || '0', 18); } catch { return null; }
  };

  useEffect(() => {
    const bn = amountBN();
    if (bn && bn.gt(0)) checkAllowance(bn);
  }, [amount]);

  const handleMax = () => setAmount(ethers.utils.formatUnits(vtxBalance, 18));

  const handleStake = async () => {
    const bn = amountBN();
    if (!bn || bn.lte(0)) { setError('Enter a valid amount'); return; }
    if (bn.gt(vtxBalance)) { setError('Insufficient VTX balance'); return; }
    setError(''); setLoading(true);
    try {
      await stake(poolId, bn);
      setAmount('');
    } catch (e) {
      setError(e?.reason || e?.message || 'Transaction failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Stack spacing={2} mt={1}>
      <TextField
        type="number"
        label="Amount to stake"
        value={amount}
        onChange={e => setAmount(e.target.value)}
        fullWidth
        inputProps={{ min: 0, step: 'any' }}
        InputProps={{
          endAdornment: (
            <InputAdornment position="end">
              <Button size="small" onClick={handleMax}
                sx={{ fontFamily: 'Fira Code,monospace', fontSize: 9, color, minWidth: 0, px: 1 }}>
                MAX
              </Button>
              <Typography sx={{ fontFamily: 'Fira Code,monospace', fontSize: 11, color: 'var(--muted)', ml: 0.5 }}>VTX</Typography>
            </InputAdornment>
          ),
        }}
        sx={inputSx}
      />
      <Typography sx={{ fontFamily: 'Fira Code,monospace', fontSize: 10, color: 'var(--muted)' }}>
        Balance: {fmt(vtxBalance)} VTX
      </Typography>
      {error && <Alert severity="error" sx={{ fontSize: 11 }}>{error}</Alert>}
      {needsApproval && (
        <Alert severity="info" sx={{ fontFamily: 'Fira Code,monospace', fontSize: 10 }}>
          Allowance insufficient — Approve step will execute automatically before staking.
        </Alert>
      )}
      <ActionButton onClick={handleStake} loading={loading} color={color}>
        {needsApproval ? 'APPROVE & STAKE' : 'STAKE VTX'}
      </ActionButton>
    </Stack>
  );
};

const UnstakeTab = ({ poolId, stakerInfo, pools, unstake, color }) => {
  const [amount,  setAmount]  = useState('');
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState('');
  const [dialog,  setDialog]  = useState(false);

  const pool        = pools[poolId];
  const now         = Math.floor(Date.now() / 1000);
  const lockExpiry  = stakerInfo ? Number(stakerInfo.lockExpiry) : 0;
  const isLocked    = lockExpiry > now;
  const penaltyBps  = pool?.penaltyBps?.toNumber() ?? 0;

  const amountBN = () => {
    try { return ethers.utils.parseUnits(amount || '0', 18); } catch { return null; }
  };

  const penaltyAmount = () => {
    const bn = amountBN();
    if (!bn || !isLocked) return ethers.BigNumber.from(0);
    return bn.mul(penaltyBps).div(10000);
  };

  const handleMax = () => {
    if (stakerInfo) setAmount(ethers.utils.formatUnits(stakerInfo.stakedAmount, 18));
  };

  const handleUnstake = async () => {
    const bn = amountBN();
    if (!bn || bn.lte(0)) { setError('Enter a valid amount'); return; }
    if (stakerInfo && bn.gt(stakerInfo.stakedAmount)) { setError('Exceeds staked amount'); return; }
    if (isLocked) { setDialog(true); return; }
    await doUnstake(bn);
  };

  const doUnstake = async (bn) => {
    setDialog(false); setError(''); setLoading(true);
    try {
      await unstake(poolId, bn ?? amountBN());
      setAmount('');
    } catch (e) {
      setError(e?.reason || e?.message || 'Transaction failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Stack spacing={2} mt={1}>
      <TextField
        type="number"
        label="Amount to unstake"
        value={amount}
        onChange={e => setAmount(e.target.value)}
        fullWidth
        inputProps={{ min: 0, step: 'any' }}
        InputProps={{
          endAdornment: (
            <InputAdornment position="end">
              <Button size="small" onClick={handleMax}
                sx={{ fontFamily: 'Fira Code,monospace', fontSize: 9, color, minWidth: 0, px: 1 }}>
                MAX
              </Button>
              <Typography sx={{ fontFamily: 'Fira Code,monospace', fontSize: 11, color: 'var(--muted)', ml: 0.5 }}>VTX</Typography>
            </InputAdornment>
          ),
        }}
        sx={inputSx}
      />
      <Typography sx={{ fontFamily: 'Fira Code,monospace', fontSize: 10, color: 'var(--muted)' }}>
        Staked: {stakerInfo ? fmt(stakerInfo.stakedAmount) : '0.00'} VTX
      </Typography>

      {isLocked && amount && (
        <Alert severity="warning" sx={{ fontFamily: 'Fira Code,monospace', fontSize: 10 }}>
          Early exit penalty: <strong>{(penaltyBps / 100).toFixed(1)}%</strong>
          {' '}≈ <strong>{fmt(penaltyAmount())} VTX</strong> will be deducted.
        </Alert>
      )}
      {error && <Alert severity="error" sx={{ fontSize: 11 }}>{error}</Alert>}
      <ActionButton onClick={handleUnstake} loading={loading} color={color}>
        UNSTAKE VTX
      </ActionButton>

      <Dialog open={dialog} onClose={() => setDialog(false)}
        PaperProps={{ sx: { background: 'var(--ink2)', border: '1px solid rgba(123,97,255,0.3)', borderRadius: 2 } }}>
        <DialogTitle sx={{ fontFamily: 'Orbitron,monospace', fontSize: 14, color: 'var(--violet)' }}>
          ⚠ Early Exit Penalty
        </DialogTitle>
        <DialogContent>
          <Typography sx={{ fontFamily: 'Fira Code,monospace', fontSize: 12, color: 'var(--text)', mb: 1 }}>
            Your lock period has not expired. Unstaking now incurs a <strong style={{ color: 'var(--violet)' }}>{(penaltyBps / 100).toFixed(1)}%</strong> penalty.
          </Typography>
          <Typography sx={{ fontFamily: 'Fira Code,monospace', fontSize: 12, color: '#ff6b6b' }}>
            Penalty deducted: ≈ {fmt(penaltyAmount())} VTX
          </Typography>
          <Typography sx={{ fontFamily: 'Fira Code,monospace', fontSize: 12, color: 'var(--text)', mt: 0.5 }}>
            You will receive: ≈ {fmt(amountBN()?.sub(penaltyAmount()) ?? ethers.BigNumber.from(0))} VTX
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2, gap: 1 }}>
          <Button onClick={() => setDialog(false)}
            sx={{ fontFamily: 'Orbitron,monospace', fontSize: 10, color: 'var(--muted)', border: '1px solid rgba(255,255,255,0.1)' }}>
            CANCEL
          </Button>
          <Button onClick={() => doUnstake()} variant="contained"
            sx={{ fontFamily: 'Orbitron,monospace', fontSize: 10, background: 'rgba(123,97,255,0.3)', color: 'var(--violet)', border: '1px solid rgba(123,97,255,0.5)' }}>
            CONFIRM UNSTAKE
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
};

const ClaimTab = ({ poolId, pendingRewards, claim, color }) => {
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState('');
  const [success, setSuccess] = useState(false);

  const handleClaim = async () => {
    setError(''); setSuccess(false); setLoading(true);
    try {
      await claim(poolId);
      setSuccess(true);
    } catch (e) {
      setError(e?.reason || e?.message || 'Transaction failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Stack spacing={2} mt={1}>
      <Box sx={{ p: '20px', borderRadius: 2, background: `${color}08`, border: `1px solid ${color}20`, textAlign: 'center' }}>
        <Typography sx={{ fontFamily: 'Fira Code,monospace', fontSize: 9, color: 'var(--muted)', letterSpacing: '.18em', textTransform: 'uppercase', mb: 1 }}>
          Claimable Rewards
        </Typography>
        <Typography sx={{ fontFamily: 'Orbitron,monospace', fontSize: 28, color, fontWeight: 700, letterSpacing: '.04em' }}>
          {fmt(pendingRewards)}
        </Typography>
        <Typography sx={{ fontFamily: 'Fira Code,monospace', fontSize: 11, color: 'var(--muted)', mt: 0.5 }}>VTX</Typography>
      </Box>
      {error   && <Alert severity="error"   sx={{ fontSize: 11 }}>{error}</Alert>}
      {success && <Alert severity="success" sx={{ fontSize: 11 }}>Rewards claimed successfully!</Alert>}
      <ActionButton
        onClick={handleClaim}
        loading={loading}
        disabled={pendingRewards.lte?.(0)}
        color={color}
      >
        CLAIM REWARDS
      </ActionButton>
    </Stack>
  );
};

const inputSx = {
  '& .MuiOutlinedInput-root': {
    fontFamily: 'Fira Code,monospace', fontSize: 13, color: 'var(--text)',
    '& fieldset': { borderColor: 'rgba(0,212,255,0.15)' },
    '&:hover fieldset': { borderColor: 'rgba(0,212,255,0.35)' },
    '&.Mui-focused fieldset': { borderColor: 'var(--cyan)' },
  },
  '& .MuiInputLabel-root': { fontFamily: 'Fira Code,monospace', fontSize: 12, color: 'var(--muted)' },
};

const StakePanel = ({ selectedPoolId, pools, stakerInfo, pendingRewards, vtxBalance, needsApproval, checkAllowance, stake, unstake, claim }) => {
  const [tab, setTab] = useState(0);
  const meta  = POOL_META[selectedPoolId] ?? POOL_META[0];
  const color = meta.color;

  return (
    <Box sx={{
      p: '24px',
      borderRadius: 2,
      background: 'rgba(6,16,32,0.85)',
      border: `1px solid ${color}20`,
      backdropFilter: 'blur(12px)',
    }}>
      <Typography sx={{ fontFamily: 'Orbitron,monospace', fontSize: 11, color, letterSpacing: '.2em', textTransform: 'uppercase', mb: 2 }}>
        ◈ Actions — {meta.name}
      </Typography>

      <Tabs
        value={tab}
        onChange={(_, v) => setTab(v)}
        sx={{
          mb: 2,
          '& .MuiTabs-indicator': { background: color, height: 2 },
        }}
      >
        <Tab label="STAKE"   sx={tabSx(color)} />
        <Tab label="UNSTAKE" sx={tabSx(color)} />
        <Tab label="CLAIM"   sx={tabSx(color)} />
      </Tabs>

      {tab === 0 && (
        <StakeTab
          poolId={selectedPoolId}
          vtxBalance={vtxBalance}
          stake={stake}
          checkAllowance={checkAllowance}
          needsApproval={needsApproval}
          color={color}
        />
      )}
      {tab === 1 && (
        <UnstakeTab
          poolId={selectedPoolId}
          stakerInfo={stakerInfo}
          pools={pools}
          unstake={unstake}
          color={color}
        />
      )}
      {tab === 2 && (
        <ClaimTab
          poolId={selectedPoolId}
          pendingRewards={pendingRewards}
          claim={claim}
          color={color}
        />
      )}
    </Box>
  );
};

export default StakePanel;