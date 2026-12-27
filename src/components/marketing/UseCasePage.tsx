import Link from "next/link";
import SiteHeader from "@/components/marketing/SiteHeader";
import SiteFooter from "@/components/marketing/SiteFooter";
import { otherUseCases, type UseCase } from "@/lib/useCases";

const PRIMARY_CTA =
  "inline-block rounded-control bg-brand-600 px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-brand-700";

const TEXT_LINK =
  "font-medium text-brand-700 underline decoration-brand-300 underline-offset-4 transition-colors hover:decoration-brand-700";

/**
 * Layout de las landings `/para/[slug]`.
 *
 * Sigue el sistema visual de la home post-rediseño: hero asimétrico, lista
 * de funciones (no grilla de tarjetas), FAQ en details, sin degradés y sin
 * emojis como íconos. El copy entra entero por props: acá no hay frases
 * genéricas para rellenar.
 */
export default function UseCasePage({ useCase }: { useCase: UseCase }) {
  const others = otherUseCases(useCase.slug);

  return (
    <div className="bg-white text-slate-900">
      <SiteHeader />

      <section className="border-b border-slate-200">
        <div className="mx-auto max-w-6xl px-4 pb-16 pt-12 sm:pt-20">
          <p className="text-sm font-semibold text-brand-700">{useCase.eyebrow}</p>
          <div className="mt-4 grid gap-8 lg:grid-cols-12 lg:gap-12">
            <h1 className="text-[2.35rem] font-semibold leading-[1.08] text-slate-900 sm:text-5xl lg:col-span-7 lg:text-[3.25rem]">
              {useCase.h1}
            </h1>
            <div className="lg:col-span-5 lg:self-end">
              <p className="text-lg leading-relaxed text-slate-600">{useCase.subtitle}</p>
              <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-4">
                <Link href="/login" className={PRIMARY_CTA}>
                  Armá tu primer invoice gratis
                </Link>
                <Link href="/invoice-de-ejemplo" className={TEXT_LINK}>
                  Ver un invoice de ejemplo
                </Link>
              </div>
              <p className="mt-4 text-sm text-slate-500">
                Sin tarjeta. El plan gratis no vence.{" "}
                <Link href="/precios" className={TEXT_LINK}>
                  Ver precios
                </Link>
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-brand-950 text-white">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:py-20">
          <p className="max-w-4xl text-[1.75rem] font-medium leading-snug sm:text-[2.5rem] sm:leading-[1.2]">
            {useCase.statement}
          </p>
        </div>
      </section>

      <section className="border-b border-slate-200">
        <div className="mx-auto max-w-6xl px-4 py-20">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-semibold leading-tight sm:text-4xl">{useCase.painsTitle}</h2>
            <p className="mt-4 leading-relaxed text-slate-600">{useCase.painsIntro}</p>
          </div>
          <dl className="mt-10 border-b border-slate-200">
            {useCase.pains.map((pain) => (
              <div
                key={pain.title}
                className="grid gap-2 border-t border-slate-200 py-6 md:grid-cols-12 md:gap-10"
              >
                <dt className="font-display text-xl font-semibold text-slate-900 md:col-span-4">
                  {pain.title}
                </dt>
                <dd className="leading-relaxed text-slate-600 md:col-span-7">{pain.body}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="border-b border-slate-200 bg-slate-50">
        <div className="mx-auto max-w-6xl px-4 py-20">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-semibold leading-tight sm:text-4xl">{useCase.stepsTitle}</h2>
            <p className="mt-4 leading-relaxed text-slate-600">{useCase.stepsIntro}</p>
          </div>
          <ol className="mt-12 space-y-10">
            {useCase.steps.map((step, index) => (
              <li key={step.title} className="grid gap-4 md:grid-cols-12 md:gap-10">
                <p className="font-display text-2xl font-semibold text-brand-700 md:col-span-1">
                  {String(index + 1).padStart(2, "0")}
                </p>
                <div className="md:col-span-10">
                  <h3 className="text-2xl font-semibold leading-snug">{step.title}</h3>
                  <p className="mt-3 max-w-3xl leading-relaxed text-slate-600">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="border-b border-slate-200">
        <div className="mx-auto max-w-6xl px-4 py-20">
          <h2 className="max-w-2xl text-3xl font-semibold leading-tight sm:text-4xl">
            {useCase.featuresTitle}
          </h2>
          <dl className="mt-10 border-b border-slate-200">
            {useCase.features.map((feature) => (
              <div
                key={feature.title}
                className="grid gap-2 border-t border-slate-200 py-6 md:grid-cols-12 md:gap-10"
              >
                <dt className="font-display text-xl font-semibold text-slate-900 md:col-span-4">
                  {feature.title}
                </dt>
                <dd className="leading-relaxed text-slate-600 md:col-span-7">{feature.body}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="border-b border-slate-200 bg-slate-50">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 lg:grid-cols-12">
          <h2 className="text-3xl font-semibold leading-tight sm:text-4xl lg:col-span-4">
            {useCase.faqTitle}
          </h2>
          <div className="divide-y divide-slate-200 border-y border-slate-200 lg:col-span-8">
            {useCase.faqs.map((faq) => (
              <details key={faq.q} className="group py-5">
                <summary className="cursor-pointer list-none font-semibold [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center justify-between gap-3">
                    {faq.q}
                    <span
                      className="text-lg font-normal text-slate-400 transition group-open:rotate-45"
                      aria-hidden
                    >
                      +
                    </span>
                  </span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-slate-600">{faq.a}</p>
                {faq.link ? (
                  <p className="mt-2 text-sm">
                    <Link href={faq.link.href} className={TEXT_LINK}>
                      {faq.link.label} →
                    </Link>
                  </p>
                ) : null}
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="border-b border-slate-200">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-20 lg:grid-cols-12">
          <h2 className="text-2xl font-semibold leading-snug lg:col-span-4">Seguí por acá</h2>
          <div className="lg:col-span-8">
            <ul className="space-y-3">
              {useCase.related.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className={TEXT_LINK}>
                    {item.label} →
                  </Link>
                </li>
              ))}
            </ul>
            <p className="mt-8 text-sm font-semibold uppercase tracking-wider text-slate-400">
              Otros perfiles
            </p>
            <ul className="mt-3 space-y-3">
              {others.map((item) => (
                <li key={item.slug}>
                  <Link href={`/para/${item.slug}`} className={TEXT_LINK}>
                    {item.navLabel} →
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-20">
        <div className="flex flex-col gap-8 border-t-4 border-brand-600 pt-10 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <h2 className="text-3xl font-semibold leading-tight sm:text-4xl">{useCase.ctaTitle}</h2>
            <p className="mt-3 leading-relaxed text-slate-600">{useCase.ctaBody}</p>
          </div>
          <Link href="/login" className={`shrink-0 ${PRIMARY_CTA}`}>
            Armá tu primer invoice gratis
          </Link>
        </div>
      </section>

      <SiteFooter />
    </div>
  );
}
