import { ethers } from "hardhat";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying contracts with:", deployer.address);

  // Deploy EscrowFactory
  const relayerAddress = process.env.RELAYER_ADDRESS || deployer.address;
  const EscrowFactory = await ethers.getContractFactory("EscrowFactory");
  const factory = await EscrowFactory.deploy(relayerAddress);
  await factory.waitForDeployment();

  const factoryAddress = await factory.getAddress();
  console.log("EscrowFactory deployed to:", factoryAddress);
  console.log("Default relayer:", relayerAddress);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
