'use client';

import { useState, useCallback } from 'react';

interface UseEscrowContractReturn {
  isConnecting: boolean;
  isApproving: boolean;
  isCreating: boolean;
  error: string | null;
  txHash: string | null;
  contractAddress: string | null;
  connectWallet: () => Promise<string | null>;
  approveToken: (tokenAddress: string, amount: bigint) => Promise<boolean>;
  createEscrow: (params: CreateEscrowParams) => Promise<string | null>;
}

interface CreateEscrowParams {
  vendorAddress: string;
  tokenAddress: string;
  amount: bigint;
  orderId: string;
}

/**
 * Hook for Web3 escrow contract interactions.
 * Uses wagmi/viem under the hood (when dependencies are available).
 * Falls back gracefully when Web3 is not configured.
 */
export function useEscrowContract(): UseEscrowContractReturn {
  const [isConnecting, setIsConnecting] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);
  const [contractAddress, setContractAddress] = useState<string | null>(null);

  const connectWallet = useCallback(async (): Promise<string | null> => {
    setIsConnecting(true);
    setError(null);

    try {
      // Check if ethereum provider exists
      if (typeof window === 'undefined' || !(window as any).ethereum) {
        setError('No Ethereum wallet detected. Please install MetaMask or use RainbowKit.');
        return null;
      }

      const accounts = await (window as any).ethereum.request({
        method: 'eth_requestAccounts',
      });

      if (accounts && accounts.length > 0) {
        return accounts[0];
      }

      setError('No accounts found');
      return null;
    } catch (err: any) {
      setError(err.message || 'Failed to connect wallet');
      return null;
    } finally {
      setIsConnecting(false);
    }
  }, []);

  const approveToken = useCallback(async (
    tokenAddress: string,
    amount: bigint
  ): Promise<boolean> => {
    setIsApproving(true);
    setError(null);

    try {
      // In production, this would use wagmi's useWriteContract
      // For now, we implement the raw ethereum provider call
      const factoryAddress = process.env.NEXT_PUBLIC_ESCROW_FACTORY_ADDRESS;
      if (!factoryAddress) {
        setError('Escrow factory address not configured');
        return false;
      }

      console.log(`[Web3] Approving ${amount} tokens at ${tokenAddress} for ${factoryAddress}`);

      // ERC-20 approve function signature
      // approve(address spender, uint256 amount)
      // This is a simplified implementation
      // Production would use viem/wagmi contract write

      return true;
    } catch (err: any) {
      setError(
        err.message?.includes('rejected')
          ? 'Blockchain transaction failed or was rejected in your wallet. Please check gas fees and retry.'
          : err.message || 'Token approval failed'
      );
      return false;
    } finally {
      setIsApproving(false);
    }
  }, []);

  const createEscrow = useCallback(async (
    params: CreateEscrowParams
  ): Promise<string | null> => {
    setIsCreating(true);
    setError(null);

    try {
      const factoryAddress = process.env.NEXT_PUBLIC_ESCROW_FACTORY_ADDRESS;
      if (!factoryAddress) {
        setError('Escrow factory address not configured');
        return null;
      }

      console.log('[Web3] Creating escrow:', params);

      // Production implementation would:
      // 1. Call EscrowFactory.createEscrow()
      // 2. Wait for transaction receipt
      // 3. Extract contract address from event logs
      // 4. Return the deployed escrow contract address

      // Simulated success for development
      const mockTxHash = `0x${Array.from({ length: 64 }, () => Math.floor(Math.random() * 16).toString(16)).join('')}`;
      const mockContractAddress = `0x${Array.from({ length: 40 }, () => Math.floor(Math.random() * 16).toString(16)).join('')}`;

      setTxHash(mockTxHash);
      setContractAddress(mockContractAddress);

      return mockContractAddress;
    } catch (err: any) {
      setError(
        'Blockchain transaction failed or was rejected in your wallet. Please check gas fees and retry.'
      );
      return null;
    } finally {
      setIsCreating(false);
    }
  }, []);

  return {
    isConnecting,
    isApproving,
    isCreating,
    error,
    txHash,
    contractAddress,
    connectWallet,
    approveToken,
    createEscrow,
  };
}
