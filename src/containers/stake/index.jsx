import { useState } from 'react';
import { useWeb3React } from '@web3-react/core';
import Box from '@mui/material/Box';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import Alert from '@mui/material/Alert';
import useStaking    from '../../hooks/useStaking';
import PoolSelector  from '../../components/stake/PoolSelector';
import PositionPanel from '../../components/stake/PositionPanel';
import StakePanel    from '../../components/stake/StakePanel';
import StakeHistory  from '../../components/stake/StakeHistory';
import ParticleCanvas from '../../components/ui/ParticleCanvas';

export default function Stake() {
  const { account } = useWeb3React();
  const [selectedPoolId, setSelectedPoolId] = useState(null);

  const {
    pools, stakerInfo, pendingRewards, vtxBalance,
    isLoading, needsApproval, checkAllowance,
    stake, unstake, claim, refetch,
  } = useStaking(selectedPoolId);

  const walletConnected = Boolean(account);
  const poolSelected    = selectedPoolId !== null;

  return (
    <div style={{ minHeight: '100vh', background: 'var(--ink)' }}>

      <div style={{ position: 'relative', paddingTop: 140, paddingBottom: 60, overflow: 'hidden' }}>
        <div className="grid-bg" style={{ position: 'absolute', inset: 0 }} />
        <ParticleCanvas style={{ opacity: .35 }} />
        <div style={{
          position: 'absolute', right: '-8%', top: '20%',
          width: 600, height: 600, borderRadius: '50%',
          background: 'radial-gradient(circle,rgba(123,97,255,.07) 0%,transparent 70%)',
          pointerEvents: 'none', zIndex: 2,
        }} />

        <div style={{ maxWidth: 1200, margin: '0 auto', padding: '0 32px', position: 'relative', zIndex: 3 }}>
          <div className="tag" style={{ marginBottom: 16 }}><span>VaultX Protocol</span></div>
          <h1 style={{
            fontFamily: 'Orbitron,monospace', fontSize: 'clamp(36px,6vw,72px)',
            lineHeight: .95, color: '#E8E8F0', letterSpacing: '.03em', marginBottom: 16,
          }}>
            STAKE $VTX<br />
            <span style={{ color: 'var(--cyan)', textShadow: '0 0 30px rgba(0,212,255,.6)' }}>
              EARN LIVE
            </span>
          </h1>
          <p style={{
            fontFamily: 'Rajdhani,sans-serif', fontSize: 15,
            color: 'var(--muted)', lineHeight: 1.8, maxWidth: 480,
          }}>
            Select a pool, approve once, and stake. Pool data auto-refreshes every 20 seconds.
            Rewards accrue in real time and are claimable at any moment.
          </p>
        </div>
      </div>

      <div style={{ maxWidth: 1200, margin: '0 auto', padding: '0 32px 100px' }}>

        {!walletConnected && (
          <Alert
            severity="info"
            sx={{
              mb: 3, fontFamily: 'Fira Code,monospace', fontSize: 11,
              background: 'rgba(0,212,255,0.06)', border: '1px solid rgba(0,212,255,0.2)',
              color: 'var(--cyan)',
            }}
          >
            Connect your wallet to stake, unstake, claim rewards, and view your positions.
          </Alert>
        )}

        <Box mb={3}>
          <PoolSelector
            pools={pools}
            isLoading={isLoading}
            selectedPoolId={selectedPoolId}
            onSelectPool={setSelectedPoolId}
          />
        </Box>

        {poolSelected && walletConnected && (
          <Stack direction="row" flexWrap="wrap" gap={3} mb={3}>
            <Box sx={{ flex: '1 1 320px' }}>
              <PositionPanel
                selectedPoolId={selectedPoolId}
                stakerInfo={stakerInfo}
                pendingRewards={pendingRewards}
                vtxBalance={vtxBalance}
              />
            </Box>

            <Box sx={{ flex: '1 1 320px' }}>
              <StakePanel
                selectedPoolId={selectedPoolId}
                pools={pools}
                stakerInfo={stakerInfo}
                pendingRewards={pendingRewards}
                vtxBalance={vtxBalance}
                needsApproval={needsApproval}
                checkAllowance={checkAllowance}
                stake={stake}
                unstake={unstake}
                claim={claim}
              />
            </Box>
          </Stack>
        )}

        {poolSelected && !walletConnected && (
          <Alert
            severity="warning"
            sx={{
              mb: 3, fontFamily: 'Fira Code,monospace', fontSize: 11,
              background: 'rgba(123,97,255,0.06)', border: '1px solid rgba(123,97,255,0.2)',
              color: 'var(--violet)',
            }}
          >
            Pool selected. Connect your wallet to see your position and perform actions.
          </Alert>
        )}

        <StakeHistory />
      </div>
    </div>
  );
}