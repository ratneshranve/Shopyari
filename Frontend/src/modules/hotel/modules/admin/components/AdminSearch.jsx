import { useEffect, useMemo, useRef, useState } from "react"
import { useNavigate } from "react-router-dom"
import { Search } from "lucide-react"
import { useAuthStore } from "@hotelapp/core/auth/auth.store.js"
import { hasPermission, permissionForPath } from "../constants/permissions.js"
import { adminSidebarMenu } from "../constants/adminSidebarMenu.js"

// Every page of the sidebar menu as { path, label, trail }, e.g. "Cancelled" under "Bookings"
function menuPages(items, trail = []) {
  return items.flatMap((item) => {
    if (item.items) return menuPages(item.items, [item.label])
    if (item.subItems) return menuPages(item.subItems.map((s) => ({ ...s, superAdminOnly: s.superAdminOnly || item.superAdminOnly })), [...trail, item.label])
    return item.path ? [{ ...item, trail }] : []
  })
}

// Top bar search: type a page name, then click it or press Enter. Ctrl+K (Cmd+K) opens it.
// Only pages this admin is allowed to open are listed.
export default function AdminSearch() {
  const navigate = useNavigate()
  const user = useAuthStore((s) => s.user)
  const [query, setQuery] = useState("")
  const [open, setOpen] = useState(false)
  const [index, setIndex] = useState(0)
  const inputRef = useRef(null)
  const boxRef = useRef(null)
  const listRef = useRef(null)

  const pages = useMemo(() => menuPages(adminSidebarMenu).filter((p) =>
    (!p.superAdminOnly || user?.role === "ADMIN") && hasPermission(user, p.permission || permissionForPath(p.path))), [user])

  const results = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    return pages.filter((p) => {
      const text = [...p.trail, p.label].join(" ").toLowerCase()
      return words.every((w) => text.includes(w))
    })
  }, [pages, query])

  const close = () => { setOpen(false); setQuery(""); setIndex(0); inputRef.current?.blur() }
  const go = (page) => { if (!page) return; close(); navigate(page.path) }

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setOpen(true)
        setTimeout(() => inputRef.current?.focus(), 0)
      }
    }
    const onClick = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false) }
    document.addEventListener("keydown", onKey)
    document.addEventListener("mousedown", onClick)
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("mousedown", onClick) }
  }, [])

  useEffect(() => { listRef.current?.children[index]?.scrollIntoView({ block: "nearest" }) }, [index])

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault()
      setOpen(true)
      if (results.length) setIndex((i) => (i + (e.key === "ArrowDown" ? 1 : results.length - 1)) % results.length)
    } else if (e.key === "Enter") go(results[index])
    else if (e.key === "Escape") close()
  }

  return (
    <div ref={boxRef} className="md:relative md:mx-4 md:flex md:max-w-md md:flex-1 md:justify-center xl:mx-8">
      {/* Phones show a button; the box below drops down under the top bar */}
      <button type="button" aria-label="Search" onClick={() => { setOpen((o) => !o); setTimeout(() => inputRef.current?.focus(), 0) }}
        className="flex h-10 w-10 items-center justify-center rounded-full border border-neutral-200 bg-neutral-50 text-neutral-700 md:hidden">
        <Search className="h-5 w-5" />
      </button>

      <div className={`${open ? "block" : "hidden"} absolute inset-x-2 top-full z-50 mt-1 md:static md:mt-0 md:block md:w-full`}>
        <div className="flex w-full items-center gap-2 rounded-full border border-neutral-200 bg-neutral-100 px-4 py-2 text-neutral-600 focus-within:ring-2 focus-within:ring-blue-500">
          <Search className="h-4 w-4 shrink-0 text-neutral-700" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setIndex(0); setOpen(true) }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            placeholder="Search"
            aria-label="Search admin pages"
            autoComplete="off"
            spellCheck="false"
            className="min-w-0 flex-1 bg-transparent text-sm text-neutral-900 placeholder:text-neutral-700 focus:outline-none"
          />
          <span className="hidden rounded border border-neutral-200 bg-white px-2 py-0.5 text-xs text-neutral-600 md:inline">Ctrl+K</span>
        </div>

        {open && (
          <div className="mt-2 rounded-lg border border-neutral-200 bg-white shadow-lg md:absolute md:inset-x-0 md:top-full">
            {results.length ? (
              <ul ref={listRef} className="max-h-80 overflow-y-auto p-1">
                {results.map((p, i) => (
                  <li key={p.path}>
                    <button type="button" onClick={() => go(p)} onMouseEnter={() => setIndex(i)}
                      className={`flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-sm ${i === index ? "bg-neutral-100" : ""}`}>
                      <span className="font-medium text-neutral-900">{p.label}</span>
                      <span className="truncate text-xs text-neutral-500">{p.trail.join(" › ")}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-4 py-3 text-sm text-neutral-500">No page found</p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
