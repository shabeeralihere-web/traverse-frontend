
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import TourDetailsClient from "./TourDetailsClient";

interface Tour {
  _id: string;
  title: string;
  description: string;
  photos?: {
    url: string;
    alt?: string;
  }[];
}

interface ApiResponse {
  success: boolean;
  data: Tour;
}

interface PageProps {
  params: Promise<{
    tourId: string;
  }>;
}

const frontendUrl = "https://traverse-frontend-nine.vercel.app";

async function getTour(tourId: string): Promise<Tour | null> {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL;

  if (!apiUrl) {
    throw new Error("NEXT_PUBLIC_API_URL is not configured.");
  }

  try {
    const response = await fetch(
      `${apiUrl}/api/tours/${encodeURIComponent(tourId)}`,
      { cache: "no-store" }
    );

    if (!response.ok) {
      return null;
    }

    const result: ApiResponse = await response.json();

    return result.data ?? null;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { tourId } = await params;
  const tour = await getTour(tourId);

  if (!tour) {
    return {
      title: "Tour Not Found | Traverse",
      description: "This tour is unavailable on Traverse.",
    };
  }

  const title = `${tour.title} | Traverse`;
  const description =
    tour.description?.slice(0, 160) ||
    `Explore ${tour.title} with Traverse.`;

  const image = tour.photos?.[0]?.url;
  const pageUrl = `${frontendUrl}/tours/${tourId}`;

  return {
    metadataBase: new URL(frontendUrl),
    title,
    description,
    alternates: {
      canonical: pageUrl,
    },
    openGraph: {
      title,
      description,
      url: pageUrl,
      siteName: "Traverse",
      type: "website",
      images: image
        ? [
            {
              url: image,
              alt: tour.photos?.[0]?.alt || tour.title,
            },
          ]
        : [],
    },
    twitter: {
      card: image ? "summary_large_image" : "summary",
      title,
      description,
      images: image ? [image] : [],
    },
  };
}

async function TourDetailsContent({ params }: PageProps) {
  const { tourId } = await params;
  const tour = await getTour(tourId);

  if (!tour) {
    notFound();
  }

  return <TourDetailsClient />;
}

export default function TourDetailsPage({ params }: PageProps) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center">
          <p className="text-sm text-gray-500">Loading tour details...</p>
        </div>
      }
    >
      <TourDetailsContent params={params} />
    </Suspense>
  );
}
