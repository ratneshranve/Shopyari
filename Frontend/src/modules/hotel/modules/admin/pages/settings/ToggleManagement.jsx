import { useEffect } from "react"
import { Info, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { useToggles } from "@hotelapp/core/settings/toggles.store.js"
import { errorMessage } from "@hotelapp/services/api/axios.js"

// Turning the whole hotel module on/off is Global Settings > Modules, and guests sign up with their Shopyari
// account, so the only switch left here is whether new Hotel Partners can register.
const SWITCHES = [
  {
    field: "hotelRegistration",
    title: "New Hotel Partner sign-ups",
    help: "When off, new hotel and villa owners cannot create a Hotel Partner account. Partners who already joined can still sign in.",
    saved: "Partner sign-ups",
  },
]

function Switch({ checked, saving, label, onClick }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={saving}
      onClick={onClick}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none disabled:opacity-60 ${
        checked ? "bg-blue-600" : "bg-slate-200"
      }`}
    >
      {saving ? (
        <Loader2 className="absolute inset-0 m-auto h-3.5 w-3.5 animate-spin text-white" />
      ) : (
        <span
          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
            checked ? "translate-x-5" : "translate-x-0"
          }`}
        />
      )}
    </button>
  )
}

export default function ToggleManagement() {
  const { toggles, loading, saving, load, update } = useToggles()

  useEffect(() => {
    load().catch((err) => toast.error(errorMessage(err)))
  }, [load])

  const flip = async ({ field, saved }) => {
    try {
      await update({ [field]: !toggles[field] }, field)
      toast.success(`${saved} updated`)
    } catch (err) {
      toast.error(err.message)
    }
  }

  if (loading && !toggles) {
    return (
      <div className="p-4 lg:p-6 min-h-[60vh] flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
      </div>
    )
  }
  if (!toggles) return null

  const card = "flex items-center justify-between border border-slate-100 p-4 rounded-xl bg-slate-50/50"

  return (
    <div className="p-4 lg:p-6 bg-slate-50 min-h-full">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 mb-4">
        <div>
          <h1 className="text-xl lg:text-2xl font-bold text-slate-900">Partner sign-ups</h1>
          <p className="text-xs lg:text-sm text-slate-500 mt-1">Choose whether new owners can register on the Hotel Partner app.</p>
        </div>
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 flex items-start gap-3 max-w-md">
          <div className="mt-0.5"><Info className="w-4 h-4 text-amber-500" /></div>
          <div className="text-xs lg:text-sm text-slate-700">
            <p className="font-semibold text-amber-700 mb-0.5">Note</p>
            <p>The switch saves instantly. To turn Zomzo Hotel off completely, use Global Settings &gt; Modules.</p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow-sm border border-slate-200">
        <div className="px-4 py-4">
          <h3 className="text-sm font-semibold text-slate-900 mb-4">Hotel Partner app</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {SWITCHES.map((item) => (
              <div key={item.field} className={card}>
                <div>
                  <p className="text-sm font-semibold text-slate-800">{item.title}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{item.help}</p>
                </div>
                <Switch checked={toggles[item.field]} saving={saving === item.field} label={item.title} onClick={() => flip(item)} />
              </div>
            ))}

          </div>
        </div>
      </div>
    </div>
  )
}
