import { expect } from "chai";
import { ethers } from "hardhat";
import { loadFixture } from "@nomicfoundation/hardhat-toolbox/network-helpers";

describe("DeliveryEscrow", function () {
  const ESCROW_AMOUNT = ethers.parseUnits("100", 6); // 100 USDC (6 decimals)

  async function deployFixture() {
    const [deployer, buyer, vendor, relayer, attacker] = await ethers.getSigners();

    // Deploy mock ERC-20 token
    const MockToken = await ethers.getContractFactory("MockERC20");
    const token = await MockToken.deploy("Mock USDC", "MUSDC", 6);

    // Mint tokens to buyer
    await token.mint(buyer.address, ethers.parseUnits("10000", 6));

    // Deploy DeliveryEscrow
    const DeliveryEscrow = await ethers.getContractFactory("DeliveryEscrow");
    const escrow = await DeliveryEscrow.deploy(
      buyer.address,
      vendor.address,
      await token.getAddress(),
      ESCROW_AMOUNT,
      relayer.address
    );

    // Approve escrow contract to spend buyer's tokens
    await token.connect(buyer).approve(await escrow.getAddress(), ESCROW_AMOUNT);

    return { escrow, token, deployer, buyer, vendor, relayer, attacker };
  }

  describe("Funding", function () {
    it("should allow buyer to fund escrow", async function () {
      const { escrow, token, buyer } = await loadFixture(deployFixture);

      await escrow.connect(buyer).fund();

      expect(await token.balanceOf(await escrow.getAddress())).to.equal(ESCROW_AMOUNT);
    });

    it("should reject funding from non-buyer", async function () {
      const { escrow, vendor } = await loadFixture(deployFixture);

      await expect(escrow.connect(vendor).fund()).to.be.revertedWithCustomError(
        escrow,
        "OnlyBuyer"
      );
    });
  });

  describe("Delivery Confirmation & Release", function () {
    it("should allow buyer to confirm delivery and release funds", async function () {
      const { escrow, token, buyer, vendor } = await loadFixture(deployFixture);

      await escrow.connect(buyer).fund();
      const vendorBalanceBefore = await token.balanceOf(vendor.address);

      await escrow.connect(buyer).confirmDeliveryAndRelease();

      expect(await token.balanceOf(vendor.address)).to.equal(
        vendorBalanceBefore + ESCROW_AMOUNT
      );
      expect(await escrow.state()).to.equal(1); // RELEASED
    });

    it("should allow relayer to confirm delivery", async function () {
      const { escrow, token, buyer, vendor, relayer } = await loadFixture(deployFixture);

      await escrow.connect(buyer).fund();

      await escrow.connect(relayer).confirmDeliveryAndRelease();

      expect(await escrow.state()).to.equal(1); // RELEASED
    });

    it("should reject unauthorized release attempts", async function () {
      const { escrow, buyer, attacker } = await loadFixture(deployFixture);

      await escrow.connect(buyer).fund();

      await expect(
        escrow.connect(attacker).confirmDeliveryAndRelease()
      ).to.be.revertedWithCustomError(escrow, "OnlyBuyerOrRelayer");
    });

    it("should prevent double release", async function () {
      const { escrow, buyer } = await loadFixture(deployFixture);

      await escrow.connect(buyer).fund();
      await escrow.connect(buyer).confirmDeliveryAndRelease();

      await expect(
        escrow.connect(buyer).confirmDeliveryAndRelease()
      ).to.be.revertedWithCustomError(escrow, "InvalidState");
    });
  });

  describe("Refund", function () {
    it("should allow buyer to refund", async function () {
      const { escrow, token, buyer } = await loadFixture(deployFixture);

      await escrow.connect(buyer).fund();
      const buyerBalanceBefore = await token.balanceOf(buyer.address);

      await escrow.connect(buyer).refund();

      expect(await token.balanceOf(buyer.address)).to.equal(
        buyerBalanceBefore + ESCROW_AMOUNT
      );
      expect(await escrow.state()).to.equal(2); // REFUNDED
    });

    it("should reject refund from non-buyer", async function () {
      const { escrow, buyer, vendor } = await loadFixture(deployFixture);

      await escrow.connect(buyer).fund();

      await expect(escrow.connect(vendor).refund()).to.be.revertedWithCustomError(
        escrow,
        "OnlyBuyer"
      );
    });
  });

  describe("Constructor Validation", function () {
    it("should reject zero addresses", async function () {
      const DeliveryEscrow = await ethers.getContractFactory("DeliveryEscrow");

      await expect(
        DeliveryEscrow.deploy(
          ethers.ZeroAddress,
          ethers.ZeroAddress,
          ethers.ZeroAddress,
          0,
          ethers.ZeroAddress
        )
      ).to.be.revertedWithCustomError(DeliveryEscrow, "ZeroAddress");
    });
  });
});

describe("EscrowFactory", function () {
  async function deployFactoryFixture() {
    const [deployer, buyer, vendor, relayer] = await ethers.getSigners();

    // Deploy mock token
    const MockToken = await ethers.getContractFactory("MockERC20");
    const token = await MockToken.deploy("Mock USDC", "MUSDC", 6);

    // Deploy factory
    const EscrowFactory = await ethers.getContractFactory("EscrowFactory");
    const factory = await EscrowFactory.deploy(relayer.address);

    // Mint tokens to buyer
    await token.mint(buyer.address, ethers.parseUnits("10000", 6));

    return { factory, token, deployer, buyer, vendor, relayer };
  }

  it("should create escrow instances", async function () {
    const { factory, token, buyer, vendor } = await loadFixture(deployFactoryFixture);
    const amount = ethers.parseUnits("50", 6);

    const tx = await factory.connect(buyer).createEscrow(
      vendor.address,
      await token.getAddress(),
      amount
    );

    const receipt = await tx.wait();
    expect(await factory.getEscrowCount()).to.equal(1);
  });

  it("should track escrows by buyer-vendor pair", async function () {
    const { factory, token, buyer, vendor } = await loadFixture(deployFactoryFixture);
    const amount = ethers.parseUnits("50", 6);

    await factory.connect(buyer).createEscrow(vendor.address, await token.getAddress(), amount);
    await factory.connect(buyer).createEscrow(vendor.address, await token.getAddress(), amount);

    const escrows = await factory.getEscrowsByPair(buyer.address, vendor.address);
    expect(escrows.length).to.equal(2);
  });
});
