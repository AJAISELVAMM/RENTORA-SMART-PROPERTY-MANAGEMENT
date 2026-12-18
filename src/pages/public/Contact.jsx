import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  ShieldCheck,
} from 'lucide-react'
import { contactSchema } from '../../validations'
import Input from '../../components/common/Input'
import Textarea from '../../components/common/Textarea'
import Select from '../../components/common/Select'
import Button from '../../components/common/Button'
import PropertyMap from '../../components/property/PropertyMap'
import { usePageTitle } from '../../hooks'
import { notify } from '../../components/common/Toast'

const faqs = [
  {
    q: 'Is this a working property platform?',
    a: 'Rentora connects owners, tenants, and buyers across property discovery, enquiries, rental tracking, maintenance, and document workflows.',
  },
  {
    q: 'Can I create an administrator account?',
    a: 'No. Administrator registration is intentionally disabled publicly and restricted to internal platform operations.',
  },
  {
    q: 'How are uploaded images and PDFs handled?',
    a: 'Uploads are validated for file type and size. Property photos are linked to listings while private documents remain isolated behind role-scoped access.',
  },
  {
    q: 'Do payments get automatically verified?',
    a: 'No. UPI or cash transfers happen outside the platform. A tenant records the payment reference and proof; the owner manually confirms receipt.',
  },
  {
    q: 'How do the AI tools work?',
    a: 'Predictive maintenance, agreement extraction, and photo comparison provide advisory insights to assist property operations.',
  },
]

export default function Contact() {
  usePageTitle('Contact us')
  const [success, setSuccess] = useState(false)
  const [openFaq, setOpenFaq] = useState(0)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(contactSchema),
    defaultValues: { name: '', email: '', phone: '', subject: 'Property enquiry', message: '' },
  })

  const submit = async () => {
    await new Promise((resolve) => setTimeout(resolve, 650))
    setSuccess(true)
    reset()
    notify.success('Message received', 'Thank you for reaching out. Your enquiry has been recorded.')
  }

  return (
    <div>
      <section className="border-b border-line bg-surface">
        <div className="container-page py-10 sm:py-14">
          <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-accent">Contact</p>
              <h1 className="mt-2 font-display text-[32px] font-bold leading-tight tracking-tight text-ink sm:text-[40px]">Let’s talk about better property operations.</h1>
              <p className="mt-3 max-w-lg text-[12.5px] leading-relaxed text-muted">
                Questions about Rentora, a property workflow, or support? Send a message or reach our team using the details below.
              </p>
              <div className="mt-5 inline-flex items-center gap-2 rounded-xl border border-line bg-app px-3 py-2 text-[10.5px] text-muted">
                <ShieldCheck className="h-3.5 w-3.5 text-success" /> Direct support for owners, tenants, and buyers.
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { icon: Mail, label: 'Email', value: 'support@rentora.in', note: 'General enquiries' },
                { icon: Phone, label: 'Phone', value: '+91 44 4000 1200', note: 'Mon–Fri, 9 AM–6 PM' },
                { icon: MapPin, label: 'Office', value: 'Guindy, Chennai', note: 'Tamil Nadu, India' },
                { icon: Clock3, label: 'Response', value: 'Within one day', note: 'Business hours' },
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-line bg-app p-4">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-soft text-accent"><item.icon className="h-4 w-4" /></span>
                  <p className="mt-2.5 text-[9px] font-semibold uppercase tracking-wide text-muted">{item.label}</p>
                  <p className="mt-1 text-[11.5px] font-semibold text-ink">{item.value}</p>
                  <p className="mt-0.5 text-[9.5px] text-muted">{item.note}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="container-page py-10 sm:py-14">
        <div className="grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="card p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white"><MessageSquare className="h-4 w-4" /></span>
              <div>
                <h2 className="font-display text-[15px] font-bold text-ink">Send us a message</h2>
                <p className="text-[10.5px] text-muted">All fields are required except where noted.</p>
              </div>
            </div>

            {success ? (
              <div className="mt-5 rounded-xl border border-success/20 bg-success-soft p-4 text-center">
                <CheckCircle2 className="mx-auto h-7 w-7 text-success" />
                <p className="mt-2 text-[12px] font-semibold text-ink">Message received</p>
                <p className="mt-1 text-[10.5px] leading-relaxed text-muted">Your message has been logged. You can send another enquiry below if needed.</p>
                <Button variant="secondary" size="sm" className="mt-3" onClick={() => setSuccess(false)}>Send another</Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit(submit)} className="mt-5 space-y-4" noValidate>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input label="Your name" required placeholder="Full name" error={errors.name?.message} {...register('name')} />
                  <Input label="Email" type="email" required placeholder="you@example.com" error={errors.email?.message} {...register('email')} />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Input label="Phone" type="tel" required placeholder="98765 43210" error={errors.phone?.message} {...register('phone')} />
                  <Select
                    label="Subject"
                    required
                    error={errors.subject?.message}
                    options={['Property enquiry', 'Owner support', 'Tenant support', 'Platform feedback', 'Partnership', 'Other']}
                    {...register('subject')}
                  />
                </div>
                <Textarea label="Message" required rows={5} placeholder="How can we help?" error={errors.message?.message} {...register('message')} />
                <Button type="submit" loading={isSubmitting}>Send message <ArrowRight className="h-4 w-4" /></Button>
                <p className="text-[9.5px] leading-relaxed text-muted">Please avoid sharing sensitive banking credentials or passwords in this contact form.</p>
              </form>
            )}
          </div>

          <div>
            <div className="card overflow-hidden">
              <div className="p-4">
                <h2 className="font-display text-[14px] font-bold text-ink">Office location</h2>
                <p className="mt-1 text-[10.5px] text-muted">Guindy, Chennai · OpenStreetMap</p>
              </div>
              <div className="px-4 pb-4">
                <PropertyMap
                  lat={13.0067}
                  lng={80.2206}
                  title="Rentora Office"
                  address="Guindy, Chennai, Tamil Nadu"
                  height="h-[280px]"
                />
              </div>
            </div>
            <div className="card mt-4 p-4">
              <h2 className="font-display text-[14px] font-bold text-ink">Frequently asked</h2>
              <div className="mt-3 divide-y divide-line">
                {faqs.map((faq, index) => (
                  <div key={faq.q}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(openFaq === index ? -1 : index)}
                      className="flex w-full items-center justify-between gap-3 py-3 text-left"
                      aria-expanded={openFaq === index}
                    >
                      <span className="text-[11px] font-semibold text-ink">{faq.q}</span>
                      <ChevronDown className={`h-3.5 w-3.5 shrink-0 text-muted transition ${openFaq === index ? 'rotate-180' : ''}`} />
                    </button>
                    {openFaq === index ? <p className="pb-3 text-[10.5px] leading-relaxed text-muted">{faq.a}</p> : null}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
