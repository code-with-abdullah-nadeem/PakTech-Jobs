/**
 * Open Graph fields every page should carry. A page that sets its own
 * `openGraph` replaces the root layout's object entirely (Next.js doesn't
 * merge it), so spread these in to keep the share image and site name.
 * og:title and og:description fall back to the page's own title and
 * description when a page leaves them out.
 */
export const OG_DEFAULTS = {
  siteName: "PakTechJobs",
  locale: "en_US",
  images: [
    {
      url: "/og-image.png",
      // The file is square; declaring the real size keeps previews from distorting.
      width: 640,
      height: 640,
      alt: "PakTechJobs — tech jobs, salary guides and career tools for Pakistan",
    },
  ],
};
