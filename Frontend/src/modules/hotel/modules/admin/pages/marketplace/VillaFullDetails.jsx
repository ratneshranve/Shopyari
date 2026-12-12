import { useEffect, useState } from "react"
import { adminAPI } from "../../services/adminAPI.js"
import { assetUrl } from "@hotelapp/services/api/config.js"
import PhotoViewer from "@hotelapp/shared/components/PhotoViewer.jsx"
import { googleMapsLink } from "@hotelapp/shared/components/MapPin.jsx"

// Everything the host filled in for a villa, read only, for the admin to check before approving.
// Prices, papers, the electricity bill and the host video are shown by the review popup itself.

const rupees = (paise) => `₹${((paise || 0) / 100).toLocaleString("en-IN")}`
const isPdf = (url) => /\.pdf($|\?)/i.test(url || "")
const yesNo = (v) => (v ? "Yes" : "No")

const Section = ({ title, children }) => (
  <section className="rounded-lg border border-neutral-200 p-3">
    <p className="mb-2 font-semibold text-neutral-800">{title}</p>
    {children}
  </section>
)

const Facts = ({ items }) => (
  <dl className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
    {items.map(([label, value, wide]) => (
      <div key={label} className={wide ? "sm:col-span-2" : ""}>
        <dt className="text-xs text-neutral-500">{label}</dt>
        <dd className="whitespace-pre-line break-words text-neutral-800">{value === 0 || value ? value : <span className="text-neutral-400">Not filled</span>}</dd>
      </div>
    ))}
  </dl>
)

const Chips = ({ list, empty = "None chosen" }) => (list.length
  ? <ul className="flex flex-wrap gap-1.5">{list.map((x, i) => <li key={i} className="rounded-full border border-neutral-200 px-2.5 py-1 text-xs">{x}</li>)}</ul>
  : <p className="text-neutral-400">{empty}</p>)

export default function VillaFullDetails({ villa }) {
  const [photo, setPhoto] = useState("")
  const [amenityNames, setAmenityNames] = useState(null)
  useEffect(() => {
    adminAPI.list("amenities", { limit: 200 })
      .then((d) => setAmenityNames(new Map(d.items.map((a) => [String(a._id), a.name]))))
      .catch(() => setAmenityNames(new Map())) // an admin without access to amenities still sees how many were chosen
  }, [])

  const thumb = (url, caption) => (
    <figure key={url} className="w-28">
      <button type="button" onClick={() => setPhoto(assetUrl(url))} aria-label={`Open ${caption || "photo"} full screen`} className="block h-20 w-28 cursor-zoom-in overflow-hidden rounded-lg bg-neutral-100">
        <img src={assetUrl(url)} alt={caption || ""} loading="lazy" className="h-full w-full object-cover" />
      </button>
      {caption && <figcaption className="mt-0.5 truncate text-xs text-neutral-500">{caption}</figcaption>}
    </figure>
  )

  const gallery = villa.gallery || []
  const amenities = (villa.amenities || []).map(String)
  const spaces = villa.spaces || []
  const highlights = villa.highlights || []
  const extras = villa.extras || []
  const point = villa.geo?.coordinates?.length ? { lat: villa.geo.coordinates[1], lng: villa.geo.coordinates[0] } : null

  return (
    <div className="space-y-3">
      {photo && <PhotoViewer src={photo} onClose={() => setPhoto("")} />}

      <Section title="Basics">
        <Facts items={[["Villa name", villa.name], ["Property type", villa.propertyType], ["Description", villa.description, true]]} />
      </Section>

      <Section title="Location">
        <Facts items={[
          ["Full address", villa.address, true], ["Locality / area", villa.locality], ["City", villa.city], ["State", villa.state], ["Country", villa.country], ["Pincode", villa.pincode],
          ["Map pin", point && <a href={googleMapsLink(point)} target="_blank" rel="noreferrer" className="text-blue-600 underline">{point.lat}, {point.lng}</a>],
          ["Check-in instructions", villa.checkInInstructions, true], ["Parking information", villa.parkingInfo, true],
        ]} />
      </Section>

      <Section title={`Photos (${gallery.length})`}>
        <div className="flex flex-wrap gap-2">
          {villa.coverImage && !gallery.some((g) => g.url === villa.coverImage) && thumb(villa.coverImage, "Cover")}
          {gallery.map((g) => thumb(g.url, g.url === villa.coverImage ? `Cover · ${g.category}` : g.category))}
        </div>
        {!villa.coverImage && gallery.length === 0 && <p className="text-neutral-400">No photos</p>}
      </Section>

      <Section title="Rooms and capacity">
        <Facts items={[["Bedrooms", villa.bedrooms], ["Beds", villa.beds], ["Bathrooms", villa.bathrooms], ["Max guests", villa.maxGuests]]} />
        <p className="mb-1 mt-3 text-xs text-neutral-500">Who can book</p>
        <Chips list={villa.groupTypes || []} />
        <p className="mb-1 mt-3 text-xs text-neutral-500">Amenities ({amenities.length})</p>
        {amenityNames && <Chips list={amenities.map((id) => amenityNames.get(id) || "Amenity (name not available)")} />}
      </Section>

      <Section title="Highlights and inside the villa">
        <Chips list={highlights.map((h) => [h.title, h.subtitle].filter(Boolean).join(": "))} empty="No highlights" />
        {spaces.length === 0 ? <p className="mt-2 text-neutral-400">No rooms or spaces added</p> : (
          <ul className="mt-3 space-y-2">
            {spaces.map((s, i) => (
              <li key={i} className="flex items-start gap-3">
                {s.image ? thumb(s.image) : <div className="flex h-20 w-28 shrink-0 items-center justify-center rounded-lg bg-neutral-100 text-xs text-neutral-400">No photo</div>}
                <div><p className="font-medium text-neutral-800">{s.name}</p><p className="text-neutral-600">{s.details}</p></div>
              </li>
            ))}
          </ul>
        )}
        {villa.videoUrl && (
          <div className="mt-3">
            <p className="mb-1 text-xs text-neutral-500">About video</p>
            <video src={assetUrl(villa.videoUrl)} controls preload="metadata" className="max-h-72 w-full rounded-lg bg-black" />
          </div>
        )}
      </Section>

      <Section title="Booking settings">
        <Facts items={[
          ["Confirmation", villa.confirmationMode === "request" ? "Request to book" : "Instant booking"], ["Calendar open (days ahead)", villa.maxAdvanceDays],
          ["Check-in time", villa.checkInTime], ["Check-out time", villa.checkOutTime],
          ["Same-day booking", yesNo(villa.allowSameDay !== false)], ["Security deposit covers", villa.securityDepositNote],
        ]} />
      </Section>

      <Section title="Add-ons and food">
        {extras.length === 0 ? <p className="text-neutral-400">None offered</p> : (
          <ul className="space-y-2">
            {extras.map((x) => (
              <li key={x.key} className="rounded-lg bg-neutral-50 p-2">
                <p className="font-medium text-neutral-800">{x.name} {x.type === "meal" && <span className="text-xs text-neutral-500">(meal, {x.diet === "Both" ? "Veg + Non-veg" : x.diet})</span>}</p>
                <p className="text-neutral-600">
                  {x.type === "meal" ? `Adult ${rupees(x.pricePaise)}, child ${rupees(x.childPricePaise)} per day` : `${rupees(x.pricePaise)} ${x.per === "night" ? "per day" : "per booking"}`}
                </p>
                {x.description && <p className="text-neutral-600">{x.description}</p>}
                {(x.menu || []).length > 0 && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    {x.menu.map((url, i) => (isPdf(url) ? <a key={url} href={assetUrl(url)} target="_blank" rel="noreferrer" className="text-blue-600 underline">Menu PDF</a> : thumb(url, `Menu ${i + 1}`)))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
        {villa.mealNote && <p className="mt-2 text-neutral-600">Meal policy: {villa.mealNote}</p>}
      </Section>

      <Section title="House rules">
        {(villa.houseRules || []).length === 0 ? <p className="text-neutral-400">No house rules</p> : <ul className="list-disc space-y-0.5 pl-5 text-neutral-700">{villa.houseRules.map((r, i) => <li key={i}>{r}</li>)}</ul>}
      </Section>
    </div>
  )
}
