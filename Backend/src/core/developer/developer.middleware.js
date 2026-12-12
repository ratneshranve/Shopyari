import mongoose from 'mongoose';
import { FoodAdmin } from '../admin/admin.model.js';
import { sendError } from '../../utils/response.js';

export const DEVELOPER_ROLE = 'DEVELOPER';

/** The account behind a developer token, or an { status, message } refusal. */
export const findActiveDeveloper = async (userId) => {
    const account = mongoose.Types.ObjectId.isValid(userId)
        ? await FoodAdmin.findById(userId).select('name email isActive isDeveloper').lean()
        : null;
    if (!account) return { refusal: { status: 401, message: 'Account not found' } };
    if (account.isActive === false) return { refusal: { status: 403, message: 'This account is deactivated' } };
    if (account.isDeveloper !== true) return { refusal: { status: 403, message: 'This account does not have developer access' } };
    return { account };
};

/**
 * After authMiddleware: only a DEVELOPER token, and only while the account still has developer access. The account is re-read
 * on every request, so removing access (scripts/setDeveloperAdmin.js --off) takes effect at once.
 */
export const requireDeveloper = async (req, res, next) => {
    try {
        if (req.user?.role !== DEVELOPER_ROLE) return sendError(res, 403, 'Developer access required');
        const { account, refusal } = await findActiveDeveloper(req.user.userId);
        if (refusal) return sendError(res, refusal.status, refusal.message);
        req.developer = { id: String(account._id), name: account.name || 'Developer', email: account.email };
        return next();
    } catch (err) {
        return next(err);
    }
};

/**
 * For routes the developer panel shares with the admin panel: a DEVELOPER token is checked like requireDeveloper,
 * any other role goes on to the route's own role check.
 */
export const verifyDeveloperIfPresent = (req, res, next) =>
    req.user?.role === DEVELOPER_ROLE ? requireDeveloper(req, res, next) : next();
