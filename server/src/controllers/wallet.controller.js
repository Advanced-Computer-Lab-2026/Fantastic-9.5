import { getMyWallet } from '../services/wallet.service.js';
import { sendSuccess } from '../utils/response.js';

export async function getMine(req, res) {
  sendSuccess(res, await getMyWallet(req.walletCursor, req.user));
}
