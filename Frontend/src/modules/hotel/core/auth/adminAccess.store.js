import { create } from 'zustand'

/**
 * The signed-in admin as the hotel API sees them: the Shopyari main admin is the hotel super admin ('ADMIN'),
 * an employee is a 'SUB_ADMIN' whose permissions come from their Shopyari role. Kept apart from the Shopyari
 * admin session (auth.store.js reads that one), so hotel roles never overwrite Shopyari's stored admin.
 */
export const useAdminAccess = create((set) => ({
  me: null,
  setMe: (me) => set({ me }),
}))
