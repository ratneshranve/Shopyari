import api, { errorMessage } from '@hotelapp/services/api/axios.js'
import { adminAPI } from './adminAPI.js'

const data = (res) => res.data.data

// The calls the owner panel's villa form makes (same names as ownerAPI), made by an admin for one owner.
export function villaForOwnerAPI(ownerId) {
  const base = `/admin/owners/${ownerId}/panel`
  const get = (path, params) => api.get(`${base}${path}`, { params }).then(data)
  const post = (path, body) => api.post(`${base}${path}`, body).then(data)
  return {
    amenities: () => get('/amenities'),
    locations: () => get('/locations'),
    cities: (state) => get('/cities', { state }),
    propertyTypes: () => get('/property-types'),
    groupTypes: () => get('/group-types'),
    addOns: () => get('/add-ons'),
    villa: (id) => get(`/villas/${id}`),
    createVilla: (body) => post('/villas', body),
    saveVilla: (id, body) => api.patch(`${base}/villas/${id}`, body).then(data),
    submitVerification: (id) => post(`/villas/${id}/verification`),
    // "Approve & publish": sent for approval (the same checks as an owner's villa), then approved straight away
    submitVilla: async (id) => {
      await post(`/villas/${id}/submit`)
      try {
        await adminAPI.reviewListing(id, { action: 'approve' })
      } catch (err) {
        throw new Error(`Saved and waiting for approval, but not published: ${errorMessage(err)}. Approve it from Villa Approvals.`)
      }
    },
  }
}
