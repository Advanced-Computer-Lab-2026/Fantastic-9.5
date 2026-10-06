import { BadRequestError } from '../utils/errors.js';

export function validateWalletQuery(req, res, next) {
  if (Object.keys(req.query).some((key) => key !== 'cursor')) throw new BadRequestError('Use only the history cursor to load your wallet.');
  req.walletCursor = null;
  if (req.query.cursor !== undefined) {
    const value = req.query.cursor;
    const invalid = () => { throw new BadRequestError('This history cursor is invalid. Refresh your wallet and try again.'); };
    if (typeof value !== 'string' || value.length > 256 || !/^[a-z\d_-]+$/i.test(value)) invalid();
    let decoded;
    try { decoded = JSON.parse(Buffer.from(value, 'base64url').toString('utf8')); }
    catch { invalid(); }
    if (!Array.isArray(decoded) || decoded.length !== 2 || typeof decoded[0] !== 'string'
      || typeof decoded[1] !== 'string' || !/^[a-f\d]{24}$/i.test(decoded[1])) invalid();
    const date = new Date(decoded[0]);
    if (!Number.isFinite(date.getTime()) || date.toISOString() !== decoded[0]) invalid();
    req.walletCursor = { createdAt: date, id: decoded[1].toLowerCase() };
  }
  next();
}
