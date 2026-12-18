import { Link } from 'react-router-dom'
import { ArrowRight, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react'
import BrandLogo from '../common/BrandLogo'

const columns = [
  {
    title: 'Explore',
    links: [
      { label: 'Properties for rent', to: '/properties?purpose=Rent' },
      { label: 'Properties for sale', to: '/properties?purpose=Sale' },
      { label: 'Popular locations', to: '/properties' },
      { label: 'List your property', to: '/register?role=owner' },
    ],
  },
  {
    title: 'Platform',
    links: [
      { label: 'About us', to: '/about' },
      { label: 'How it works', to: '/about#how-it-works' },
      { label: 'Contact', to: '/contact' },
      { label: 'Sign in', to: '/login' },
    ],
  },
]

export default function PublicFooter() {
  return (
    <footer className="border-t border-white/[0.07] bg-[#081827] text-slate-300">
      <div className="container-page py-12 lg:py-14">
        <div className="grid gap-10 lg:grid-cols-[1.3fr_1fr_1fr_1.15fr]">
          <div>
            <Link to="/" className="flex items-center gap-2.5">
              <BrandLogo className="h-11 w-11" />
              <span>
                <span className="block font-display text-sm font-bold text-white">Rentora</span>
                <span className="block text-[9px] font-semibold uppercase tracking-[0.18em] text-slate-500">Smart Property Management</span>
              </span>
            </Link>
            <p className="mt-4 max-w-xs text-[12px] leading-relaxed text-slate-400">
              A connected property workspace for owners, tenants and buyers — with practical intelligence built into every
              step.
            </p>
            <div className="mt-4 flex items-center gap-2 rounded-lg border border-white/[0.07] bg-white/[0.03] px-3 py-2 text-[10px] text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" /> Verified listings &amp; structured workflows
            </div>
          </div>

          {columns.map((column) => (
            <div key={column.title}>
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">{column.title}</h3>
              <ul className="mt-3 space-y-2.5">
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link to={link.to} className="group inline-flex items-center gap-1 text-[12px] text-slate-400 transition hover:text-white">
                      {link.label}
                      <ArrowRight className="h-3 w-3 opacity-0 transition group-hover:opacity-100" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500">Get in touch</h3>
            <ul className="mt-3 space-y-3 text-[12px] text-slate-400">
              <li className="flex items-start gap-2"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-500" /> Chennai, Tamil Nadu, India</li>
              <li className="flex items-center gap-2"><Phone className="h-3.5 w-3.5 text-slate-500" /> +91 44 4000 1200</li>
              <li className="flex items-center gap-2"><Mail className="h-3.5 w-3.5 text-slate-500" /> support@rentora.in</li>
            </ul>
            <Link to="/contact" className="mt-4 inline-flex items-center gap-1.5 text-[12px] font-semibold text-blue-300 hover:text-white">
              Talk to our team <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </div>
      <div className="border-t border-white/[0.06]">
        <div className="container-page flex flex-col gap-2 py-4 text-[10.5px] text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 Rentora. Smart Property Management.</p>
          <div className="flex gap-4">
            <Link to="/about" className="hover:text-slate-300">Privacy</Link>
            <Link to="/about" className="hover:text-slate-300">Terms</Link>
            <span>Role-scoped access &amp; privacy controls.</span>
          </div>
        </div>
      </div>
    </footer>
  )
}
