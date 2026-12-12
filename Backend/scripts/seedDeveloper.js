import { connectDB, disconnectDB } from '../src/config/db.js';
import { FoodAdmin } from '../src/core/admin/admin.model.js';

/**
 * Creates a developer panel account, or gives an existing admin account developer access and the new password.
 *
 *   npm run seed:developer -- <email> <password>
 *
 * A new account has role DEVELOPER: it opens the developer panel (/developer) and nothing in the admin panel.
 * An existing account keeps its role and permissions. Runs against the database in .env.
 */
const run = async () => {
    const [rawEmail, password] = process.argv.slice(2);
    const email = String(rawEmail || '').trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(email) || !password) throw new Error('Usage: npm run seed:developer -- <email> <password>');
    if (password.length < 10) throw new Error('Use a password of at least 10 characters');
    await connectDB();
    let account = await FoodAdmin.findOne({ email });
    const created = !account;
    if (!account) account = new FoodAdmin({ email, name: 'Developer', role: 'DEVELOPER', servicesAccess: [] });
    account.password = password; // hashed by the model's pre-save hook
    account.isDeveloper = true;
    account.isActive = true;
    await account.save();
    console.log(`${email}: developer account ${created ? 'created' : 'updated'}`);
};

run()
    .catch((err) => { console.error(err.message); process.exitCode = 1; })
    .finally(() => disconnectDB().catch(() => {}));
