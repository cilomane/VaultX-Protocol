module.exports = {
  contracts_directory: './contracts',
  contracts_build_directory: './build/contracts',
  test_directory: './test',
  migrations_directory: './migrations',
  networks: {
    development: {
      host: "127.0.0.1",
      port: 8545,
      network_id: "*",
    },
  },
  compilers: {
    solc: {
      version: "0.8.20",
      settings: {
        optimizer: { enabled: true, runs: 200 },
      },
    },
  },
};