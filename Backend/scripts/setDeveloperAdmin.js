import { connectDB, disconnectDB } from '../src/config/db.js';
import { FoodAdmin } from '../src/core/admin/admin.model.js';

/**
 * Gives an existing admin account access to the developer panel, or takes it away.
 * There is no API for this on purpose: only someone with server access can run it.
 *
 *   npm run admin:developer -- admin@example.com          give
 *   npm run admin:developer -- admin@example.com --off    take away
 *
 * Changes only `isDeveloper`; the password, role and sessions are left as they are. Takes effect on the next request.
 */
const run = async () => {
    const args = process.argv.slice(2);
    const email = String(args.find((a) => !a.startsWith('--')) || '').trim().toLowerCase();
    const on = !args.includes('--off');
    if (!email) throw new Error('Usage: npm run admin:developer -- <admin email> [--off]');
    await connectDB();
    const r = await FoodAdmin.updateOne({ email }, { $set: { isDeveloper: on } });
    if (!r.matchedCount) throw new Error(`No admin account with email ${email}`);
    console.log(`${email}: isDeveloper = ${on}`);
};

run()
    .catch((err) => { console.error(err.message); process.exitCode = 1; })
    .finally(() => disconnectDB().catch(() => {}));
