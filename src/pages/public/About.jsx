import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  BrainCircuit,
  Building2,
  CheckCircle2,
  Eye,
  FileCheck2,
  HeartHandshake,
  MapPin,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react'
import Button from '../../components/common/Button'
import { usePageTitle } from '../../hooks'
import { useAuth } from '../../context/AuthContext'

const values = [
  { icon: ShieldCheck, title: 'Clarity before claims', text: 'Unverified data is clearly marked. Workflow states are visible rather than implied.' },
  { icon: Eye, title: 'Private by design', text: 'Private documents and public listings are separated, and owner contact details are not exposed in public discovery.' },
  { icon: HeartHandshake, title: 'People first', text: 'Owners, tenants and buyers each get a focused experience instead of one crowded dashboard.' },
  { icon: FileCheck2, title: 'Traceable by default', text: 'Status histories, notes and access records make it easier to understand what happened and when.' },
]

export default function About() {
  usePageTitle('About us')
  const navigate = useNavigate()
  const { user } = useAuth()

  return (
    <div>
      <section className="border-b border-line bg-surface">
        <div className="container-page py-12 sm:py-16">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/15 bg-accent-soft px-3 py-1.5 text-[10px] font-semibold text-accent">
              <Sparkles className="h-3.5 w-3.5" /> About Rentora
            </span>
            <h1 className="mt-4 font-display text-[32px] font-bold leading-tight tracking-[-0.03em] text-ink sm:text-[42px]">
              Better property operations start with a shared source of truth.
            </h1>
            <p className="mx-auto mt-4 max-w-2xl text-[13px] leading-relaxed text-muted sm:text-[14px]">
              Rentora is an intelligent property platform: one place to discover, rent,
              buy, manage and document residential and commercial property across India.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Button onClick={() => navigate(user ? (user.role === 'owner' ? '/owner/dashboard' : user.role === 'admin' ? '/admin/dashboard' : '/user/dashboard') : '/register')}>
                Explore the workspace <ArrowRight className="h-4 w-4" />
              </Button>
              <Button variant="secondary" onClick={() => navigate('/contact')}>Contact us</Button>
            </div>
          </div>
        </div>
      </section>

      <section className="container-page py-12 sm:py-16">
        <div className="grid gap-8 lg:grid-cols-[0.95fr_1.05fr] lg:items-center">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-accent">The problem</p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-ink sm:text-[30px]">
              Property work is connected. The tools usually are not.
            </h2>
            <p className="mt-3 text-[12.5px] leading-relaxed text-muted">
              A single tenancy can involve listings, enquiries, identity checks, agreements, deposits, rent confirmations,
              maintenance and inspections. When those live in separate chats, folders and spreadsheets, important context
              gets lost.
            </p>
            <p className="mt-3 text-[12.5px] leading-relaxed text-muted">
              This concept brings the relationship together, gives each role a focused workspace and makes limitations
              visible — especially where payments, signatures and AI outputs are involved.
            </p>
            <div className="mt-6 grid grid-cols-3 gap-3">
              {[['3', 'role experiences'], ['9', 'core owner modules'], ['1', 'shared design system']].map(([value, label]) => (
                <div key={label} className="rounded-xl border border-line bg-surface p-3.5">
                  <p className="font-display text-xl font-bold text-ink">{value}</p>
                  <p className="mt-1 text-[9.5px] leading-snug text-muted">{label}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="relative overflow-hidden rounded-2xl">
            <img src="/images/living-2.jpg" alt="Modern living room" className="h-[320px] w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-brand/80 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-5 text-white">
              <p className="text-[10px] font-medium uppercase tracking-[0.15em] text-blue-200">A single workspace</p>
              <p className="mt-1 max-w-sm font-display text-lg font-bold leading-snug">Listings, people and operational details in context.</p>
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-line bg-surface py-12 sm:py-16" id="how-it-works">
        <div className="container-page">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-accent">How the platform is structured</p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-ink sm:text-[30px]">Three roles, one connected flow</h2>
          </div>
          <div className="mt-7 grid gap-4 md:grid-cols-3">
            {[
              { icon: Building2, role: 'Owner', title: 'Run the portfolio', text: 'Publish properties, manage tenants and buyers, create agreements, verify payments and track finances.' },
              { icon: Users, role: 'Tenant / Buyer', title: 'Move with confidence', text: 'Discover properties, enquire, sign in to a rental workspace, pay rent, request maintenance and review documents.' },
              { icon: ShieldCheck, role: 'Admin', title: 'Keep the platform trusted', text: 'Review users and listings, monitor reports, oversee payment metadata and manage storage health.' },
            ].map((item) => (
              <div key={item.role} className="rounded-2xl border border-line bg-app p-5">
                <div className="flex items-center justify-between">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand text-white"><item.icon className="h-4 w-4" /></span>
                  <span className="rounded-full bg-surface px-2.5 py-1 text-[9px] font-semibold text-muted ring-1 ring-line">{item.role}</span>
                </div>
                <h3 className="mt-4 font-display text-[14px] font-bold text-ink">{item.title}</h3>
                <p className="mt-2 text-[11px] leading-relaxed text-muted">{item.text}</p>
              </div>
            ))}
          </div>
          <div className="mx-auto mt-8 max-w-3xl rounded-2xl border border-line bg-app p-5">
            <h3 className="font-display text-sm font-bold text-ink">A note on AI and trust</h3>
            <p className="mt-2 text-[11px] leading-relaxed text-muted">
              Rentora provides structured tools for predictive maintenance scoring, agreement term extraction, and
              move-in/move-out photo comparison with clear confidence indicators and advisory disclaimers.
            </p>
          </div>
        </div>
      </section>

      <section className="container-page py-12 sm:py-16">
        <div className="grid gap-8 lg:grid-cols-[0.85fr_1.15fr]">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-accent">What we value</p>
            <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-ink sm:text-[30px]">Designed for trust, not theatre.</h2>
            <p className="mt-3 text-[12.5px] leading-relaxed text-muted">
              A credible property platform needs more than a polished dashboard. It needs honest states, clear permissions
              and sensible hand-offs to real-world processes.
            </p>
            <div className="mt-5 rounded-xl border border-warning/20 bg-warning-soft p-4">
              <p className="flex items-center gap-1.5 text-[10.5px] font-semibold text-warning"><MapPin className="h-3.5 w-3.5" /> Verification &amp; privacy</p>
              <p className="mt-1 text-[10px] leading-relaxed text-warning/90">
                Owner verification of payments, role-scoped document storage, and privacy-preserving approximate public map coordinates are enforced across the platform.
              </p>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {values.map((value) => (
              <div key={value.title} className="card p-4">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-soft text-accent"><value.icon className="h-4 w-4" /></span>
                <h3 className="mt-3 text-[12px] font-semibold text-ink">{value.title}</h3>
                <p className="mt-1.5 text-[10.5px] leading-relaxed text-muted">{value.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-t border-line bg-surface py-12">
        <div className="container-page text-center">
          <div className="mx-auto flex max-w-2xl flex-col items-center">
            <BrainCircuit className="h-6 w-6 text-accent" />
            <h2 className="mt-3 font-display text-xl font-bold text-ink">Curious how the workflows fit together?</h2>
            <p className="mt-1.5 text-[12px] text-muted">Sign in to explore the owner, tenant, and buyer workspaces directly.</p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button onClick={() => navigate('/login')}>Sign in to Rentora</Button>
              <Button variant="secondary" onClick={() => navigate('/properties')}>Browse properties</Button>
            </div>
            <p className="mt-3 flex items-center gap-1.5 text-[9.5px] text-muted"><CheckCircle2 className="h-3 w-3 text-success" /> Role-scoped dashboards for owners, tenants, and buyers.</p>
          </div>
        </div>
      </section>
    </div>
  )
}
