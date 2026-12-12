import { recordAudit } from '../audit/audit.service.js';

/** Audit entry for a developer-panel action. Values of keys are never passed here, only their names. */
export const developerAudit = (req, action, { entityType = 'developer', entityId = null, meta = null } = {}) =>
    recordAudit({
        module: 'developer',
        entityType,
        entityId,
        action,
        meta,
        performedBy: req.developer
            ? { userId: req.developer.id, name: req.developer.name, email: req.developer.email, role: 'DEVELOPER' }
            : null,
    });
