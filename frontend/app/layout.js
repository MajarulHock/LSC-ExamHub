import React, { Suspense } from 'react';
import '@fontsource-variable/plus-jakarta-sans/wght.css';
import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/jetbrains-mono/wght.css';
import '../styles/globals.css';
import AppProviders from '../components/providers/AppProviders';
import NavigationProgressBar from '../components/ui/NavigationProgressBar';

function resolveSiteUrl() {
  const raw = (process.env.APP_URL || process.env.NEXT_PUBLIC_SITE_URL || 'https://learnstudycenter.com').trim();
  try {
    return new URL(raw);
  } catch (_) {
    return new URL('https://learnstudycenter.com');
  }
}

const siteUrl = resolveSiteUrl();
const appTitle = process.env.NEXT_PUBLIC_APP_NAME || 'LSC ExamHub';
const orgName = process.env.NEXT_PUBLIC_ORG_NAME || 'Learn Study Center';

export const metadata = {
  metadataBase: siteUrl,
  title: {
    default: `${appTitle} — ${orgName} | Online Exam, LMS & OMR Platform`,
    template: `%s | ${appTitle} — ${orgName}`,
  },
  description:
    'Learn Study Center (LSC ExamHub) is an authoritative multi-branch Learning Management System, online examination portal, study material library, online admission platform, and 300-DPI OMR assessment suite.',
  keywords: [
    'LSC ExamHub',
    'Learn Study Center',
    'Online Examination Platform',
    'LMS Coaching Center',
    'OMR Sheet Evaluation',
    'Computer Education Kolkata',
    'Student Admission Portal',
    'Mock Test Series',
    'Multi Branch Coaching Management',
  ],
  authors: [{ name: orgName, url: siteUrl.toString() }],
  creator: orgName,
  publisher: orgName,
  category: 'Education',
  alternates: {
    canonical: '/',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
  },
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: '/',
    siteName: `${appTitle} — ${orgName}`,
    title: `${appTitle} — ${orgName} | Online Exam, LMS & OMR Platform`,
    description:
      'Structured academic courses, server-timed online exams, digital notes, online classes, and verified certification across physical and virtual branches.',
    images: [
      {
        url: '/logo/logo.png',
        width: 512,
        height: 512,
        alt: `${orgName} Official Logo`,
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: `${appTitle} — ${orgName}`,
    description:
      'Enterprise Learning Management, Online Examination & OMR Processing Platform by Learn Study Center.',
    images: ['/logo/logo.png'],
  },
  icons: {
    icon: '/logo/logo.png',
    apple: '/logo/logo.png',
  },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

const structuredJsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': ['EducationalOrganization', 'LocalBusiness'],
      '@id': `${siteUrl.origin}/#organization`,
      name: `${orgName} (${appTitle})`,
      url: siteUrl.origin,
      logo: `${siteUrl.origin}/logo/logo.png`,
      image: `${siteUrl.origin}/logo/logo.png`,
      description:
        'Premier multi-branch educational institution and online examination platform offering academic courses, live online classes, study materials, OMR evaluations, and official certifications.',
      telephone: '+91-98765-43210',
      email: 'support@learnstudycenter.com',
      address: {
        '@type': 'PostalAddress',
        streetAddress: 'Salt Lake Sector V',
        addressLocality: 'Kolkata',
        addressRegion: 'West Bengal',
        postalCode: '700091',
        addressCountry: 'IN',
      },
      areaServed: {
        '@type': 'Country',
        name: 'India',
      },
      openingHours: 'Mo-Sa 09:00-19:00',
      sameAs: [
        'https://www.linkedin.com/company/learnstudycenter',
        'https://www.facebook.com/learnstudycenter',
        'https://www.instagram.com/learnstudycenter',
        'https://www.youtube.com/@learnstudycenter',
        'https://x.com/learnstudycenter',
      ],
    },
    {
      '@type': 'WebSite',
      '@id': `${siteUrl.origin}/#website`,
      url: siteUrl.origin,
      name: `${appTitle} — ${orgName}`,
      publisher: { '@id': `${siteUrl.origin}/#organization` },
      potentialAction: {
        '@type': 'SearchAction',
        target: `${siteUrl.origin}/courses?q={search_term_string}`,
        'query-input': 'required name=search_term_string',
      },
    },
    {
      '@type': 'FAQPage',
      '@id': `${siteUrl.origin}/#faq`,
      mainEntity: [
        {
          '@type': 'Question',
          name: `How do students register at ${orgName} (${appTitle})?`,
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Students can complete the 3-step online admission form at /register, select their branch, course, and subscription plan, and track approval using their Temporary Registration ID or Aadhaar number.',
          },
        },
        {
          '@type': 'Question',
          name: `Can organizations apply for a physical or virtual branch with ${appTitle}?`,
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Yes. Educational centers can submit the Apply for Branch form in the website footer, receive a Temporary Tracking ID, and get an official authorized Branch Registration Certificate upon verification.',
          },
        },
      ],
    },
  ],
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <head>
        <link rel="icon" href="/logo/logo.png" />
        <link rel="manifest" href="/manifest.json" />
        <link rel="alternate" type="text/plain" title="AI & LLM Context" href="/llms.txt" />
        <link rel="alternate" type="text/markdown" title="Markdown Representation" href="/?format=md" />
        <link rel="service-desc" type="application/json" title="MCP Server Card" href="/.well-known/mcp/server-card.json" />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredJsonLd) }}
        />
      </head>
      <body className="font-sans bg-canvas text-gray-900 min-h-screen antialiased">
        <Suspense fallback={null}>
          <NavigationProgressBar />
        </Suspense>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
