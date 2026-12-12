import AddOn from '../../../models/AddOn.model.js'

// The add-ons of a villa that can be bought now: the ones the admin still has switched on, under the admin's current
// name and GST. Meal packages are never bought (see mealPackages).
export async function liveExtras(extras = []) {
  const live = await AddOn.liveByKey()
  return extras.map((x) => x.toObject?.() || x).flatMap((x) => {
    if (x.type === 'meal') return []
    const addOn = live.get(x.key)
    return addOn ? [{ ...x, type: 'addon', name: addOn.name, description: x.description || addOn.description || '', gstRate: addOn.gstRate }] : []
  })
}

// The host's food packages, shown on the villa page to read only
export const mealPackages = (extras = []) => extras.filter((x) => x.type === 'meal')
