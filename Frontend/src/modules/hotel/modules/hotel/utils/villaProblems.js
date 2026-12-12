// Finds which part of the villa form a server message is about, so the form can take the partner straight there.
// The wording comes from the server (villa.validator.js and villa.controller.js). Listed in the order of the form's pages.
const RULES = [
  [/villa name/i, 'basics', 'name'],
  [/property type/i, 'basics', 'propertyType'],
  [/description/i, 'basics', 'description'],
  [/full address|^address/i, 'location', 'address'],
  [/locality/i, 'location', 'locality'],
  [/\bstate\b/i, 'location', 'state'],
  [/\bcity\b/i, 'location', 'city'],
  [/pincode/i, 'location', 'pincode'],
  [/map pin/i, 'location', 'geo'],
  [/cover photo|gallery photos|photo category/i, 'photos', 'photos'],
  [/bedrooms/i, 'rooms', 'bedrooms'],
  [/bathrooms/i, 'rooms', 'bathrooms'],
  [/(maximum|max) guests/i, 'rooms', 'maxGuests'],
  [/groups you welcome|group type/i, 'rooms', 'groupTypes'],
  [/highlight|room name|room details|room photo|rooms or spaces/i, 'details', 'details'],
  [/booking type|price|nights|check-(in|out) time|check-out is|advance booking/i, 'booking', 'booking'],
  [/add-on|meal|extras|menu/i, 'addons', 'addons'],
  [/house rule/i, 'rules', 'rules'],
  [/property paper|paper name/i, 'papers', 'propertyPapers'],
  [/electricity bill/i, 'papers', 'electricityBills'],
]

/** The first page and field the message complains about, or null when it is not about a field of this form. */
export function villaProblem(message) {
  const text = String(message || '')
  // "Price of Cook", "Set a price for Bonfire": an add-on's price, not the price of a stay
  if (/(price (of|for)) (?!night|weekly|monthly)/i.test(text) || /meal package/i.test(text)) return { tab: 'addons', field: 'addons' }
  const hit = RULES.find(([pattern]) => pattern.test(text))
  return hit ? { tab: hit[1], field: hit[2] } : null
}
