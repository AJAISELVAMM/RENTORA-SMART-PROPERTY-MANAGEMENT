import { useNavigate } from 'react-router-dom'
import { ArrowRight, ShieldCheck, Sparkles } from 'lucide-react'
import { usePageTitle } from '../../hooks'

export default function Home() {
  usePageTitle()
  const navigate = useNavigate()

  return (
    <div className="h-full min-h-0 overflow-hidden">
      <section className="rentora-hero relative h-full min-h-0 overflow-hidden">
        <div className="absolute inset-y-0 right-0 w-[58%]">
          <img
            src="/images/rentora-hero.jpg"
            alt="Modern luxury property"
            className="h-full w-full object-cover object-[62%_center]"
          />
          <div className="absolute inset-y-0 left-0 w-28 bg-gradient-to-r from-[#ede8ff] to-transparent" />
        </div>
        <div className="absolute inset-0 bg-gradient-to-r from-[#edeaff] via-[#edeaff]/90 to-[#edeaff]/15 xl:hidden" />
        <div className="rentora-hero-bottom" aria-hidden="true" />
        <div className="relative z-10 mx-auto flex h-full w-full max-w-[1380px] items-center px-6 py-[clamp(16px,5vh,64px)] lg:px-10">
          <div className="w-full max-w-[620px]">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#ded5ff] px-4 py-2.5 text-[13px] font-bold text-[#35208c]">
              <Sparkles className="h-4 w-4 text-[#7c3cff]" />
              AI-Powered Property Management
            </div>
            <h1 className="mt-4 font-display text-[clamp(32px,4.25vw,58px)] font-extrabold leading-[0.99] tracking-[-0.045em] text-[#111827] sm:mt-6 sm:text-[clamp(40px,4.25vw,58px)]">
              Manage Properties
              <br />
              Smarter. <span className="text-[#3e28b9]">Live Better.</span>
            </h1>
            <p className="mt-3 max-w-[510px] text-[clamp(14px,1.32vw,18px)] leading-[1.45] text-[#49566a] sm:mt-5">
              One intelligent platform to discover properties, manage rentals, track payments, organize agreements, and
              simplify property maintenance.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-2 sm:mt-7 sm:gap-4">
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="inline-flex h-[48px] items-center gap-2 rounded-[12px] bg-gradient-to-r from-[#5a25c6] to-[#3719ad] px-4 text-[14px] font-bold text-white shadow-[0_12px_28px_rgba(68,35,170,0.22)] transition hover:-translate-y-0.5 sm:h-[52px] sm:gap-3 sm:px-8 sm:text-[16px]"
              >
                Login <ArrowRight className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/register')}
                className="inline-flex h-[48px] items-center justify-center rounded-[12px] border-2 border-[#4c1db5] bg-white/70 px-5 text-[14px] font-bold text-[#1f2937] transition hover:bg-white sm:h-[52px] sm:px-8 sm:text-[16px]"
              >
                Create Account
              </button>
            </div>
            <div className="mt-6 flex items-center gap-3 sm:mt-10 sm:gap-8">
              {['Secure', 'Reliable', 'Easy to Use'].map((label) => (
                <div
                  key={label}
                  className="flex items-center gap-1.5 whitespace-nowrap text-[11px] font-bold text-[#252d3b] sm:gap-2 sm:text-[15px]"
                >
                  <ShieldCheck className="h-5 w-5 shrink-0 text-[#4a28bf] sm:h-7 sm:w-7" />
                  {label}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
