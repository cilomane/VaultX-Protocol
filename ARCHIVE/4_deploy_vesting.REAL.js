// Deploys VaultXVesting.sol — must run AFTER 1_initial_migration.js
// Does NOT redeploy VaultXToken or VaultXPresale.

'use strict';

const VaultXVesting = artifacts.require('VaultXVesting');

module.exports = async function (deployer, network, accounts) {
  // Deploy the vesting contract — owner = deployer account
  await deployer.deploy(VaultXVesting);
  const vesting = await VaultXVesting.deployed();

  console.log('VaultXVesting deployed at:', vesting.address);
  console.log(
    'Next steps:\n',
    '  1. Transfer 100,000,000 VTX to', vesting.address, '\n',
    '  2. Call vesting.initialize(vtxTokenAddress, tgeTimestamp)\n',
    '  3. Call vesting.addBeneficiary(...) for each allocation class\n',
    '     Core Team:          60,000,000 VTX | cliff 12m | vesting 36m\n',
    '     Advisors:           25,000,000 VTX | cliff  6m | vesting 18m\n',
    '     Early Contributors: 15,000,000 VTX | cliff  3m | vesting 12m\n',
    '  4. Verify on explorer and lock ownership to multisig'
  );
};
