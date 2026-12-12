import { Router } from 'express5'
import { requirePermission } from '../services/permission.middleware.js'
import { requireVerifiedOwner } from '../../hotel/services/session.service.js'
import * as assist from '../controllers/ownerAssist.controller.js'
import * as profile from '../../hotel/controllers/profile.controller.js'
import * as villa from '../../hotel/controllers/villa.controller.js'

// Admin "Add villa": mounted under the admin router (so an admin token is already checked).
const router = Router()

const owners = requirePermission('villas.owners')
router.get('/owners/lookup', owners, assist.lookupOwner)
router.post('/owners', owners, assist.createOwner)
router.get('/owners/:ownerId/profile', owners, assist.actForOwner, profile.getProfile)
router.post('/owners/:ownerId/kyc-details', owners, assist.actForOwner, profile.submitKyc)
// (approving the KYC is the existing POST /owners/:id/kyc)

// Villas for that owner: the owner panel's own controllers, and only once the owner's KYC is verified
const villas = Router({ mergeParams: true })
villas.get('/amenities', villa.amenities)
villas.get('/locations', villa.locations)
villas.get('/cities', villa.cities)
villas.get('/property-types', villa.propertyTypes)
villas.get('/group-types', villa.groupTypes)
villas.get('/add-ons', villa.addOns)
villas.post('/villas', villa.create)
villas.get('/villas/:id', villa.get)
villas.patch('/villas/:id', villa.update)
villas.post('/villas/:id/submit', villa.submit)
villas.post('/villas/:id/verification', villa.submitVerification)
router.use('/owners/:ownerId/panel', requirePermission('villas.approvals', 'villas.all'), assist.actForOwner, requireVerifiedOwner, villas)

export default router
