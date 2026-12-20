import { cache } from "react";
import { prisma } from "@/lib/prisma";
import { FEED_USER_EMAIL } from "@/lib/feeds/adapters";

/**
 * Public company profile for /company/[id]. Same fields as GET /api/company/[id].
 * Wrapped in React's cache() so the page and its metadata share one query.
 */
export const getCompanyProfile = cache(async (id: string) => {
  try {
    const company = await prisma.user.findUnique({
      // The feed system account owns imported jobs; it has no profile.
      where: { id, role: "RECRUITER", NOT: { email: FEED_USER_EMAIL } },
      select: {
        id: true,
        name: true,
        companyName: true,
        companyDescription: true,
        companyWebsite: true,
        companySize: true,
        companyIndustry: true,
        companyLocation: true,
        recruiterVerified: true,
        responseRate: true,
        avgResponseTimeHours: true,
        jobPosts: {
          where: { isActive: true, isClosed: false },
          select: { id: true, title: true, city: true, jobType: true, experienceLevel: true, createdAt: true },
          orderBy: { createdAt: "desc" },
          take: 10,
        },
        reviewsReceived: {
          select: { rating: true, comment: true, createdAt: true, giver: { select: { name: true } } },
          orderBy: { createdAt: "desc" },
          take: 5,
        },
      },
    });
    if (!company) return null;
    const avgRating =
      company.reviewsReceived.length > 0
        ? company.reviewsReceived.reduce((sum, r) => sum + r.rating, 0) / company.reviewsReceived.length
        : null;
    return { ...company, avgRating };
  } catch (e) {
    console.error("[companyQueries] getCompanyProfile:", e);
    return null;
  }
});
