import type { Metadata } from "next";
import { notFound } from "next/navigation";
import UseCasePage from "@/components/marketing/UseCasePage";
import { buildComparisonJsonLd } from "@/lib/comparisonJsonLd";
import { SITE_NAME, SITE_OG_IMAGE, SITE_URL } from "@/lib/site";
import { USE_CASES, USE_CASES_PUBLISHED, USE_CASES_UPDATED, getUseCase } from "@/lib/useCases";

export const dynamicParams = false;

export function generateStaticParams() {
  return USE_CASES.map((useCase) => ({ slug: useCase.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const useCase = getUseCase(slug);
  if (!useCase) return {};

  const url = `${SITE_URL}/para/${useCase.slug}`;
  return {
    title: useCase.title,
    description: useCase.description,
    keywords: useCase.keywords,
    alternates: { canonical: `/para/${useCase.slug}` },
    openGraph: {
      images: [SITE_OG_IMAGE],
      type: "website",
      url,
      siteName: SITE_NAME,
      locale: "es_AR",
      title: `${useCase.title} | ${SITE_NAME}`,
      description: useCase.description,
    },
    twitter: {
      card: "summary_large_image",
      title: useCase.title,
      description: useCase.description,
    },
  };
}

export default async function ParaPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const useCase = getUseCase(slug);
  if (!useCase) notFound();

  const pageUrl = `${SITE_URL}/para/${useCase.slug}`;
  const jsonLd = buildComparisonJsonLd({
    pageUrl,
    name: useCase.title,
    description: useCase.description,
    breadcrumbLabel: useCase.breadcrumbLabel,
    publishedISO: USE_CASES_PUBLISHED,
    modifiedISO: USE_CASES_UPDATED,
    faqs: useCase.faqs,
  });

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <UseCasePage useCase={useCase} />
    </>
  );
}
