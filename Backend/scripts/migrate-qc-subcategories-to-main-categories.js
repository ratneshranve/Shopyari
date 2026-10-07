/**
 * Convert legacy Quick Commerce `subcategory` docs (parented directly by a header)
 * into `category` (main category) docs, matching the 2-layer catalog
 * (header -> main category) that the public + admin APIs now expose.
 *
 * Public endpoints (/quick-commerce/categories, /bootstrap) and the user Home rail
 * drop every `type: 'subcategory'` doc, so seeded catalogs that still use that type
 * render empty /quick and /quick/categories pages.
 *
 * Also re-points products whose `categoryId` is just the header (legacy 3-layer shape)
 * to their main category (the old `subcategoryId`). `subcategoryId` is left as-is.
 *
 * Idempotent: re-running after --apply finds nothing to change.
 *
 * Usage:
 *   node scripts/migrate-qc-subcategories-to-main-categories.js --dry-run
 *   node scripts/migrate-qc-subcategories-to-main-categories.js --apply
 */
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import dns from 'dns';
import mongoose from 'mongoose';

try {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
} catch {
  /* ignore */
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '..', '.env') });

import { QuickCategory } from '../src/modules/quick-commerce/models/category.model.js';
import { QuickProduct } from '../src/modules/quick-commerce/models/product.model.js';

const apply = process.argv.includes('--apply');

async function main() {
  const uri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!uri) throw new Error('MONGODB_URI is not set');
  await mongoose.connect(uri);
  console.log(`[mode] ${apply ? 'APPLY' : 'DRY-RUN'}`);

  const headers = await QuickCategory.find({ type: 'header' }).select('_id name').lean();
  const headerIds = new Set(headers.map((h) => String(h._id)));

  const subs = await QuickCategory.find({ type: 'subcategory' })
    .select('_id name parentId')
    .lean();
  const convertible = subs.filter((s) => s.parentId && headerIds.has(String(s.parentId)));
  const skipped = subs.filter((s) => !convertible.includes(s));

  console.log(`[categories] subcategory docs: ${subs.length}, convertible (parent is header): ${convertible.length}`);
  convertible.forEach((s) => console.log(`  -> category: ${s.name}`));
  skipped.forEach((s) => console.log(`  !! skipped (parent not a header): ${s.name} parentId=${s.parentId}`));

  const convertedIds = convertible.map((s) => s._id);
  const productFilter = {
    subcategoryId: { $in: convertedIds },
    $expr: { $eq: ['$categoryId', '$headerId'] },
  };
  const productCount = await QuickProduct.countDocuments(productFilter);
  console.log(`[products] categoryId pointing at header, to re-point to main category: ${productCount}`);

  if (apply) {
    if (convertedIds.length) {
      const res = await QuickCategory.updateMany(
        { _id: { $in: convertedIds }, type: 'subcategory' },
        { $set: { type: 'category' } },
      );
      console.log(`[categories] updated: ${res.modifiedCount}`);
    }
    if (productCount) {
      const res = await QuickProduct.updateMany(productFilter, [
        { $set: { categoryId: '$subcategoryId' } },
      ]);
      console.log(`[products] updated: ${res.modifiedCount}`);
    }
  } else {
    console.log('Dry run only. Re-run with --apply to write changes.');
  }

  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
