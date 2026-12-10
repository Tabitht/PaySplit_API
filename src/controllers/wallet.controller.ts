import type { Request, Response } from 'express';

import type { IWalletService } from '../interfaces/wallet.interface.js';

class WalletController {
  constructor(private readonly walletService: IWalletService) {}

  createWallet = async (req: Request, res: Response): Promise<void> => {
    const userId = req.auth!.id;

    const wallet = await this.walletService.createWallet(userId, req.body);

    res.status(201).json({
      success: true,
      message: 'Wallet created successfully.',
      data: wallet,
    });
  };

  getWallets = async (req: Request, res: Response): Promise<void> => {
    const userId = req.auth!.id;

    const wallets = await this.walletService.getWallets(userId);

    res.status(200).json({
      success: true,
      message: 'Wallets retrieved successfully.',
      data: wallets,
    });
  };

  getWalletById = async (req: Request, res: Response): Promise<void> => {
    const userId = req.auth!.id;
    const walletId = req.params['walletId'] as string;

    const wallet = await this.walletService.getWalletById(userId, walletId);

    res.status(200).json({
      success: true,
      message: 'Wallet retrieved successfully.',
      data: wallet,
    });
  };

  updateWallet = async (req: Request, res: Response): Promise<void> => {
    const userId = req.auth!.id;
    const walletId = req.params['walletId'] as string;

    const wallet = await this.walletService.updateWallet(
      userId,
      walletId,
      req.body,
    );

    res.status(200).json({
      success: true,
      message: 'Wallet updated successfully.',
      data: wallet,
    });
  };

  deleteWallet = async (req: Request, res: Response): Promise<void> => {
    const userId = req.auth!.id;
    const walletId = req.params['walletId'] as string;

    await this.walletService.deleteWallet(userId, walletId);

    res.status(200).json({
      success: true,
      message: 'Wallet deleted successfully.',
    });
  };
}

export default WalletController;
